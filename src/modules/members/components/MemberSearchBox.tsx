"use client";

import React, { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { filterByTypedName } from "@/lib/korean-search";
import type { CellGroup } from "@/modules/groups";
import { STATUS_BADGE_STYLES, getMemberStatusLabel, type Member } from "../types";
import { formatMemberRole } from "../roles";

interface MemberSearchBoxProps {
  value: string;
  onChange: (next: string) => void;
  members: Member[];
  cellGroups: CellGroup[];
  /** 자동찾기 목록에서 성도를 골랐을 때 */
  onPick: (member: Member) => void;
  /** 자동찾기 목록을 띄울지 (일괄 수정 중에는 아래 명단만 좁힘) */
  suggest: boolean;
}

const MAX_SUGGESTIONS = 12;

/**
 * 교적 관리 검색칸 — 이름을 치는 동안 맞는 성도를 바로 아래에 띄움
 *  - 이름 · 초성(ㄱㅁㅅ) 모두 가능, 보관함 성도까지 전체에서 찾음
 *  - ↑↓ 로 옮기고 엔터로 선택, ESC 로 닫기
 */
export function MemberSearchBox({
  value,
  onChange,
  members,
  cellGroups,
  onPick,
  suggest,
}: MemberSearchBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  const suggestions = useMemo(() => {
    const q = value.trim();
    if (!open || !suggest || !q) return [];
    return filterByTypedName(members, q)
      .sort(
        (a, b) =>
          Number(b.name.startsWith(q)) - Number(a.name.startsWith(q)) ||
          a.name.localeCompare(b.name, "ko")
      )
      .slice(0, MAX_SUGGESTIONS);
  }, [open, suggest, value, members]);

  const groupName = (m: Member) =>
    cellGroups.find((g) => g.id === (m.cellGroupId || m.previousGroupId))?.name;

  const pick = (m: Member) => {
    setOpen(false);
    inputRef.current?.blur();
    onPick(m);
  };

  return (
    <div className="relative flex-1 max-w-md">
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="성도 검색"
        aria-expanded={suggestions.length > 0}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onFocus={() => {
          setOpen(true);
          setHighlight(0);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (suggestions.length === 0 || e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((i) => (i + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight(
              (i) => (i - 1 + suggestions.length) % suggestions.length
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            const target = suggestions[highlight];
            if (target) pick(target);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="성도 이름, 초성(ㄱㅁㅅ), 세대, 연락처 검색"
        className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white pl-10 pr-10 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
      />
      {value !== "" && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="검색어 지우기"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      )}
      {suggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="찾은 성도"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 max-h-80 overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-xl py-1"
        >
          {suggestions.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="option"
              aria-selected={i === highlight}
              ref={
                i === highlight
                  ? (el) => el?.scrollIntoView({ block: "nearest" })
                  : undefined
              }
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setHighlight(i)}
              onClick={() => pick(m)}
              className={`w-full text-left px-3.5 py-2 flex items-center gap-2 ${
                i === highlight ? "bg-teal-50" : ""
              }`}
            >
              <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                {m.status === "소천" ? `故 ${m.name}` : m.name}
              </span>
              <span className="text-xs text-slate-500 truncate">
                {[formatMemberRole(m), groupName(m)].filter(Boolean).join(" · ")}
              </span>
              {m.status !== "출석" && (
                <span
                  className={`ml-auto shrink-0 text-[11px] font-semibold px-1.5 py-px rounded-md border ${STATUS_BADGE_STYLES[m.status]}`}
                >
                  {getMemberStatusLabel(m.status)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
