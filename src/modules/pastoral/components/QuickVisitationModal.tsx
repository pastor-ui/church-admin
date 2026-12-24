"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  MessageSquareHeart,
  Calendar,
  Check,
  Search,
  Pin,
} from "lucide-react";
import { useChurchStore, getTodayISO } from "@/lib/mock-store";
import { matchKoreanSearch } from "@/lib/korean-search";
import { VISITATION_TYPES, type VisitationType } from "../types";
import { formatMemberRole } from "@/modules/members/roles";

interface QuickVisitationModalProps {
  isOpen: boolean;
  defaultMemberId?: string;
  onClose: () => void;
  onSuccess?: (memberId: string) => void;
}

export function QuickVisitationModal({
  isOpen,
  defaultMemberId,
  onClose,
  onSuccess,
}: QuickVisitationModalProps) {
  const { members, cellGroups, addVisitation } = useChurchStore();

  const eligibleMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status !== "소천" &&
          m.status !== "이명/휴적" &&
          m.status !== "미정착(방문종료)"
      ),
    [members]
  );

  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    defaultMemberId || ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [date, setDate] = useState(getTodayISO);
  const [type, setType] = useState<VisitationType>("전화");
  const [memo, setMemo] = useState("");
  const [pinned, setPinned] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (defaultMemberId) {
      const target = eligibleMembers.find((m) => m.id === defaultMemberId);
      setSelectedMemberId(defaultMemberId);
      setSearchQuery(target?.name ?? "");
      setShowDropdown(false);
      setTimeout(() => memoRef.current?.focus(), 30);
    } else {
      setSelectedMemberId("");
      setSearchQuery("");
      setShowDropdown(true);
      setTimeout(() => searchInputRef.current?.focus(), 30);
    }
    setDate(getTodayISO());
    setMemo("");
    setPinned(false);
  }, [isOpen, defaultMemberId, eligibleMembers]);

  const candidates = useMemo(() => {
    const q = searchQuery.trim();
    return eligibleMembers
      .filter((m) => !q || matchKoreanSearch(m.name, q))
      .slice(0, 8)
      .map((m) => {
        const group = cellGroups.find((g) => g.id === m.cellGroupId);
        const labelGroup =
          m.status === "새가족"
            ? "새가족"
            : m.status === "장결자"
            ? "장결자"
            : m.status === "해외·기타"
            ? "해외·기타"
            : group?.name ?? "미배정";
        return { member: m, labelGroup };
      });
  }, [eligibleMembers, cellGroups, searchQuery]);

  if (!isOpen) return null;

  const selectedMember = eligibleMembers.find((m) => m.id === selectedMemberId);

  const handlePickMember = (id: string, name: string) => {
    setSelectedMemberId(id);
    setSearchQuery(name);
    setShowDropdown(false);
    setTimeout(() => memoRef.current?.focus(), 20);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let targetId = selectedMemberId;
    if (!targetId && candidates.length > 0) {
      targetId = candidates[0].member.id;
    }
    if (!targetId || !memo.trim()) return;
    addVisitation({
      memberId: targetId,
      date,
      type,
      memo,
      pinned,
    });
    setMemo("");
    setPinned(false);
    onSuccess?.(targetId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-300 overflow-visible">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                빠른 심방 기록
              </h2>
              <p className="text-xs text-slate-500">
                이름(초성 가능)을 타이핑해 성도를 찾고 바로 기록합니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* 성도 이름 초성/부분 타이핑 자동완성 검색 */}
          <div className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                대상 성도 검색
              </label>
              {selectedMember && (
                <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                  선택됨: {selectedMember.name} ({formatMemberRole(selectedMember)})
                </span>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 160)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedMemberId("");
                  setShowDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (candidates[0]) {
                      handlePickMember(
                        candidates[0].member.id,
                        candidates[0].member.name
                      );
                    }
                  }
                }}
                placeholder="이름 또는 초성 입력 (예: 김민수, ㄱㅁㅅ) → Enter"
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2.5 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedMemberId("");
                    setShowDropdown(true);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {showDropdown && (
              <div className="absolute left-0 right-0 top-[74px] z-30 rounded-xl bg-white border border-slate-300 shadow-xl max-h-52 overflow-y-auto py-1">
                {candidates.length === 0 ? (
                  <p className="px-3.5 py-3 text-xs text-slate-400 text-center">
                    일치하는 성도가 없습니다.
                  </p>
                ) : (
                  candidates.map(({ member, labelGroup }) => (
                    <button
                      key={member.id}
                      type="button"
                      onMouseDown={() =>
                        handlePickMember(member.id, member.name)
                      }
                      className={`w-full text-left px-3.5 py-2 text-xs hover:bg-blue-50 flex items-center justify-between gap-2 ${
                        selectedMemberId === member.id
                          ? "bg-blue-50/80 font-bold"
                          : ""
                      }`}
                    >
                      <span className="font-bold text-slate-900 text-sm">
                        {member.name}
                      </span>
                      <span className="text-slate-500">
                        {formatMemberRole(member)} · {labelGroup}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                심방 날짜
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                심방 종류
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VISITATION_TYPES.map((vt) => (
                  <button
                    key={vt.type}
                    type="button"
                    onClick={() => setType(vt.type)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      type === vt.type
                        ? vt.activeClass
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {vt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                심방 메모 · 기도제목
              </label>
              <button
                type="button"
                onClick={() => setPinned((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold transition-colors ${
                  pinned
                    ? "bg-amber-100 border-amber-300 text-amber-900"
                    : "bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100"
                }`}
              >
                <Pin
                  className={`w-3 h-3 ${
                    pinned ? "fill-amber-600 text-amber-700" : ""
                  }`}
                />
                📌 기억 핀 고정
              </button>
            </div>
            <textarea
              ref={memoRef}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={3}
              required
              placeholder="심방 내용, 기도제목, 다음 후속 조치 등을 간단히 적어주세요."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={(!selectedMemberId && candidates.length === 0) || !memo.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
            >
              <Check className="w-4 h-4" />
              심방 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
