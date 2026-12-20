"use client";

import React from "react";
import { Check } from "lucide-react";
import { CELL_GROUP_COLOR_OPTIONS, type CellGroupColor } from "../index";

/** 목장 색상 선택: 16색 원형 — 직접 누른 색만 표시하고, 한 번 더 누르면 선택 해제 */
export function GroupColorPicker({
  value,
  onChange,
  emptyHint,
}: {
  /** 직접 고른 색 (고르지 않았으면 null) */
  value: CellGroupColor | null;
  onChange: (color: CellGroupColor | null) => void;
  /** 고르지 않았을 때 옆에 보이는 안내 */
  emptyHint?: string;
}) {
  const current = CELL_GROUP_COLOR_OPTIONS.find((o) => o.value === value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {CELL_GROUP_COLOR_OPTIONS.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.label}
            aria-label={`${opt.label} 색상 선택`}
            aria-pressed={selected}
            onClick={() => onChange(selected ? null : opt.value)}
            className={`group relative w-6 h-6 rounded-full flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-500 ${opt.swatch} ${
              selected
                ? "ring-2 ring-offset-2 ring-slate-800 scale-110 shadow-sm"
                : "opacity-85 hover:opacity-100 hover:scale-110"
            }`}
          >
            {selected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
            <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[12px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20">
              {opt.label}
            </span>
          </button>
        );
      })}
      {current ? (
        <span
          role="status"
          className="ml-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 whitespace-nowrap"
        >
          <span className={`w-3 h-3 rounded-full ${current.swatch}`} />
          {current.label}
        </span>
      ) : (
        emptyHint && <span className="ml-1 text-[12px] text-slate-400">{emptyHint}</span>
      )}
    </div>
  );
}
