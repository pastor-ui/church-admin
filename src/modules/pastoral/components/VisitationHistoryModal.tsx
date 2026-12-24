"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Search,
  MessageSquareHeart,
  Plus,
  Pin,
  ChevronRight,
  Calendar,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { matchKoreanSearch } from "@/lib/korean-search";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { VISITATION_TYPES, type VisitationType } from "../types";
import { formatMemberRole } from "@/modules/members/roles";

interface VisitationHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
  onOpenQuickInput: () => void;
}

export function VisitationHistoryModal({
  isOpen,
  onClose,
  onSelectMember,
  onOpenQuickInput,
}: VisitationHistoryModalProps) {
  const { visitations, members, cellGroups } = useChurchStore();
  const [typeFilter, setTypeFilter] = useState<"all" | VisitationType>("all");
  const [query, setQuery] = useState("");

  const sortedAll = useMemo(() => {
    return [...visitations].sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [visitations]);

  const countsByType = useMemo(() => {
    const counts: Record<string, number> = { all: sortedAll.length };
    for (const vt of VISITATION_TYPES) counts[vt.type] = 0;
    for (const v of sortedAll) {
      counts[v.type] = (counts[v.type] ?? 0) + 1;
    }
    return counts;
  }, [sortedAll]);

  const filteredList = useMemo(() => {
    const trimmed = query.trim();
    const lower = trimmed.toLowerCase();

    return sortedAll.filter((v) => {
      if (typeFilter !== "all" && v.type !== typeFilter) return false;
      if (!trimmed) return true;
      const member = members.find((m) => m.id === v.memberId);
      const nameMatch = member
        ? matchKoreanSearch(member.name, trimmed)
        : false;
      const memoMatch = v.memo.toLowerCase().includes(lower);
      return nameMatch || memoMatch;
    });
  }, [sortedAll, typeFilter, query, members]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-300 overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-300 bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  최근 심방 기록
                </h2>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 tabular-nums">
                  총 {sortedAll.length}건
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                항목을 클릭하면 해당 성도의 목회 노트 상세 화면으로 바로
                이동합니다
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuickInput();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              심방 입력
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-300 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="성도 이름(초성 가능) 또는 심방 내용 검색..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500 shrink-0 tabular-nums">
              조회 결과{" "}
              <strong className="text-slate-900">{filteredList.length}건</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                typeFilter === "all"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
              }`}
            >
              전체 ({countsByType.all ?? 0})
            </button>
            {VISITATION_TYPES.map((vt) => {
              const active = typeFilter === vt.type;
              return (
                <button
                  key={vt.type}
                  type="button"
                  onClick={() => setTypeFilter(vt.type)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                    active
                      ? vt.activeClass
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {vt.label} ({countsByType[vt.type] ?? 0})
                </button>
              );
            })}
          </div>
        </div>

        {/* Visitation List Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {filteredList.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <MessageSquareHeart className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-600">
                조건에 맞는 심방 기록이 없습니다
              </p>
              <p className="text-xs text-slate-400">
                필터를 바꾸거나 상단 &apos;+ 심방 입력&apos;으로 새 기록을 남겨
                보세요.
              </p>
            </div>
          ) : (
            filteredList.map((v) => {
              const member = members.find((m) => m.id === v.memberId);
              const group = member?.cellGroupId
                ? cellGroups.find((g) => g.id === member.cellGroupId)
                : undefined;
              const groupStyle = getSafeCellGroupStyle(group?.color);
              const typeMeta =
                VISITATION_TYPES.find((t) => t.type === v.type) ??
                VISITATION_TYPES[4];

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectMember(v.memberId);
                  }}
                  className="w-full text-left px-5 py-3.5 hover:bg-teal-50/40 transition-colors flex items-start justify-between gap-3 group"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-md border shrink-0 ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="text-sm font-extrabold text-slate-900 group-hover:text-teal-800">
                        {member?.status === "소천"
                          ? `故 ${member.name}`
                          : member?.name ?? "성도"}
                      </span>
                      {member && (
                        <span className="text-xs text-slate-500">
                          {formatMemberRole(member)}
                        </span>
                      )}
                      {group && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                        >
                          {group.name}
                        </span>
                      )}
                      {v.pinned && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200">
                          <Pin className="w-3 h-3" />
                          고정
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {v.memo}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {v.date}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-teal-700 transition-colors" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
