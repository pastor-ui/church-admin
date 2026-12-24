"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { matchKoreanSearch } from "@/lib/korean-search";
import type { Member } from "@/modules/members/types";
import { getMemberStatusLabel } from "@/modules/members/types";
import type { CellGroup } from "@/modules/groups/types";
import { formatMemberRole } from "@/modules/members/roles";

/** 성도 한 줄 설명: `출석 · 2목장 · 권사` */
export function describeMemberBrief(m: Member, cellGroups: CellGroup[]): string {
  const group = cellGroups.find((g) => g.id === (m.cellGroupId || m.previousGroupId))?.name;
  return [getMemberStatusLabel(m.status), group, formatMemberRole(m)].filter(Boolean).join(" · ");
}

interface MemberSearchPickerProps {
  members: Member[];
  cellGroups: CellGroup[];
  value?: string;
  onChange: (memberId: string | undefined) => void;
  placeholder?: string;
  /** 이 이름과 같은 성도를 목록 맨 위에 '이름 같음'으로 표시 */
  suggestName?: string;
  /** 목록을 입력칸 아래에 항상 펼쳐 둘지 (모달 안 큰 선택 목록용) */
  inline?: boolean;
  autoFocus?: boolean;
}

/**
 * 우리 교회 성도 검색 선택 (이름·초성 검색, 4-2.38)
 *  - 외부 헌금자 → 성도 합치기, 외부 헌금자 가족 연결에서 공용
 */
export function MemberSearchPicker({
  members,
  cellGroups,
  value,
  onChange,
  placeholder = "성도 이름 또는 초성 검색",
  suggestName,
  inline = false,
  autoFocus = false,
}: MemberSearchPickerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const selected = members.find((m) => m.id === value);

  useEffect(() => {
    if (!open || inline) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, inline]);

  const suggest = (suggestName ?? "").trim();
  const list = useMemo(() => {
    const q = query.trim();
    return members
      .filter((m) => (q ? matchKoreanSearch(m.name, q) : true))
      .sort((a, b) => {
        const as = suggest && a.name.trim() === suggest ? 0 : 1;
        const bs = suggest && b.name.trim() === suggest ? 0 : 1;
        const ap = q && a.name.startsWith(q) ? 0 : 1;
        const bp = q && b.name.startsWith(q) ? 0 : 1;
        return as - bs || ap - bp || a.name.localeCompare(b.name, "ko");
      })
      .slice(0, inline ? 60 : 30);
  }, [members, query, suggest, inline]);

  const showList = inline || open;

  return (
    <div ref={wrapRef} className="relative">
      {selected && !inline ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-300 bg-teal-50/60 px-3 py-2">
          <span className="min-w-0">
            <span className="text-sm font-bold text-slate-900">{selected.name}</span>
            <span className="ml-1.5 text-[12px] text-slate-500">
              {describeMemberBrief(selected, cellGroups)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onChange(undefined)}
            aria-label="선택한 성도 지우기"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            autoFocus={autoFocus}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "Enter") {
                e.preventDefault();
                if (list[0]) {
                  onChange(list[0].id);
                  setOpen(false);
                  setQuery("");
                }
              }
            }}
            placeholder={placeholder}
            className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-2 text-sm"
          />
        </div>
      )}
      {showList && (!selected || inline) && (
        <ul
          className={
            inline
              ? "mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100"
              : "absolute z-[80] left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-xl divide-y divide-slate-100"
          }
        >
          {list.length === 0 ? (
            <li className="px-3 py-3 text-xs text-slate-400 text-center">
              검색된 성도가 없습니다
            </li>
          ) : (
            list.map((m) => {
              const active = m.id === value;
              const same = suggest && m.name.trim() === suggest;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onChange(m.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 ${
                      active ? "bg-teal-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className={`text-sm font-bold ${active ? "text-teal-800" : "text-slate-900"}`}>
                        {m.name}
                      </span>
                      <span className="ml-1.5 text-[12px] text-slate-500">
                        {describeMemberBrief(m, cellGroups)}
                      </span>
                    </span>
                    {same && (
                      <span className="shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                        이름 같음
                      </span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
