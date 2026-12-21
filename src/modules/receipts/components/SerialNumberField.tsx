"use client";

import React from "react";
import { RotateCcw, AlertTriangle } from "lucide-react";
import { SERIAL_SEQ_MAX_LENGTH, sanitizeSerialSeqInput } from "../serial-number";

interface SerialNumberFieldProps {
  /** 앞 4자리 발급 연도 (자동, 고칠 수 없음) */
  year: number;
  /** 뒤 숫자 입력값 (숫자만) */
  seqInput: string;
  onSeqInputChange: (next: string) => void;
  /** 최종 일련번호 `YYYY-NNNN` (4자리 정렬) */
  serialNumber: string;
  /** 자동 제안 번호와 다를 때 되돌리기 */
  onReset?: () => void;
  /** 같은 번호를 쓰는 다른 발급 기록이 있으면 true */
  conflict: boolean;
  hint?: React.ReactNode;
}

/** 일련번호 `[발급 연도]-[뒤 숫자]` 입력칸 — 뒤 숫자만 고칠 수 있고 4자리로 맞춰 보여 줌 */
export function SerialNumberField({
  year,
  seqInput,
  onSeqInputChange,
  serialNumber,
  onReset,
  conflict,
  hint,
}: SerialNumberFieldProps) {
  return (
    <div className="text-xs font-bold text-slate-700 space-y-1">
      <span className="block">일련번호</span>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-stretch">
          <span
            title="발급 연도 (해마다 자동으로 바뀝니다)"
            className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 px-2.5 text-sm font-semibold tabular-nums text-slate-600"
          >
            {year}-
          </span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={SERIAL_SEQ_MAX_LENGTH}
            value={seqInput}
            onChange={(e) => onSeqInputChange(sanitizeSerialSeqInput(e.target.value))}
            aria-label="일련번호 뒤 숫자"
            className={`w-24 rounded-r-xl border px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
              conflict
                ? "border-amber-400 focus:ring-amber-400/30"
                : "border-slate-300 focus:ring-teal-500/20"
            }`}
          />
        </div>
        <span className="text-[12px] font-normal text-slate-500">
          → <span className="font-bold tabular-nums text-slate-800">{serialNumber}</span>
        </span>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
          >
            <RotateCcw className="h-3 w-3" />
            자동 번호로
          </button>
        )}
      </div>
      {conflict && (
        <p className="flex items-start gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[12px] font-semibold text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
          {serialNumber}은 이미 다른 발급 기록에 사용된 번호입니다.
        </p>
      )}
      {hint && <p className="text-[11.5px] font-normal text-slate-500">{hint}</p>}
    </div>
  );
}
