"use client";

import { useEffect, useRef } from "react";

/**
 * 뒤로 가기(브라우저·마우스·휴대폰)로 맨 위 창만 닫기
 *  - 창을 열 때 같은 주소로 히스토리 1단계를 쌓고, 뒤로 가면 페이지 이동 대신 그 창만 닫습니다.
 *  - ×·저장 등으로 닫으면 쌓아 둔 단계를 거둬들입니다. 거두지 못하고 남은 단계에
 *    도착하면 한 번 더 뒤로 가서, 아무 일도 일어나지 않는 뒤로 가기가 생기지 않게 합니다.
 */
const LAYER_KEY = "__overlayLayers";

interface Layer {
  id: string;
  close: () => void;
}

/** 열려 있는 창 (아래 → 위) */
const layers: Layer[] = [];
const handledPops = new WeakSet<Event>();
let ignoreNextPop = false;
let pendingSteps = 0;
let flushTimer: number | null = null;

/** 히스토리 단계에 적어 둔 창 목록 (아래 → 위, 맨 뒤가 그 단계를 쌓은 창) */
function readLayerIds(state: unknown): string[] {
  const ids = (state as Record<string, unknown> | null)?.[LAYER_KEY];
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

const isOpenLayer = (id: string) => layers.some((l) => l.id === id);

/** 이미 닫힌 창이 쌓아 두었던 단계인지 */
function isLeftoverState(state: unknown): boolean {
  const top = readLayerIds(state).at(-1);
  return top !== undefined && !isOpenLayer(top);
}

function goBack(steps: number) {
  ignoreNextPop = true;
  window.history.go(-steps);
}

function onPopState(e: PopStateEvent) {
  if (ignoreNextPop) {
    ignoreNextPop = false;
    handledPops.add(e);
  } else {
    // 도착한 단계에 없는 창 = 뒤로 가기로 지나온 창 → 맨 위부터 닫음
    const ids = readLayerIds(e.state);
    const passed = layers.filter((l) => !ids.includes(l.id)).reverse();
    if (passed.length > 0) handledPops.add(e);
    for (const layer of passed) {
      layers.splice(layers.indexOf(layer), 1);
      layer.close();
    }
  }
  if (isLeftoverState(e.state)) goBack(1);
}

// 파일을 읽는 시점에 등록해 목회 노트 패널의 popstate 처리보다 먼저 실행되게 함
// (popstate 는 capture 여부와 상관없이 등록한 순서대로 실행됨)
if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPopState);
}

/** 이 뒤로 가기를 위에 뜬 창이 이미 처리했는지 (아래에 깔린 목회 노트 패널이 함께 닫히지 않게 함) */
export function isPopHandledByOverlay(e: Event): boolean {
  return handledPops.has(e);
}

/** 새 단계를 쌓을 때 바탕으로 쓸 현재 상태 (이미 닫힌 창 표시는 뺌) */
export function getHistoryBaseState(): Record<string, unknown> {
  const state = (window.history.state ?? {}) as Record<string, unknown>;
  return { ...state, [LAYER_KEY]: readLayerIds(state).filter(isOpenLayer) };
}

/** 쌓아 둔 단계를 되돌림. 같은 순간에 닫힌 창들의 단계를 모아 한 번에 이동합니다. */
export function queueHistoryBack(steps: number) {
  pendingSteps += steps;
  scheduleFlush();
}

function scheduleFlush() {
  if (flushTimer !== null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    const steps = pendingSteps + (isLeftoverState(window.history.state) ? 1 : 0);
    pendingSteps = 0;
    if (steps > 0) goBack(steps);
  }, 0);
}

export function useCloseOnBack(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const idRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // 개발 모드의 effect 재실행처럼 방금 닫힌 단계가 그대로 맨 위에 있으면 다시 사용
    let id = idRef.current;
    if (id === null || readLayerIds(window.history.state).at(-1) !== id) {
      id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      idRef.current = id;
      const base = getHistoryBaseState();
      const next = { ...base, [LAYER_KEY]: [...readLayerIds(base), id] };
      window.history.pushState(next, "", window.location.href);
    }
    const layer: Layer = { id, close: () => onCloseRef.current() };
    layers.push(layer);
    return () => {
      const index = layers.indexOf(layer);
      if (index < 0) return; // 뒤로 가기로 이미 닫힘
      layers.splice(index, 1);
      scheduleFlush();
    };
  }, [open]);
}
