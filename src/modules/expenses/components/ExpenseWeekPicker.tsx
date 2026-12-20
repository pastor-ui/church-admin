"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { getChurchWeek } from "@/lib/church-week";
import {
  UI_DATE_PICKER_BASE,
  UI_DATE_PICKER_FIXED_MIN_W,
  UI_DATE_PICKER_ICON,
} from "@/lib/ui-tokens";

/** 지출 주간 라벨 (교회 주간 월요일~주일): `2026.12.13 주간 (12.07~12.13)` */
export function expenseWeekLabel(sundayISO: string): string {
  return getChurchWeek(sundayISO).label;
}

function shiftWeekBack(sundayISO: string) {
  const [y, m, d] = sundayISO.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) - 7);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

interface ExpenseWeekPickerProps {
  /** 선택된 주의 주일 */
  weekSunday: string;
  /** 고를 수 있는 주일 목록 (최신순) */
  sundays: string[];
  /** 다가오는 주일 = 오늘이 속한 주간(월~주일)의 주일 (이번 주 배지 기준) */
  latestSunday: string;
  /** 월간 전체 보기 중이면 월 라벨 표시 */
  monthLabel?: string;
  onSelect: (sundayISO: string) => void;
}

/**
 * 지출 입력 주간 선택 드롭다운 (로즈 톤) — 수입 입력의 날짜 버튼과 같은 44px 규격.
 * 클릭하면 주간 목록이 열립니다. (다른 날짜의 주는 옆의 `날짜 선택` 버튼으로)
 */
export function ExpenseWeekPicker({
  weekSunday,
  sundays,
  latestSunday,
  monthLabel,
  onSelect,
}: ExpenseWeekPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0 max-w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${UI_DATE_PICKER_BASE} ${UI_DATE_PICKER_FIXED_MIN_W} max-md:min-w-0 max-md:max-w-full max-md:px-3 max-md:text-[15px] justify-between gap-2 bg-rose-50 border-rose-200 hover:bg-rose-100/70 hover:border-rose-300 text-slate-900`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className={`${UI_DATE_PICKER_ICON} text-rose-700`} />
          {monthLabel ? (
            <span className="truncate">{monthLabel}</span>
          ) : (
            <>
              {/* 모바일은 연도를 빼고 짧게 */}
              <span className="truncate md:hidden">
                {expenseWeekLabel(weekSunday).replace(/^\d{4}\./, "")}
              </span>
              <span className="truncate hidden md:inline">
                {expenseWeekLabel(weekSunday)}
              </span>
            </>
          )}
          {!monthLabel && weekSunday === latestSunday && (
            <span className="max-sm:hidden text-[12px] font-semibold px-2 py-0.5 rounded-full bg-rose-700 text-white whitespace-nowrap leading-none shrink-0">
              이번 주
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+6px)] z-40 min-w-[320px] w-max max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-300 bg-white shadow-xl overflow-hidden"
        >
          <div className="max-h-[320px] overflow-y-auto py-1">
            {sundays.map((s) => {
              const active = !monthLabel && s === weekSunday;
              return (
                <button
                  key={s}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onSelect(s);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-sm tabular-nums transition-colors ${
                    active
                      ? "bg-rose-50 text-rose-900 font-bold"
                      : "text-slate-700 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span className="whitespace-nowrap shrink-0">{expenseWeekLabel(s)}</span>
                  {s === latestSunday ? (
                    <span className="whitespace-nowrap shrink-0 text-[11px] font-bold text-rose-700">이번 주</span>
                  ) : s === shiftWeekBack(latestSunday) ? (
                    <span className="whitespace-nowrap shrink-0 text-[11px] font-bold text-slate-400">지난주</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
