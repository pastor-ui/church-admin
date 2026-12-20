"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarSearch, ChevronLeft, ChevronRight, X } from "lucide-react";
import { kstTodayISO } from "@/lib/church-week";

interface MobileCalendarModalProps {
  /** 처음 보일 날짜 (YYYY-MM-DD) */
  value?: string;
  /** 고를 수 있는 마지막 날짜 (YYYY-MM-DD) */
  max?: string;
  title?: string;
  tone?: "rose" | "teal";
  onPick: (dateISO: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * 모바일(< md) 전용 날짜 선택 모달 — 브라우저 기본 달력 팝업이 버튼 위치에 붙어
 * 화면 밖으로 밀리는 문제를 피하려고, 화면 중앙에 고정된 달력을 띄웁니다.
 */
export function MobileCalendarModal({
  value,
  max,
  title = "날짜 선택",
  tone = "teal",
  onPick,
  onClose,
}: MobileCalendarModalProps) {
  const today = kstTodayISO();
  const base = /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? value! : today;
  const [view, setView] = useState({
    y: Number(base.slice(0, 4)),
    m: Number(base.slice(5, 7)),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m - 1, 1);
    const lead = first.getDay();
    const days = new Date(view.y, view.m, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d += 1) {
      out.push(`${view.y}-${pad(view.m)}-${pad(d)}`);
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [view]);

  const shift = (delta: number) =>
    setView((v) => {
      const idx = v.y * 12 + (v.m - 1) + delta;
      return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
    });

  const nextDisabled =
    !!max && `${view.y}-${pad(view.m)}` >= max.slice(0, 7);

  const selCls =
    tone === "rose"
      ? "bg-rose-600 text-white border-rose-600"
      : "bg-teal-700 text-white border-teal-700";
  const accentText = tone === "rose" ? "text-rose-700" : "text-teal-700";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 px-4 py-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[340px] rounded-2xl border border-slate-300 bg-white shadow-2xl p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
            <CalendarSearch className={`w-4 h-4 ${accentText}`} />
            {title}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 -mr-1 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="이전 달"
            className="w-10 h-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-[15px] font-extrabold text-slate-900 tabular-nums">
            {view.y}년 {view.m}월
          </span>
          <button
            type="button"
            onClick={() => shift(1)}
            disabled={nextDisabled}
            aria-label="다음 달"
            className="w-10 h-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, i) => (
            <span
              key={w}
              className={`text-[11.5px] font-bold py-1 ${
                i === 0 ? "text-rose-500" : i === 6 ? "text-sky-600" : "text-slate-400"
              }`}
            >
              {w}
            </span>
          ))}
          {cells.map((iso, i) => {
            if (!iso) return <span key={`e-${i}`} />;
            const disabled = !!max && iso > max;
            const selected = iso === value;
            const isToday = iso === today;
            const dow = i % 7;
            return (
              <button
                key={iso}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onPick(iso);
                  onClose();
                }}
                className={`h-10 rounded-xl border text-sm font-bold tabular-nums transition-colors disabled:opacity-25 ${
                  selected
                    ? selCls
                    : `border-transparent hover:bg-slate-100 ${
                        isToday ? "ring-1 ring-slate-300 " : ""
                      }${
                        dow === 0
                          ? "text-rose-600"
                          : dow === 6
                          ? "text-sky-700"
                          : "text-slate-800"
                      }`
                }`}
              >
                {Number(iso.slice(8, 10))}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!!max && today > max}
            onClick={() => {
              onPick(today);
              onClose();
            }}
            className="flex-1 h-10 rounded-xl border border-slate-300 bg-white text-[13px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            오늘
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-10 rounded-xl bg-slate-900 text-white text-[13px] font-bold hover:bg-slate-800"
          >
            닫기
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
