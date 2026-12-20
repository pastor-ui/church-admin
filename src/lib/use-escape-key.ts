"use client";

import { useEffect, useRef } from "react";

/** ESC 로 창 닫기 — 위에 다른 창이 열려 있으면 enabled 를 꺼서 맨 위 창만 닫히게 함 */
export function useEscapeKey(onEscape: () => void, enabled = true) {
  const ref = useRef(onEscape);
  ref.current = onEscape;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) ref.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
