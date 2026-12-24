"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { matchKoreanSearch } from "@/lib/korean-search";
import type { Member } from "@/modules/members/types";
import {
  formatMemberRole,
  isClergyRole,
  PASTOR_FAMILY_LABEL,
  type MemberRoleItem,
} from "@/modules/members/roles";
import type { CellGroup } from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";

interface LeaderPickerInputProps {
  value: string;
  onChange: (leaderName: string, leaderId?: string) => void;
  members: Member[];
  cellGroups: CellGroup[];
  settings?: { memberRoles?: MemberRoleItem[] } | null;
  placeholder?: string;
  className?: string;
  /** 접근성 라벨 */
  label?: string;
}

/**
 * 목장 리더 입력 — 활동 성도 · 교역자 자동완성 (이름 · 초성 검색)
 *  - 항목: `이름 (직분 · 현재 목장)` → 선택 시 leaderName + leaderId 함께 전달
 *  - 직접 입력(부부 리더 `김철수·이영희` 등)이나 비워 두기(미정)도 그대로 허용 → leaderId 없음
 */
export function LeaderPickerInput({
  value,
  onChange,
  members,
  cellGroups,
  settings,
  placeholder,
  className = "",
  label,
}: LeaderPickerInputProps) {
  const tx = useLabelText();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const groupName = useMemo(
    () => new Map(cellGroups.map((g) => [g.id, g.name])),
    [cellGroups]
  );

  const candidates = useMemo(() => {
    const pool = members.filter(
      (m) =>
        m.status === "출석" ||
        (m.status === "새가족" && m.newcomerStage !== "보류·중단")
    );
    const q = value.trim() === "미정" ? "" : value.trim();
    return pool
      .filter((m) => matchKoreanSearch(m.name, q))
      .sort((a, b) => {
        // 이름이 검색어로 시작하는 성도 먼저, 그다음 가나다
        const as = q && a.name.startsWith(q) ? 0 : 1;
        const bs = q && b.name.startsWith(q) ? 0 : 1;
        return as - bs || a.name.localeCompare(b.name, "ko");
      })
      .slice(0, 30);
  }, [members, value]);

  const describe = (m: Member) => {
    const clergy = isClergyRole(m.role, settings);
    const where = clergy
      ? PASTOR_FAMILY_LABEL
      : m.status === "새가족"
      ? "새가족"
      : m.cellGroupId
      ? groupName.get(m.cellGroupId) ?? "미배정"
      : "미배정";
    return `${formatMemberRole(m) || "성도"} · ${where}`;
  };

  const pick = (m: Member) => {
    onChange(m.name, m.id);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative">
      <input
        type="text"
        role="combobox"
        aria-label={label ?? tx("목장 리더")}
        aria-expanded={open}
        aria-autocomplete="list"
        value={value}
        placeholder={placeholder ?? tx("리더 이름 또는 초성")}
        onFocus={() => {
          setOpen(true);
          setHighlight(0);
        }}
        onChange={(e) => {
          onChange(e.target.value, undefined);
          setOpen(true);
          setHighlight(0);
        }}
        onKeyDown={(e) => {
          if (!open || candidates.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(candidates.length - 1, h + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(0, h - 1));
          } else if (e.key === "Enter") {
            const m = candidates[highlight];
            if (m && value.trim() !== "") {
              e.preventDefault();
              pick(m);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={className}
      />
      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+4px)] z-40 w-[260px] max-w-[calc(100vw-2rem)] max-h-64 overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-xl py-1"
        >
          <button
            type="button"
            role="option"
            aria-selected={false}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("", undefined);
              setOpen(false);
            }}
            className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50"
          >
            미정 (비워 두기)
          </button>
          {candidates.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-400">
              일치하는 성도가 없습니다. 입력한 이름 그대로 저장됩니다.
            </p>
          ) : (
            candidates.map((m, i) => (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={i === highlight}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => pick(m)}
                className={`w-full text-left px-3 py-1.5 text-sm flex items-baseline gap-1.5 ${
                  i === highlight ? "bg-teal-50" : "hover:bg-slate-50"
                }`}
              >
                <span className="font-bold text-slate-900 whitespace-nowrap">{m.name}</span>
                <span className="text-[12px] text-slate-500 truncate">({describe(m)})</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
