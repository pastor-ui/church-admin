"use client";

import React, { useMemo, useRef, useState } from "react";
import { extractChoseong } from "@/lib/korean-search";

export interface OfferingCategoryComboOption {
  id: string;
  name: string;
  /** 목록 오른쪽 작은 안내 (예: 과거) */
  hint?: string;
}

interface OfferingCategoryComboProps {
  valueId: string;
  label: string;
  options: OfferingCategoryComboOption[];
  /** 표시 상태 배지 색 (항목별 파스텔) */
  badgeClassName?: string;
  onPick: (id: string) => void;
}

/** 검색어와의 일치 순위 (작을수록 위) — 없으면 null */
function rankMatch(name: string, rawQuery: string): number | null {
  const q = rawQuery.replace(/\s+/g, "").toLowerCase();
  if (!q) return 3;
  const n = name.replace(/\s+/g, "").toLowerCase();
  if (n.startsWith(q)) return 0;
  if (n.includes(q)) return 1;
  const cho = extractChoseong(n);
  if (cho.startsWith(q)) return 1.5;
  if (cho.includes(q)) return 2;
  return null;
}

/**
 * 전체 총 내역 표의 '항목' 칸 — 클릭하면 즉시 텍스트 입력으로 바뀌고
 * 부분 일치·초성 검색(예: `십`, `ㅅㅇㅈ` → 십일조) 자동완성 후 Enter/클릭으로 바로 저장
 */
export function OfferingCategoryCombo({
  valueId,
  label,
  options,
  badgeClassName = "",
  onPick,
}: OfferingCategoryComboProps) {
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [idx, setIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    if (!editing) return [];
    return options
      .map((opt, order) => ({ opt, order, rank: rankMatch(opt.name, query) }))
      .filter((m): m is { opt: OfferingCategoryComboOption; order: number; rank: number } =>
        m.rank !== null
      )
      .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.order - b.order))
      .map((m) => m.opt);
  }, [editing, options, query]);

  const close = () => {
    setEditing(false);
    setQuery("");
    setIdx(0);
  };

  const pick = (opt: OfferingCategoryComboOption | undefined) => {
    close();
    if (opt && opt.id !== valueId) onPick(opt.id);
  };

  const scrollIntoView = (next: number) => {
    const el = listRef.current?.children[next] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setEditing(true);
          setQuery("");
          setIdx(0);
        }}
        title="클릭하여 항목 입력·검색 (초성 검색 가능, 예: ㅅㅇㅈ)"
        className={`w-full text-left truncate whitespace-nowrap rounded-lg border px-2 py-[3px] text-xs font-bold leading-5 cursor-text hover:ring-2 hover:ring-teal-500/20 transition-shadow ${badgeClassName}`}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="relative">
      <input
        autoFocus
        type="text"
        value={query}
        placeholder={label}
        aria-label="수입 항목 검색 입력"
        onChange={(e) => {
          setQuery(e.target.value);
          setIdx(0);
        }}
        onBlur={() => setTimeout(close, 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (matches.length === 0) return;
            const next = (idx + 1) % matches.length;
            setIdx(next);
            scrollIntoView(next);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (matches.length === 0) return;
            const next = (idx - 1 + matches.length) % matches.length;
            setIdx(next);
            scrollIntoView(next);
          } else if (e.key === "Escape") {
            e.preventDefault();
            close();
          } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            pick(query.trim() ? matches[idx] : undefined);
          }
        }}
        className="w-full rounded-lg border-2 border-teal-600 bg-white px-2 py-[2px] text-xs font-bold leading-5 text-slate-900 placeholder:text-slate-400 placeholder:font-semibold focus:outline-none"
      />
      <div
        ref={listRef}
        className="absolute left-0 top-[calc(100%+4px)] z-40 min-w-[190px] w-max max-w-[260px] max-h-56 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-xl py-1"
      >
        {matches.length === 0 ? (
          <div className="px-3 py-2 text-xs text-slate-400">일치하는 항목 없음</div>
        ) : (
          matches.map((opt, i) => (
            <button
              key={opt.id}
              type="button"
              onMouseEnter={() => setIdx(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(opt);
              }}
              className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-3 whitespace-nowrap ${
                i === idx
                  ? "bg-teal-50 text-teal-950 font-bold"
                  : "text-slate-800 hover:bg-slate-50"
              }`}
            >
              <span className="font-bold">
                {opt.name}
                {opt.id === valueId && (
                  <span className="ml-1 text-[10px] font-semibold text-teal-700">
                    현재
                  </span>
                )}
              </span>
              {opt.hint && (
                <span className="text-[10px] text-slate-400">{opt.hint}</span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
