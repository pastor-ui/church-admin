import type {
  YoramBulletinCoverSheet,
  YoramBulletinSplitMode,
} from "./types";

/**
 * 주보 직접 업로드용 브라우저 자동 압축 · 분할 유틸리티
 *  - JPG / PNG / WebP 이미지 1~4장 이상 또는 PDF 파일을 받아 웹용 JPEG 페이지 목록으로 변환합니다.
 *  - 분할 모드:
 *    · single: 1면 원본 유지
 *    · split2: 가로 2면 펼침 주보를 좌/우 2쪽으로 분할
 *    · fold3_booklet: 가로 3단 접지 주보(겉지+속지)를
 *      `표지(겉지 우) → 속지(좌·중·우) → 겉지(좌·중)` 책자 읽기 순서 6쪽으로 자동 분할
 */

export interface ProcessedBulletinPage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ProcessBulletinOptions {
  splitMode: YoramBulletinSplitMode;
  coverSheet?: YoramBulletinCoverSheet;
  /** 출력 최대 가로 픽셀 (클라우드: 1280px, 로컬 체험: 760px) */
  maxWidth?: number;
  /** JPEG 압축 품질 (0.1 ~ 1.0) */
  quality?: number;
}

interface RawSheet {
  source: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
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

async function cropSheetSlice(
  sheet: RawSheet,
  slice: { sx: number; sy: number; sw: number; sh: number },
  maxWidth: number,
  quality: number
): Promise<ProcessedBulletinPage> {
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
  ctx.drawImage(
    sheet.source,
    slice.sx,
    slice.sy,
    slice.sw,
    slice.sh,
    0,
    0,
    dw,
    dh
  );

  return canvasToPage(canvas, quality);
}

/** 한 장을 좌·중·우 3개 패널로 분할 */
async function splitSheetIntoThree(
  sheet: RawSheet,
  maxWidth: number,
  quality: number
): Promise<[ProcessedBulletinPage, ProcessedBulletinPage, ProcessedBulletinPage]> {
  const w1 = Math.floor(sheet.width / 3);
  const w2 = Math.floor((sheet.width * 2) / 3);
  const slices = [
    { sx: 0, sy: 0, sw: w1, sh: sheet.height },
    { sx: w1, sy: 0, sw: w2 - w1, sh: sheet.height },
    { sx: w2, sy: 0, sw: sheet.width - w2, sh: sheet.height },
  ];
  const p0 = await cropSheetSlice(sheet, slices[0], maxWidth, quality);
  const p1 = await cropSheetSlice(sheet, slices[1], maxWidth, quality);
  const p2 = await cropSheetSlice(sheet, slices[2], maxWidth, quality);
  return [p0, p1, p2];
}

async function renderSheetSimple(
  sheet: RawSheet,
  splitMode: "single" | "split2",
  maxWidth: number,
  quality: number
): Promise<ProcessedBulletinPage[]> {
  const isSpread = splitMode === "split2" && sheet.width > sheet.height * 1.15;
  const slices = isSpread
    ? [
        { sx: 0, sy: 0, sw: Math.floor(sheet.width / 2), sh: sheet.height },
        {
          sx: Math.floor(sheet.width / 2),
          sy: 0,
          sw: sheet.width - Math.floor(sheet.width / 2),
          sh: sheet.height,
        },
      ]
    : [{ sx: 0, sy: 0, sw: sheet.width, sh: sheet.height }];

  const pages: ProcessedBulletinPage[] = [];
  for (const slice of slices) {
    pages.push(await cropSheetSlice(sheet, slice, maxWidth, quality));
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

async function renderPdfToSheets(
  file: File,
  options: ProcessBulletinOptions
): Promise<RawSheet[]> {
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
  const multiplier =
    options.splitMode === "fold3_booklet"
      ? 3
      : options.splitMode === "split2"
      ? 2
      : 1;
  const sheets: RawSheet[] = [];

  for (let i = 1; i <= maxPages; i += 1) {
    const page = await doc.getPage(i);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(
      2.6,
      Math.max(
        1.2,
        ((options.maxWidth ?? 1280) * multiplier) / Math.max(1, baseViewport.width)
      )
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

    sheets.push({
      source: canvas,
      width: canvas.width,
      height: canvas.height,
    });
  }

  return sheets;
}

/**
 * 선택한 PDF 또는 이미지 파일 목록을 설정된 분할 모드에 따라 웹용 압축 주보 페이지 배열로 변환합니다.
 */
export async function processBulletinFiles(
  files: File[],
  options: ProcessBulletinOptions
): Promise<ProcessedBulletinPage[]> {
  const maxWidth = options.maxWidth ?? 1280;
  const quality = options.quality ?? 0.82;
  const coverSheet: YoramBulletinCoverSheet = options.coverSheet === 2 ? 2 : 1;

  // 1) 모든 입력 파일(PDF 페이지 · 이미지)을 시트 목록으로 수집
  const sheets: RawSheet[] = [];
  for (const file of files) {
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pdfSheets = await renderPdfToSheets(file, options);
      sheets.push(...pdfSheets);
    } else if (file.type.startsWith("image/")) {
      const img = await loadImageFile(file);
      sheets.push({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    } else {
      throw new Error(
        `지원하지 않는 파일 형식입니다(${file.name}). PDF 또는 JPG·PNG·WebP 이미지를 올려 주세요.`
      );
    }
  }

  if (sheets.length === 0) return [];

  // 2) single / split2 모드
  if (options.splitMode !== "fold3_booklet") {
    const results: ProcessedBulletinPage[] = [];
    for (const sheet of sheets) {
      const pages = await renderSheetSimple(
        sheet,
        options.splitMode,
        maxWidth,
        quality
      );
      results.push(...pages);
    }
    return results;
  }

  // 3) 3면 접지 분할 (책자순): 2장 1세트(겉지 + 속지) 기준으로 6쪽 책자 읽기 순서 정렬
  //    표지(겉지 우) → 속지(좌 · 중 · 우) → 겉지(좌 · 중)
  const results: ProcessedBulletinPage[] = [];
  for (let i = 0; i < sheets.length; i += 2) {
    const first = sheets[i];
    const second = sheets[i + 1];

    if (second) {
      const outer = coverSheet === 1 ? first : second;
      const inner = coverSheet === 1 ? second : first;
      const [outerL, outerM, outerR] = await splitSheetIntoThree(
        outer,
        maxWidth,
        quality
      );
      const [innerL, innerM, innerR] = await splitSheetIntoThree(
        inner,
        maxWidth,
        quality
      );
      results.push(outerR, innerL, innerM, innerR, outerL, outerM);
    } else {
      // 1장만 단독 업로드된 경우: 가로 3단이면 3분할 (겉지 기준 표지 우측 우선)
      if (first.width > first.height * 1.15) {
        const [pL, pM, pR] = await splitSheetIntoThree(first, maxWidth, quality);
        if (coverSheet === 1) results.push(pR, pL, pM);
        else results.push(pL, pM, pR);
      } else {
        results.push(
          await cropSheetSlice(
            first,
            { sx: 0, sy: 0, sw: first.width, sh: first.height },
            maxWidth,
            quality
          )
        );
      }
    }
  }

  return results;
}

/**
 * 인쇄용지 주보 기본 바탕 이미지 고해상도 압축 (가로 최대 2200px, JPEG 0.88)
 *  - 글자 선명도와 인쇄 테두리를 유지하면서 Storage 전송 용량을 최적화합니다.
 */
export async function compressTemplateImage(
  file: File,
  options?: { maxWidth?: number; quality?: number }
): Promise<ProcessedBulletinPage> {
  if (!file.type.startsWith("image/")) {
    throw new Error(
      `바탕 이미지는 JPG·PNG·WebP 이미지 파일만 등록할 수 있습니다(${file.name}).`
    );
  }
  const maxWidth = options?.maxWidth ?? 2200;
  const quality = options?.quality ?? 0.88;
  const img = await loadImageFile(file);
  const sheet: RawSheet = {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
  };
  return cropSheetSlice(
    sheet,
    { sx: 0, sy: 0, sw: sheet.width, sh: sheet.height },
    maxWidth,
    quality
  );
}

/**
 * 1회 정렬 도구용 샘플 주보 PDF(또는 이미지) 로컬 미리보기 변환
 *  - 서버에 저장하지 않고 브라우저 메모리(data URL)로만 1~2쪽을 렌더링합니다.
 */
export async function renderSampleBulletinPreview(
  files: File[],
  maxPages = 2
): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    if (urls.length >= maxPages) break;
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      let pdfjs: PdfJsModule;
      try {
        pdfjs = await loadPdfJs();
      } catch {
        pdfJsPromise = null;
        throw new Error(
          "PDF 미리보기 엔진을 불러오지 못했습니다. 인터넷 연결을 확인하거나 주보 이미지로 불러와 주세요."
        );
      }
      const buffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
      const limit = Math.min(doc.numPages, maxPages - urls.length);
      for (let i = 1; i <= limit; i += 1) {
        const page = await doc.getPage(i);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2.4, Math.max(1.2, 1600 / Math.max(1, baseViewport.width)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        urls.push(canvas.toDataURL("image/jpeg", 0.85));
      }
    } else if (file.type.startsWith("image/")) {
      const page = await compressTemplateImage(file, { maxWidth: 1600, quality: 0.85 });
      urls.push(page.dataUrl);
    } else {
      throw new Error(
        `샘플 주보는 PDF 또는 이미지 파일(JPG·PNG·WebP)을 선택해 주세요(${file.name}).`
      );
    }
  }
  return urls;
}
