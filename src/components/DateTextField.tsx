"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import {
  finishDateTyping,
  formatDateTyping,
  isCompleteDate,
} from "@/lib/date-input";

interface DateTextFieldProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  /** 접근성 이름과 안내에 쓰는 항목명 (예: 생년월일) */
  label: string;
  /** 음력 날짜 (양력에 없는 2월 30일도 받음) */
  lunar?: boolean;
  inputClassName: string;
  className?: string;
}

/**
 * 날짜 입력칸 — `19780120`처럼 숫자만 이어서 치면 `1978-01-20`으로 채워집니다.
 *  - 달력 아이콘으로 고를 수도 있고, × 로 한 번에 비울 수 있습니다.
 *  - 덜 적었거나 없는 날짜도 onChange로 그대로 넘기므로, 저장하는 쪽에서 isCompleteDate로 확인합니다.
 */
export function DateTextField({
  id,
  value,
  onChange,
  label,
  lunar = false,
  inputClassName,
  className = "",
}: DateTextFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const caretDigits = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);

  // 중간을 고쳐도 커서가 끝으로 튀지 않도록, 커서 앞 숫자 개수를 기준으로 되돌림
  useLayoutEffect(() => {
    const el = inputRef.current;
    const want = caretDigits.current;
    caretDigits.current = null;
    if (!el || want === null || document.activeElement !== el) return;
    let pos = 0;
    let seen = 0;
    while (pos < el.value.length && seen < want) {
      if (/\d/.test(el.value[pos])) seen += 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
  }, [value]);

  const showError =
    value !== "" && !isCompleteDate(value, lunar) && (!focused || value.length >= 10);

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={label}
            aria-invalid={showError}
            value={value}
            placeholder="예: 19780120"
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              const done = finishDateTyping(value);
              if (done !== value) onChange(done);
            }}
            onChange={(e) => {
              const raw = e.target.value;
              const next = formatDateTyping(raw);
              const caret = e.target.selectionStart ?? raw.length;
              if (caret < raw.length) {
                caretDigits.current = raw.slice(0, caret).replace(/\D/g, "").length;
              }
              onChange(next);
            }}
            className={`w-full tabular-nums ${inputClassName} !pr-9 ${
              showError ? "!border-rose-400" : ""
            }`}
          />
          <span
            title={`${label} 달력에서 고르기`}
            className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-teal-700 hover:bg-teal-50"
          >
            <CalendarDays className="w-4 h-4" />
            <input
              type="date"
              tabIndex={-1}
              aria-label={`${label} 달력에서 고르기`}
              value={isCompleteDate(value) ? value : ""}
              onChange={(e) => {
                if (e.target.value) onChange(e.target.value);
              }}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {
                  // showPicker가 없는 브라우저는 칸을 누르면 달력이 바로 열림
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </span>
        </div>
        {value !== "" && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={`${label} 비우기`}
            title={`${label} 비우기`}
            className="shrink-0 w-9 h-9 rounded-xl border border-slate-300 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 active:bg-rose-100 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {showError && (
        <p className="mt-1 text-xs font-semibold text-rose-600">
          없는 날짜이거나 덜 적었습니다. 8자리로 적어 주세요. (예: 19780120)
        </p>
      )}
    </div>
  );
}
