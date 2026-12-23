"use client";

import React from "react";
import { Check, CheckCircle2 } from "lucide-react";
import { UI_TOOLBAR_BTN } from "@/lib/ui-tokens";

/**
 * 출석 완료 토글 버튼
 *  - 완료 전: 흰색 테두리 / 완료 후: 노란 파스텔 채움 — 글자·크기는 그대로라 화면이 들썩이지 않음
 */
export function AttendanceDoneButton({
  done,
  onChange,
  label,
}: {
  done: boolean;
  onChange: (done: boolean) => void;
  /** 화면 낭독용 대상 이름 (예: "12.13 주일 오전예배") */
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!done)}
      aria-pressed={done}
      aria-label={`${label} 출석 완료`}
      title={done ? "클릭하면 다시 수정할 수 있습니다" : "출석 체크를 마치면 눌러 주세요"}
      className={`${UI_TOOLBAR_BTN} border ${
        done
          ? "border-amber-300/90 bg-yellow-100/90 text-amber-950 hover:bg-yellow-200/80"
          : "border-slate-300 bg-white text-slate-600 hover:border-amber-300 hover:bg-yellow-50/60"
      }`}
    >
      {done ? (
        <Check className="w-4 h-4 shrink-0 stroke-[3] text-amber-600" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 text-slate-400" />
      )}
      출석 완료
    </button>
  );
}

/** 완료 전·후 글자만 바뀌는 문구 — 긴 쪽 너비를 미리 잡아 옆 버튼이 움직이지 않음 */
export function AttendanceStateText({
  done,
  before,
  after,
}: {
  done: boolean;
  before: string;
  after: string;
}) {
  return (
    <span className="inline-grid sm:whitespace-nowrap break-keep">
      <span className={`col-start-1 row-start-1 ${done ? "invisible" : ""}`}>{before}</span>
      <span className={`col-start-1 row-start-1 ${done ? "" : "invisible"}`}>{after}</span>
    </span>
  );
}
