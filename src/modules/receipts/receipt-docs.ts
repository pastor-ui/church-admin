import { DATA_MODE, getSupabaseClient } from "@/lib/supabase/client";
import { RECEIPT_DOC_ROW_PREFIX } from "@/lib/supabase/cloud-sync";
import type { SupportingDocumentSlot } from "@/modules/settings/types";

/**
 * 기부금 영수증 뒤에 붙는 증빙 서류 (고유번호증 · 소속증명서 · 법인설립허가증 등)
 *
 *  - 등록할 때 PDF·사진을 쪽마다 A4 인쇄용 그림(JPEG)으로 바꿔 저장합니다. 인쇄할 때 영수증과 같은
 *    문서 안에 그림으로 이어 붙이므로, 어느 기기에서 인쇄하거나 PDF로 저장해도 한 파일로 나옵니다.
 *  - 클라우드 모드: church_meta 에 한 쪽을 한 행(`receiptDoc:` 으로 시작하는 id)으로 저장합니다.
 *    권한은 교회 설정과 같고(담임목사·열람 전용·재정 담당자), 파일이 커서 앱 자료를 받을 때는 빼고
 *    영수증 미리보기를 열 때만 받습니다(cloud-sync.ts 의 onlyIds).
 *  - 로컬 체험 모드: 브라우저 IndexedDB 에 저장합니다.
 *  - 교회 설정에는 쪽의 id 목록(`pageIds`)만 남깁니다.
 */

export interface ReceiptDocPage {
  dataUrl: string;
  width: number;
  height: number;
}

export const MAX_DOC_PAGES = 10;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** A4 긴 변 기준 약 200dpi */
const MAX_LONG_SIDE = 2340;
/** 한 쪽의 저장 크기 상한 (넘으면 화질을 한 단계씩 낮춤) */
const TARGET_DATA_URL_CHARS = 950_000;
const QUALITY_STEPS = [0.85, 0.75, 0.62, 0.5];

/** 실제로 영수증 뒤에 붙일 수 있는 서류인지 (예전 버전은 PDF의 이름만 저장했음) */
export function hasDocFile(slot: SupportingDocumentSlot): boolean {
  return includedPageIds(slot).length > 0 || Boolean(slot.previewDataUrl);
}

/** 영수증 뒤에 실제로 넣을 쪽 */
export function includedPageIds(slot: SupportingDocumentSlot): string[] {
  const excluded = slot.excludedPageIds ?? [];
  return (slot.pageIds ?? []).filter((id) => !excluded.includes(id));
}

/** 영수증 뒤에 붙는 장수 (예전에 등록한 사진은 1장) */
export function docPageCount(slot: SupportingDocumentSlot): number {
  return slot.pageIds ? includedPageIds(slot).length : 1;
}

/**
 * 처음 등록할 때 빼 둘 쪽
 *  - 법인 설립허가증은 앞면(1쪽)이 허가 사실을 보여 주고, 뒷면은 허가 조건과 대표자 변경 내역이라
 *    1쪽만 넣음. 교회 설정에서 다시 넣을 수 있음
 */
export function defaultExcludedPageIds(
  label: string,
  pageIds: readonly string[]
): string[] | undefined {
  return pageIds.length > 1 && /설립\s*허가증/.test(label)
    ? pageIds.slice(1)
    : undefined;
}

// ---- 파일 → 쪽 그림 ----

function canvasToPage(canvas: HTMLCanvasElement): ReceiptDocPage {
  let dataUrl = "";
  for (const q of QUALITY_STEPS) {
    dataUrl = canvas.toDataURL("image/jpeg", q);
    if (dataUrl.length <= TARGET_DATA_URL_CHARS) break;
  }
  return { dataUrl, width: canvas.width, height: canvas.height };
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("이 브라우저에서는 서류를 변환할 수 없습니다.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

async function imageToPages(file: File): Promise<ReceiptDocPage[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("사진 파일을 열 수 없습니다. 다른 파일로 다시 시도해 주세요.");
    });
    const scale = Math.min(
      1,
      MAX_LONG_SIDE / Math.max(img.naturalWidth, img.naturalHeight)
    );
    const { canvas, ctx } = newCanvas(
      img.naturalWidth * scale,
      img.naturalHeight * scale
    );
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return [canvasToPage(canvas)];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdfToPages(file: File): Promise<ReceiptDocPage[]> {
  // 용량이 커서 PDF를 등록할 때만 불러옴 (오래된 브라우저용 legacy 판)
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: "/pdf-cmaps/",
    cMapPacked: true,
  });
  try {
    const pdf = await task.promise.catch((e: unknown) => {
      throw new Error(
        (e as { name?: string })?.name === "PasswordException"
          ? "암호가 걸린 PDF입니다. 암호를 푼 파일로 다시 시도해 주세요."
          : "PDF 파일을 열 수 없습니다. 다른 파일로 다시 시도해 주세요."
      );
    });
    if (pdf.numPages > MAX_DOC_PAGES) {
      throw new Error(
        `${pdf.numPages}쪽짜리 PDF입니다. 필요한 쪽만 남겨 ${MAX_DOC_PAGES}쪽 이하로 등록해 주세요.`
      );
    }
    const pages: ReceiptDocPage[] = [];
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: MAX_LONG_SIDE / Math.max(base.width, base.height),
      });
      const { canvas, ctx } = newCanvas(viewport.width, viewport.height);
      await page.render({ canvasContext: ctx, viewport, intent: "print" }).promise;
      pages.push(canvasToPage(canvas));
      page.cleanup();
    }
    return pages;
  } finally {
    void task.destroy();
  }
}

