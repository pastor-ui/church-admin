/**
 * 주보 직접 업로드용 브라우저 자동 압축 · 2면 펼침 좌/우 분할 유틸리티
 *  - JPG / PNG / WebP 이미지 여러 장 또는 PDF 파일을 받아 웹용 JPEG 페이지 목록으로 변환합니다.
 *  - 2면 펼침 주보 분할 옵션이 켜져 있고 가로가 세로보다 넓은 경우 좌/우 2장으로 자동 분할합니다.
 */

export interface ProcessedBulletinPage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

interface ProcessOptions {
  splitSpread: boolean;
  /** 출력 최대 가로 픽셀 (클라우드: 1280px, 로컬 체험: 760px) */
  maxWidth?: number;
  /** JPEG 압축 품질 (0.1 ~ 1.0) */
  quality?: number;
}

function canvasToPage(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<ProcessedBulletinPage> {
  return new Promise((resolve, reject) => {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("주보 이미지를 압축하지 못했습니다."));
          return;
        }
        resolve({
          blob,
          dataUrl,
          width: canvas.width,
          height: canvas.height,
        });
      },
      "image/jpeg",
      quality
    );
  });
}

async function renderSourceToPages(
  source: HTMLImageElement | HTMLCanvasElement,
  srcWidth: number,
  srcHeight: number,
  options: ProcessOptions
): Promise<ProcessedBulletinPage[]> {
  const maxWidth = options.maxWidth ?? 1280;
  const quality = options.quality ?? 0.82;
  const isSpread = options.splitSpread && srcWidth > srcHeight * 1.15;

  const slices = isSpread
    ? [
        { sx: 0, sy: 0, sw: Math.floor(srcWidth / 2), sh: srcHeight },
        {
          sx: Math.floor(srcWidth / 2),
          sy: 0,
          sw: srcWidth - Math.floor(srcWidth / 2),
          sh: srcHeight,
        },
      ]
    : [{ sx: 0, sy: 0, sw: srcWidth, sh: srcHeight }];

  const pages: ProcessedBulletinPage[] = [];
  for (const slice of slices) {
    const scale = Math.min(1, maxWidth / Math.max(1, slice.sw));
    const dw = Math.max(1, Math.round(slice.sw * scale));
    const dh = Math.max(1, Math.round(slice.sh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("브라우저 캔버스를 초기화할 수 없습니다.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(source, slice.sx, slice.sy, slice.sw, slice.sh, 0, 0, dw, dh);

    pages.push(await canvasToPage(canvas, quality));
  }
  return pages;
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`이미지(${file.name})를 읽지 못했습니다.`));
    };
    img.src = url;
  });
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (params: { data: Uint8Array }) => {
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{
        getViewport: (opts: { scale: number }) => { width: number; height: number };
        render: (opts: {
          canvasContext: CanvasRenderingContext2D;
          viewport: { width: number; height: number };
        }) => { promise: Promise<void> };
      }>;
    }>;
  };
}

const PDFJS_CDN_MJS =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDFJS_CDN_WORKER =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    // 런타임 동적 ESM 로드 — 빌드 번들 크기를 늘리지 않고 PDF 업로드 시에만 로드
    const dynamicImport = new Function("u", "return import(u)") as (
      u: string
    ) => Promise<PdfJsModule>;
    pdfJsPromise = dynamicImport(PDFJS_CDN_MJS).then((mod) => {
      if (mod?.GlobalWorkerOptions) {
        mod.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
      }
      return mod;
    });
  }
  return pdfJsPromise;
}

async function processPdfFile(
  file: File,
  options: ProcessOptions
): Promise<ProcessedBulletinPage[]> {
  let pdfjs: PdfJsModule;
  try {
    pdfjs = await loadPdfJs();
  } catch {
    pdfJsPromise = null;
    throw new Error(
      "PDF 변환 엔진을 불러오지 못했습니다. 인터넷 연결을 확인하거나 주보 이미지(JPG·PNG)로 올려 주세요."
    );
  }

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const maxPages = Math.min(doc.numPages, 16);
  const allPages: ProcessedBulletinPage[] = [];

  for (let i = 1; i <= maxPages; i += 1) {
    const page = await doc.getPage(i);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(
      2.2,
      Math.max(1.2, ((options.maxWidth ?? 1280) * (options.splitSpread ? 2 : 1)) / Math.max(1, baseViewport.width))
    );
    const viewport = page.getViewport({ scale: targetScale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    const processed = await renderSourceToPages(
      canvas,
      canvas.width,
      canvas.height,
      options
    );
    allPages.push(...processed);
  }

  return allPages;
}

/**
 * 선택한 PDF 또는 이미지 파일 목록을 웹용 압축 주보 페이지 배열로 변환합니다.
 */
export async function processBulletinFiles(
  files: File[],
  options: ProcessOptions
): Promise<ProcessedBulletinPage[]> {
  const results: ProcessedBulletinPage[] = [];
  for (const file of files) {
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pdfPages = await processPdfFile(file, options);
      results.push(...pdfPages);
    } else if (file.type.startsWith("image/")) {
      const img = await loadImageFile(file);
      const imgPages = await renderSourceToPages(
        img,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        options
      );
      results.push(...imgPages);
    } else {
      throw new Error(
        `지원하지 않는 파일 형식입니다(${file.name}). PDF 또는 JPG·PNG·WebP 이미지를 올려 주세요.`
      );
    }
  }
  return results;
}
