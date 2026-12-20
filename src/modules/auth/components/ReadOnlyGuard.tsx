"use client";

import React, { useEffect, useRef } from "react";
import {
  READ_ONLY_SAFE_PATTERN,
  READ_ONLY_WRITE_PATTERN,
} from "../permissions";

const MAX_LABEL_LENGTH = 30;

/**
 * 열람 전용 화면 보조 가드
 *  - 쓰기성 라벨(추가·수정·삭제·저장 …)의 버튼을 화면에서 숨겨 혼동을 막습니다.
 *  - 이는 "최선 노력(best-effort)" UI 계층일 뿐이며, 실제 차단은
 *    ① 스토어 쓰기 가드(setData) ② Supabase RLS 가 담당합니다.
 */
export function ReadOnlyGuard({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reset = () => {
      root.querySelectorAll<HTMLElement>("[data-ro-hidden]").forEach((el) => {
        el.removeAttribute("data-ro-hidden");
      });
      root.querySelectorAll<HTMLElement>("[data-ro-sig]").forEach((el) => {
        el.removeAttribute("data-ro-sig");
      });
    };

    if (!active) {
      reset();
      return;
    }

    let frame = 0;
    const scan = () => {
      frame = 0;
      root.querySelectorAll<HTMLElement>("button").forEach((btn) => {
        if (btn.closest("[data-ro-ignore]")) return;
        const text = (btn.textContent ?? "").replace(/\s+/g, " ").trim();
        const title = btn.getAttribute("title") ?? "";
        const aria = btn.getAttribute("aria-label") ?? "";
        const sig = `${title}|${aria}|${text}`;
        if (btn.dataset.roSig === sig) return;
        btn.dataset.roSig = sig;

        // 카드 전체가 버튼인 경우(긴 텍스트)는 라벨 판정 대상에서 제외
        const label =
          text.length <= MAX_LABEL_LENGTH ? `${title} ${aria} ${text}` : `${title} ${aria}`;
        const isWrite =
          READ_ONLY_WRITE_PATTERN.test(label) &&
          !READ_ONLY_SAFE_PATTERN.test(label);
        if (isWrite) btn.setAttribute("data-ro-hidden", "true");
        else btn.removeAttribute("data-ro-hidden");
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(scan);
    };

    scan();
    const observer = new MutationObserver(schedule);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      reset();
    };
  }, [active]);

  return <div ref={rootRef}>{children}</div>;
}
