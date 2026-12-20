"use client";

import React, { useRef } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { formatDateWithWeekday } from "@/lib/mock-store";
import {
  UI_DATE_PICKER_BASE,
  UI_DATE_PICKER_FIXED_MIN_W,
  UI_DATE_PICKER_ICON,
  UI_DATE_RECENT_BADGE,
} from "@/lib/ui-tokens";

interface DateBadgePickerProps {
  value: string;
  onChange: (nextDate: string) => void;
  ariaLabel?: string;
  badgeText?: string;
  suffixText?: string;
  tone?: "teal" | "sky" | "slate";
  /** @deprecated 전 페이지 단일 44px 규격 통일로 무시됨 */
  size?: "md" | "sm";
  fixedWidth?: boolean;
}

/**
 * 전 페이지 단일 공통 규격(h-[44px] · px-4 · text-[16px] font-bold · min-w-[256px])
 * 클릭 한 번으로 네이티브 달력을 바로 여는 공통 날짜 선택 버튼
 */
export function DateBadgePicker({
  value,
  onChange,
  ariaLabel = "날짜 선택",
  badgeText,
  suffixText,
  tone = "teal",
  fixedWidth = true,
}: DateBadgePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const toneStyle =
    tone === "sky"
      ? "bg-sky-50 border-sky-200 hover:bg-sky-100/80 hover:border-sky-300 text-slate-900"
      : tone === "slate"
      ? "bg-slate-50 border-slate-300 hover:bg-slate-100 hover:border-slate-400 text-slate-900"
      : "bg-teal-50 border-teal-200 hover:bg-teal-100/70 hover:border-teal-300 text-slate-900";

  const iconTone =
    tone === "sky"
      ? "text-sky-700"
      : tone === "slate"
      ? "text-slate-600"
      : "text-teal-700";

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div
      className={`relative justify-between gap-2 cursor-pointer select-none shrink-0 ${UI_DATE_PICKER_BASE} ${
        fixedWidth ? UI_DATE_PICKER_FIXED_MIN_W : ""
      } ${toneStyle}`}
      onClick={handleOpenPicker}
      title="클릭하여 날짜 변경"
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <Calendar className={`${UI_DATE_PICKER_ICON} ${iconTone}`} />
        <span className="whitespace-nowrap">
          {formatDateWithWeekday(value)}
          {suffixText ? ` ${suffixText}` : ""}
        </span>
        {badgeText && <span className={UI_DATE_RECENT_BADGE}>{badgeText}</span>}
      </span>
      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      <input
        ref={inputRef}
        type="date"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        onClick={(e) => {
          e.stopPropagation();
          try {
            if (typeof e.currentTarget.showPicker === "function") {
              e.currentTarget.showPicker();
            }
          } catch {
            // Native date input fallback
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
}
