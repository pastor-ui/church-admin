"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface PrintPortalProps {
  /** PDF로 저장할 때 기본 파일 이름 */
  title: string;
  orientation?: "portrait" | "landscape";
  /** 종이 여백. 종이 끝까지 그림을 채울 때는 "0" */
  margin?: string;
  onDone: () => void;
  children: React.ReactNode;
}

/**
 * 창(모달) 안에서도 쓸 수 있는 인쇄 전용 영역
 *  - 화면에 있는 동안 body 바로 아래에 서식을 붙이고 인쇄 창을 한 번 엽니다.
 *  - 인쇄할 때는 이 서식만 남기고 나머지 화면은 모두 빼므로(globals.css `printing-portal`)
 *    뒤에 열려 있는 창이나 긴 목록 때문에 빈 페이지가 생기지 않습니다.
 */
export function PrintPortal({
  title,
  orientation = "portrait",
  margin = "10mm",
  onDone,
  children,
}: PrintPortalProps) {
  const [mounted, setMounted] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const prevTitle = document.title;
    document.body.classList.add("printing-portal");
    document.title = title;

    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(doneTimer);
      // 휴대폰은 미리보기를 그리는 중에 afterprint 가 먼저 오기도 해서 잠시 뒤에 정리
      doneTimer = setTimeout(() => onDoneRef.current(), 600);
    };
    window.addEventListener("afterprint", finish);
    const printTimer = setTimeout(() => window.print(), 80);
    // afterprint 가 오지 않는 브라우저 대비
    const fallback = setTimeout(() => onDoneRef.current(), 60_000);

    return () => {
      clearTimeout(printTimer);
      clearTimeout(doneTimer);
      clearTimeout(fallback);
      window.removeEventListener("afterprint", finish);
      document.body.classList.remove("printing-portal");
      document.title = prevTitle;
    };
  }, [mounted, title]);

  if (!mounted) return null;
  return createPortal(
    <div className="print-portal">
      <style>{`@media print { @page { size: A4 ${orientation}; margin: ${margin}; } }`}</style>
      {children}
    </div>,
    document.body
  );
}

/** 인쇄 버튼용 상태 — 누를 때마다 새 번호를 주어 연달아 눌러도 다시 인쇄됨 */
export function usePrintRequest() {
  const [requestId, setRequestId] = useState(0);
  return {
    requestId,
    requestPrint: () => setRequestId((n) => n + 1),
    clearPrint: () => setRequestId(0),
  };
}
