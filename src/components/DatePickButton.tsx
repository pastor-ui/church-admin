"use client";

import React, { useRef, useState } from "react";
import { CalendarSearch } from "lucide-react";
import { isMobileViewport } from "@/lib/use-is-mobile";
import { MobileCalendarModal } from "./MobileCalendarModal";

interface DatePickButtonProps {
  /** 날짜 선택 시 (YYYY-MM-DD) */
  onPick: (dateISO: string) => void;
  /** 달력에서 처음 보일 날짜 */
  value?: string;
  max?: string;
  tone?: "rose" | "teal";
  label?: string;
  /** 좁은 PC 폭에서 글자 숨김 등 (예: "xl:hidden 2xl:inline") */
  labelClassName?: string;
  className?: string;
}

/**
 * 컴팩트 `날짜 선택` 버튼 — 누르면 브라우저 달력(showPicker)이 바로 열리고, 고른 날짜를 넘겨 줍니다.
 * (수입 입력 · 지출 입력에서 지난 주일/주간으로 한 번에 이동)
 * 모바일(< md)에서는 기본 달력이 버튼 위치에 붙어 화면 밖으로 밀리지 않도록 화면 중앙 달력 모달을 띄웁니다.
 */
export function DatePickButton({
  onPick,
  value,
  max,
  tone = "teal",
  label = "날짜 선택",
  labelClassName = "",
  className = "",
}: DatePickButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const open = () => {
    if (isMobileViewport()) {
      setMobileOpen(true);
      return;
    }
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
        return;
      }
    } catch {
      // showPicker를 지원하지 않거나 막힌 경우 → 포커스·클릭으로 대체
    }
    el.focus();
    el.click();
  };

  const toneCls =
    tone === "rose"
      ? "border-rose-200 text-rose-800 hover:bg-rose-50 hover:border-rose-300"
      : "border-teal-200 text-teal-800 hover:bg-teal-50 hover:border-teal-300";

  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <button
        type="button"
        onClick={open}
        title="달력에서 날짜를 골라 그 주로 이동"
        aria-label={label}
        className={`inline-flex items-center gap-1.5 h-[40px] px-2.5 rounded-xl border bg-white text-[13px] font-semibold whitespace-nowrap transition-colors ${toneCls}`}
      >
        <CalendarSearch className="w-4 h-4 shrink-0" />
        <span className={labelClassName}>{label}</span>
      </button>
      <input
        ref={inputRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value ?? ""}
        max={max}
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
        className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
      />
      {mobileOpen && (
        <MobileCalendarModal
          value={value}
          max={max}
          tone={tone}
          title={label}
          onPick={onPick}
          onClose={() => setMobileOpen(false)}
        />
      )}
    </span>
  );
}
