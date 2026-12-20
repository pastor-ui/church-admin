"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Triangle } from "lucide-react";

/** 사용 중 / 숨김 스위치 */
export function HiddenSwitch({
  hidden,
  onToggle,
}: {
  hidden: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!hidden}
      onClick={onToggle}
      title={
        hidden
          ? "숨김: 입력 버튼·자동분류·차기 예산에서 숨김, 예산이나 금액이 있는 해의 예산표·보고서에는 원래 자리에 표시 — 클릭하면 다시 사용"
          : "사용 중 — 클릭하면 숨김으로 전환 (기록과 예산은 그대로)"
      }
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
        hidden
          ? "bg-slate-100 border-slate-300 text-slate-500 hover:bg-slate-200"
          : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
      }`}
    >
      {hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
      {hidden ? "숨김" : "사용 중"}
    </button>
  );
}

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
  stacked = false,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (toIndex: number) => void;
  /** 위·아래로 쌓은 얇은 버튼 — 줄(relative) 왼쪽 여백에 띄워 내용을 밀지 않음 */
  stacked?: boolean;
}) {
  const btn = `inline-flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:border-teal-500 hover:text-teal-700 hover:bg-teal-50 ${
    stacked
      ? "w-6 h-[18px] first:rounded-t-md last:rounded-b-md last:border-t-0 disabled:text-slate-300 disabled:pointer-events-none"
      : "w-7 h-7 rounded-lg disabled:opacity-35 disabled:pointer-events-none"
  }`;
  const icon = `${stacked ? "w-2.5 h-2.5" : "w-3 h-3"} fill-current`;
  return (
    <span
      className={
        stacked
          ? "absolute left-[3px] top-1.5 flex flex-col"
          : "inline-flex items-center gap-1 shrink-0"
      }
    >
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

/**
 * 자동분류 키워드 입력칸
 *  - 입력 중에는 친 글자를 그대로(draftText) 두어 쉼표·공백이 지워지지 않게 하고,
 *    칸을 벗어나거나 Enter를 누를 때만 키워드 배열로 정리해 저장
 */
export function KeywordInput({
  keywords,
  onSave,
  disabled,
  placeholder,
  ariaLabel,
  className,
}: {
  keywords: string[];
  onSave: (next: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const saved = keywords.join(", ");
  const [draftText, setDraftText] = useState<string | null>(null);

  const commit = (): string => {
    if (draftText === null) return saved;
    const next = parseKeywords(draftText);
    const text = next.join(", ");
    if (text !== saved) onSave(next);
    return text;
  };

  return (
    <input
      type="text"
      value={draftText ?? saved}
      onFocus={() => setDraftText(saved)}
      onChange={(e) => setDraftText(e.target.value)}
      onBlur={() => {
        commit();
        setDraftText(null);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
        if (e.key === "Enter") {
          e.preventDefault();
          setDraftText(commit());
        } else if (e.key === "Escape") {
          setDraftText(saved);
        }
      }}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
    />
  );
}
