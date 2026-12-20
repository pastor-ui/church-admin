"use client";

import React, { forwardRef, useEffect, useState } from "react";
import {
  formatKoreanAmountHint,
  parseKoreanAmount,
} from "@/lib/amount-utils";

interface KoreanAmountInputProps {
  value: number;
  onChange: (amount: number) => void;
  onEnter?: (parsedAmount: number) => void;
  onEscape?: () => void;
  placeholder?: string;
  className?: string;
  showHint?: boolean;
  compactHint?: boolean;
  /** 한글 금액 힌트를 입력창 아래 줄 대신 입력창 안 왼쪽에 표시 (라벨·버튼과 수직 중앙 정렬 유지) */
  inlineHint?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
}

export const KoreanAmountInput = forwardRef<
  HTMLInputElement,
  KoreanAmountInputProps
>(function KoreanAmountInput(
  {
    value,
    onChange,
    onEnter,
    onEscape,
    placeholder = "예: 5만, 3.5만, 100,000",
    className = "",
    showHint = true,
    compactHint = false,
    inlineHint = false,
    disabled = false,
    autoFocus = false,
    ariaLabel,
  },
  ref
) {
  const [text, setText] = useState<string>(
    value > 0 ? value.toLocaleString("ko-KR") : ""
  );
  const [isFocused, setIsFocused] = useState(false);

  // Sync external resets/updates when not actively typing shortcut text
  useEffect(() => {
    if (!isFocused) {
      setText(value > 0 ? value.toLocaleString("ko-KR") : "");
    } else if (value === 0 && text !== "" && !/[만천억백]/.test(text)) {
      setText("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits, commas, dot, and Korean unit shortcuts
    const hasKoreanUnit = /[만천억백]/.test(raw);

    if (hasKoreanUnit) {
      setText(raw);
      const parsed = parseKoreanAmount(raw);
      onChange(parsed);
    } else {
      const cleaned = raw.replace(/[^0-9.]/g, "");
      if (cleaned.includes(".")) {
        // User may be typing "3.5" before "만"
        setText(cleaned);
      } else {
        const num = cleaned ? Number(cleaned) : 0;
        setText(num > 0 ? num.toLocaleString("ko-KR") : "");
        onChange(num);
      }
    }
  };

  const commitValue = (): number => {
    const parsed = parseKoreanAmount(text);
    onChange(parsed);
    setText(parsed > 0 ? parsed.toLocaleString("ko-KR") : "");
    return parsed;
  };

  const handleBlur = () => {
    setIsFocused(false);
    commitValue();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onEscape?.();
      return;
    }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const parsed = commitValue();
      onEnter?.(parsed);
    }
  };

  const liveNumeric = text ? parseKoreanAmount(text) : value;
  const hint = showHint ? formatKoreanAmountHint(liveNumeric) : "";

  return (
    <div className={inlineHint ? "w-full relative" : "w-full"}>
      <input
        ref={ref}
        type="text"
        inputMode="text"
        autoFocus={autoFocus}
        disabled={disabled}
        aria-label={ariaLabel}
        value={text}
        onFocus={(e) => {
          setIsFocused(true);
          if (autoFocus) {
            e.currentTarget.select();
          }
        }}
        onBlur={handleBlur}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums font-bold text-right text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 ${className}`}
      />
      {showHint && inlineHint && hint && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-teal-700 whitespace-nowrap">
          {hint}
        </span>
      )}
      {showHint && !inlineHint && (
        <p
          className={`text-right leading-none mt-1 ${
            compactHint ? "text-[12px]" : "text-[13px]"
          } ${hint ? "text-teal-700 font-medium" : "text-transparent select-none"}`}
        >
          {hint || "-"}
        </p>
      )}
    </div>
  );
});
