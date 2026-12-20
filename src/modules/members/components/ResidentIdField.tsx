"use client";

import React, { useState } from "react";
import {
  formatResidentIdInput,
  isValidResidentIdInput,
  maskResidentId,
  normalizeResidentId,
} from "../resident-id";

/**
 * 주민등록번호 입력 칸 (외부 헌금자·영수증 직접 수정·수기 영수증 공용)
 *  - 저장된 번호는 항상 `XXXXXX-X******` 마스킹으로만 보여 주고 [다시 입력] / [지우기]
 *  - 입력 중에는 숫자만 받아 자동 하이픈, 13자리가 아니면 빨간 테두리 + 안내
 *  - value: 정규화된 번호 또는 입력 중 문자열 ("" = 없음)
 */
export function ResidentIdField({
  value,
  onChange,
  placeholder = "예: 800101-1234567 (모르면 비워 두기)",
  clearLabel = "지우기",
  size = "md",
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  clearLabel?: string;
  size?: "sm" | "md";
}) {
  const stored = normalizeResidentId(value);
  const [editing, setEditing] = useState(!stored);
  const invalid = value.trim() !== "" && !isValidResidentIdInput(value);
  const pad = size === "sm" ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-sm";

  if (stored && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-xl border border-slate-300 bg-slate-50 ${pad} font-semibold text-slate-800 tabular-nums tracking-wide`}
        >
          {maskResidentId(stored)}
        </span>
        <button
          type="button"
          onClick={() => {
            setEditing(true);
            onChange("");
          }}
          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100"
        >
          다시 입력
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(true);
            onChange("");
          }}
          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50"
        >
          {clearLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        maxLength={14}
        value={value}
        onChange={(e) => onChange(formatResidentIdInput(e.target.value))}
        onBlur={() => {
          if (normalizeResidentId(value)) setEditing(false);
        }}
        placeholder={placeholder}
        className={`w-full rounded-xl border ${pad} text-slate-900 tabular-nums focus:outline-none focus:ring-2 ${
          invalid
            ? "border-rose-400 focus:ring-rose-500/20"
            : "border-slate-300 focus:ring-teal-500/20"
        }`}
      />
      {invalid && (
        <p className="text-xs font-semibold text-rose-600">
          숫자 13자리를 모두 입력해 주세요. (없으면 칸을 비워 두세요)
        </p>
      )}
    </div>
  );
}
