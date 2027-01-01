"use client";

import { useEffect, useState } from "react";
import type { ChurchSettings } from "@/modules/settings/types";
import { loadDocPages, type ReceiptDocPage } from "./receipt-docs";

/**
 * 영수증에 찍는 교회 직인 · 대표자 도장
 *
 *  - 크기는 mm 로 정하고, 그림 가장자리의 흰 여백을 뺀 도장 자체의 긴 변에 맞춥니다.
 *    크기를 정하지 않은 교회의 직인은 예전과 똑같이 그림 전체를 15mm 칸에 넣습니다.
 *  - 대표자 도장 그림은 교회 설정에 넣지 않습니다. 설정은 목장 리더 화면에도 일부가 전달되므로,
 *    증빙 서류처럼 따로 저장하고(receipt-docs.ts) 설정에는 저장한 행의 id 만 둡니다.
 */

export const DEFAULT_SEAL_MM = 15;
export const DEFAULT_PERSONAL_SEAL_MM = 15;
export const MIN_SEAL_MM = 8;
export const MAX_SEAL_MM = 30;
/** 대표자 도장은 이름 위에 찍으므로, 이보다 크면 교회 이름과 직인까지 가림 */
export const MAX_PERSONAL_SEAL_MM = 20;
export const PERSONAL_SEAL_SLOT_ID = "personalSeal";

export function clampSealMm(
  value: number | undefined,
  fallback: number,
  max = MAX_SEAL_MM
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(MIN_SEAL_MM, value));
}

const MAX_SIDE = 900;

async function drawToCanvas(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("이 브라우저에서는 도장 그림을 다룰 수 없습니다.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

/** 도장이 찍힌 부분의 테두리. 인주(색이 있거나 아주 어두운 점)를 찾지 못하면 null */
function findInkBox(image: ImageData) {
  const { data, width, height } = image;
  const cols = new Uint32Array(width);
  const rows = new Uint32Array(height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 60) continue;
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      const min = Math.min(data[i], data[i + 1], data[i + 2]);
      if (max - min > 50 || max < 110) {
        cols[x] += 1;
        rows[y] += 1;
      }
    }
  }
  // 티끌 몇 점은 도장으로 보지 않음
  const range = (counts: Uint32Array, across: number) => {
    const least = Math.max(1, Math.round(across * 0.006));
    let from = 0;
    let to = counts.length - 1;
    while (from <= to && counts[from] < least) from += 1;
    while (to >= from && counts[to] < least) to -= 1;
    return from <= to ? { from, size: to - from + 1 } : null;
  };
  const h = range(cols, height);
  const v = range(rows, width);
  return h && v ? { x: h.from, y: v.from, width: h.size, height: v.size } : null;
}

async function trimStamp(src: string, dropPaper = false): Promise<ReceiptDocPage> {
  const { canvas, ctx } = await drawToCanvas(src);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const box = findInkBox(image);
  if (box && dropPaper && clearPaper(image)) ctx.putImageData(image, 0, 0);
  if (!box) {
    return { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  }
  const out = document.createElement("canvas");
  out.width = box.width;
  out.height = box.height;
  out
    .getContext("2d")
    ?.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
  return { dataUrl: out.toDataURL("image/png"), width: box.width, height: box.height };
}

/**
 * 종이에 찍어 촬영·스캔한 그림이면 종이 바탕을 투명하게 (사진의 회색 바탕이 이름을 가리지 않도록)
 *  - 이미 투명한 부분이 있는 그림은 그대로 둠
 */
function clearPaper(image: ImageData): boolean {
  const { data } = image;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return false;
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    const min = Math.min(data[i], data[i + 1], data[i + 2]);
    const ink = Math.max((max - min - 25) / 40, (130 - max) / 50);
    data[i + 3] = Math.round(255 * Math.min(1, Math.max(0, ink)));
  }
  return true;
}

/** 등록할 도장 그림: 종이 바탕과 가장자리 여백을 없앤 PNG */
export async function fileToStamp(file: File): Promise<ReceiptDocPage> {
  const url = URL.createObjectURL(file);
  try {
    return await trimStamp(url, true);
  } catch {
    throw new Error("도장 그림을 열 수 없습니다. 다른 파일로 다시 시도해 주세요.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 크기를 정한 직인은 여백을 뺀 그림으로, 정하지 않았으면 등록한 그림 그대로 */
export function useSizedSeal(src: string | null, sized: boolean): string | null {
  const [trimmed, setTrimmed] = useState<{ src: string; url: string } | null>(null);
  useEffect(() => {
    if (!src || !sized) return;
    let cancelled = false;
    trimStamp(src)
      .then((page) => !cancelled && setTrimmed({ src, url: page.dataUrl }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [src, sized]);
  return sized && trimmed && trimmed.src === src ? trimmed.url : src;
}

export type PersonalSealState = "none" | "loading" | "ready" | "missing" | "error";

/** 대표자 도장 그림 (등록한 교회만 · 창을 열 때 받음) */
export function usePersonalSeal(
  settings: Pick<ChurchSettings, "personalSealPageId">,
  enabled = true,
  retry = 0
): { url: string | null; state: PersonalSealState } {
  const pageId = settings.personalSealPageId;
  const [loaded, setLoaded] = useState<{
    id: string;
    url: string | null;
    state: PersonalSealState;
  } | null>(null);
  useEffect(() => {
    if (!pageId || !enabled) return;
    let cancelled = false;
    setLoaded(null);
    loadDocPages([
      { id: PERSONAL_SEAL_SLOT_ID, label: "대표자 도장", pageIds: [pageId] },
    ])
      .then((pages) => {
        if (cancelled) return;
        const url = pages[PERSONAL_SEAL_SLOT_ID]?.[0]?.dataUrl ?? null;
        setLoaded({ id: pageId, url, state: url ? "ready" : "missing" });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: pageId, url: null, state: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [pageId, enabled, retry]);
  if (!pageId) return { url: null, state: "none" };
  if (!loaded || loaded.id !== pageId) return { url: null, state: "loading" };
  return { url: loaded.url, state: loaded.state };
}
