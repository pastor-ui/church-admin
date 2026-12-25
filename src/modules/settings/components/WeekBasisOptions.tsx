"use client";

import React from "react";
import { formatShortDate } from "@/lib/mock-store";
import {
  addDaysISO,
  getChurchWeek,
  latestSundayOnOrBefore,
  WEEK_BASIS_LABELS,
  type WeekBasis,
} from "@/lib/church-week";
import { useTodayISO } from "@/lib/use-today";

const OPTIONS: { value: WeekBasis; hint: string }[] = [
  { value: "mon-sun", hint: "주일에 지난 한 주를 결산하는 교회" },
  { value: "sun-sat", hint: "주일 헌금부터 그 주 토요일까지 묶는 교회" },
];

/**
 * 재정 주간 기준 고르기 (첫 설치 화면 · 교회 설정 공용)
 *  - 예시는 헷갈리지 않게 월말 · 연말 · 절기를 피한 평범한 주, 올해 6월 중순의 수요일(10~16일)로 보여 줌
 */
export function WeekBasisOptions({
  value,
  onChange,
  disabled = false,
}: {
  value: WeekBasis;
  onChange: (next: WeekBasis) => void;
  disabled?: boolean;
}) {
  const today = useTodayISO();
  const exampleISO = addDaysISO(latestSundayOnOrBefore(`${today.slice(0, 4)}-06-13`), 3);
  return (
    // 놓이는 칸의 너비에 맞춤: 좁은 첫 설치 화면은 위아래로, 넓은 교회 설정은 나란히
    <div className="@container">
      <div role="radiogroup" aria-label="한 주의 기준" className="grid grid-cols-1 @lg:grid-cols-2 gap-2.5">
        {OPTIONS.map(({ value: basis, hint }) => {
          const active = basis === value;
          const exampleWeek = getChurchWeek(exampleISO, basis);
          return (
            <button
              key={basis}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(basis)}
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                active
                  ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                  : "border-slate-300 bg-white hover:bg-slate-50"
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 shrink-0 rounded-full border-2 ${
                  active ? "border-teal-700 bg-teal-700 shadow-[inset_0_0_0_2.5px_white]" : "border-slate-400"
                }`}
              />
              <span className="min-w-0 space-y-1 break-keep">
                <span className="block text-sm font-bold text-slate-900">{WEEK_BASIS_LABELS[basis]}</span>
                <span className="block text-xs text-slate-600">{hint}</span>
                <span className="block text-xs text-slate-500 tabular-nums leading-relaxed">
                  예) 6월 {Number(exampleISO.slice(8))}일 수요일에 적은 내역은
                  <br />
                  {formatShortDate(exampleWeek.sundayISO)} 주간 ({exampleWeek.shortRange})에 들어갑니다.
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