export async function convertFileToPages(file: File): Promise<ReceiptDocPage[]> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("20MB 이하의 파일을 사용해 주세요.");
  }
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    return pdfToPages(file);
  }
  if (file.type.startsWith("image/")) return imageToPages(file);
  throw new Error("PDF, JPG, PNG 파일만 등록할 수 있습니다.");
}

// ---- 저장소 ----

const DB_NAME = "church-admin-receipt-docs";
const STORE = "pages";

async function withLocalStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>[]
): Promise<T[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const reqs = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(reqs.map((r) => r.result));
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase 연결을 찾을 수 없습니다.");
  return client;
}

/** 한 번 받은 쪽은 창을 닫을 때까지 기억 (성도마다 미리보기를 열 때 다시 받지 않음) */
const pageCache = new Map<string, ReceiptDocPage>();

/** 쪽 그림을 저장하고 id 목록을 돌려줌. 중간에 실패하면 저장한 쪽을 지우고 오류를 던짐 */
export async function saveDocPages(
  slotId: string,
  pages: ReceiptDocPage[]
): Promise<string[]> {
  const stamp = Date.now().toString(36);
  const ids = pages.map(
    (_, i) => `${RECEIPT_DOC_ROW_PREFIX}${slotId}:${stamp}:${i + 1}`
  );
  if (DATA_MODE === "local") {
    await withLocalStore("readwrite", (s) =>
      pages.map((p, i) => s.put(p, ids[i]))
    );
  } else {
    const client = requireClient();
    for (let i = 0; i < pages.length; i += 1) {
      const { error } = await client
        .from("church_meta")
        .insert({ id: ids[i], data: pages[i] });
      if (error) {
        await deleteDocPages(ids.slice(0, i));
        throw new Error(`서류를 저장하지 못했습니다: ${error.message}`);
      }
    }
  }
  pages.forEach((p, i) => pageCache.set(ids[i], p));
  return ids;
}

/** 더 이상 쓰지 않는 쪽 정리 (실패해도 화면 동작에는 영향이 없어 조용히 넘어감) */
export async function deleteDocPages(ids: readonly string[] | undefined) {
  if (!ids || ids.length === 0) return;
  ids.forEach((id) => pageCache.delete(id));
  try {
    if (DATA_MODE === "local") {
      await withLocalStore("readwrite", (s) => ids.map((id) => s.delete(id)));
    } else {
      await requireClient().from("church_meta").delete().in("id", [...ids]);
    }
  } catch {
    // ignore
  }
}

async function fetchPages(ids: string[]): Promise<void> {
  if (DATA_MODE === "local") {
    const rows = await withLocalStore<ReceiptDocPage | undefined>(
      "readonly",
      (s) => ids.map((id) => s.get(id))
    );
    rows.forEach((p, i) => p && pageCache.set(ids[i], p));
    return;
  }
  const { data, error } = await requireClient()
    .from("church_meta")
    .select("id, data")
    .in("id", ids);
  if (error) throw new Error(error.message);
  (data ?? []).forEach((r) =>
    pageCache.set(String(r.id), r.data as ReceiptDocPage)
  );
}

function measureImage(dataUrl: string): Promise<ReceiptDocPage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("이미지를 열 수 없습니다."));
    img.src = dataUrl;
  });
}

/**
 * 서류별 쪽 그림 (서류 id → 쪽 목록)
 *  - 저장된 파일을 찾을 수 없는 서류(지운 뒤 예전 설정으로 복원한 경우 등)는 결과에서 빠짐
 *  - 통신 오류는 그대로 던짐
 */
export async function loadDocPages(
  slots: readonly SupportingDocumentSlot[]
): Promise<Record<string, ReceiptDocPage[]>> {
  const missing = slots
    .flatMap(includedPageIds)
    .filter((id) => !pageCache.has(id));
  if (missing.length > 0) await fetchPages(missing);

  const out: Record<string, ReceiptDocPage[]> = {};
  for (const slot of slots) {
    if (slot.pageIds && slot.pageIds.length > 0) {
      const ids = includedPageIds(slot);
      const pages = ids.flatMap((id) => pageCache.get(id) ?? []);
      if (ids.length > 0 && pages.length === ids.length) out[slot.id] = pages;
    } else if (slot.previewDataUrl) {
      // 예전 버전에서 등록한 800KB 이하 사진은 설정 안에 원본이 그대로 있음
      const page = await measureImage(slot.previewDataUrl).catch(() => null);
      if (page) out[slot.id] = [page];
    }
  }
  return out;
}
