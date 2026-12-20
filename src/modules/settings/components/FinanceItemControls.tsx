"use client";

import React from "react";
import { Triangle } from "lucide-react";

/** 예산표 안의 작은 `숨김` 배지 */
export function HiddenBadge() {
  return (
    <span
      title="지금은 지출 계획이 없어 숨긴 항목 — 편성된 예산은 합계에 그대로 포함"
      className="ml-1.5 inline-block rounded-full border border-slate-300 bg-slate-100 px-1.5 py-px align-middle text-[10.5px] font-bold text-slate-500 whitespace-nowrap"
    >
      숨김
    </span>
  );
}

/** 순서 이동 ▲▼ (첫 항목 ▲ · 마지막 항목 ▼ 비활성) */
export function MoveButtons({
  label,
  index,
  count,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (toIndex: number) => void;
}) {
  const btn =
    "w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:border-teal-500 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-35 disabled:pointer-events-none";
  const icon = "w-3 h-3 fill-current";
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onMove(index - 1)}
        disabled={index <= 0}
        title="위로"
        aria-label={`${label} 위로 이동`}
        className={btn}
      >
        <Triangle className={icon} />
      </button>
      <button
        type="button"
        onClick={() => onMove(index + 1)}
        disabled={index >= count - 1}
        title="아래로"
        aria-label={`${label} 아래로 이동`}
        className={btn}
      >
        <Triangle className={`${icon} rotate-180`} />
      </button>
    </span>
  );
}

/** 목록에서 한 항목을 toIndex 자리로 옮긴 새 배열 (자리가 같거나 범위를 벗어나면 null) */
export function moveItem<T>(list: T[], from: number, to: number): T[] | null {
  if (from < 0 || from === to || to < 0 || to >= list.length) return null;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** 쉼표로 구분한 키워드 → 배열 (앞뒤 공백·빈 값·중복 제거, 단어 사이 공백은 유지) */
export function parseKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[,，、]/)
        .map((s) => s.trim().replace(/\s+/g, " "))
        .filter(Boolean)
    )
  );
}
