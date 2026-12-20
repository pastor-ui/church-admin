"use client";

import { useSyncExternalStore } from "react";

/** Tailwind `md`(768px) 미만 = 모바일. 팝오버를 화면 중앙 모달로 바꿀 때 사용 */
const MOBILE_QUERY = "(max-width: 767.98px)";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getSnapshot() {
  return typeof window !== "undefined" && !!window.matchMedia
    ? window.matchMedia(MOBILE_QUERY).matches
    : false;
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** 이벤트 핸들러 안에서 즉시 판정할 때 */
export function isMobileViewport(): boolean {
  return getSnapshot();
}
