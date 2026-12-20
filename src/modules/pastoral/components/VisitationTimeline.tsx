"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  Plus,
  Trash2,
  MessageSquareHeart,
  Pin,
} from "lucide-react";
import {
  VISITATION_TYPES,
  type VisitationRecord,
  type VisitationType,
} from "../types";
import { formatDotDate, getTodayISO } from "@/lib/mock-store";

interface VisitationTimelineProps {
  memberId: string;
  records: VisitationRecord[];
  onAdd: (input: {
    memberId: string;
    date: string;
    type: VisitationType;
    memo: string;
    pinned?: boolean;
  }) => void;
  onTogglePin?: (id: string) => void;
  onDelete: (id: string) => void;
}

export function VisitationTimeline({
  memberId,
  records,
  onAdd,
  onTogglePin,
  onDelete,
}: VisitationTimelineProps) {
  const [date, setDate] = useState<string>(getTodayISO);
  const [selectedType, setSelectedType] = useState<VisitationType>("전화");
  const [memo, setMemo] = useState("");
  const [pinOnCreate, setPinOnCreate] = useState(false);

  const sortedRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [records]);

  const pinnedCount = useMemo(
    () => records.filter((r) => r.pinned).length,
    [records]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memo.trim()) return;
    onAdd({
      memberId,
      date,
      type: selectedType,
      memo,
      pinned: pinOnCreate,
    });
    setMemo("");
    setPinOnCreate(false);
  };

  return (
    <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 shrink-0 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <MessageSquareHeart className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">심방 타임라인</h3>
            <p className="text-[13px] text-slate-500">
              중요 메모·기도제목은 📌 핀으로 최상단에 고정할 수 있습니다
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-end items-center gap-1.5 shrink-0">
          {pinnedCount > 0 && (
            <span className="whitespace-nowrap inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full tabular-nums">
              <Pin className="w-3 h-3 fill-amber-600 text-amber-700" />
              고정 {pinnedCount}
            </span>
          )}
          <span className="whitespace-nowrap text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full tabular-nums">
            총 {records.length}건
          </span>
        </div>
      </div>

      {/* Quick Add Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-slate-50 border border-slate-300 p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {VISITATION_TYPES.map((vt) => {
              const active = selectedType === vt.type;
              return (
                <button
                  key={vt.type}
                  type="button"
                  onClick={() => setSelectedType(vt.type)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? vt.activeClass + " shadow-2xs"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {vt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPinOnCreate((v) => !v)}
              title="저장 시 최상단에 핀 고정"
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                pinOnCreate
                  ? "bg-amber-100 border-amber-300 text-amber-900"
                  : "bg-white border-slate-300 text-slate-500 hover:bg-slate-100"
              }`}
            >
              <Pin
                className={`w-3 h-3 ${
                  pinOnCreate ? "fill-amber-600 text-amber-700" : ""
                }`}
              />
              핀
            </button>
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder={`${selectedType} 심방 메모·기도제목을 입력하세요...`}
            className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!memo.trim()}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            추가
          </button>
        </div>
      </form>

      {/* Timeline List (Pinned first) */}
      {sortedRecords.length === 0 ? (
        <p className="text-center py-6 text-xs text-slate-400">
          아직 등록된 심방 기록이 없습니다. 위에서 첫 심방을 남겨보세요.
        </p>
      ) : (
        <div className="relative pl-4 space-y-2.5 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
          {sortedRecords.map((rec) => {
            const typeMeta =
              VISITATION_TYPES.find((v) => v.type === rec.type) ??
              VISITATION_TYPES[4];
            const isPinned = Boolean(rec.pinned);
            return (
              <div key={rec.id} className="relative group">
                <span
                  className={`absolute -left-[13px] top-3 w-2.5 h-2.5 rounded-full bg-white border-2 ${
                    isPinned ? "border-amber-500" : "border-blue-500"
                  }`}
                />
                <div
                  className={`rounded-xl border p-3 transition-colors ${
                    isPinned
                      ? "border-amber-300 bg-amber-50/70 shadow-2xs"
                      : "border-slate-300 bg-slate-50/50 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {isPinned && (
                        <span className="whitespace-nowrap inline-flex items-center gap-0.5 text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950">
                          <Pin className="w-3 h-3 fill-amber-700" />
                          고정됨
                        </span>
                      )}
                      <span
                        className={`whitespace-nowrap text-[12px] font-semibold px-2 py-0.5 rounded-md border ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="text-xs font-medium text-slate-500 tabular-nums">
                        {formatDotDate(rec.date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onTogglePin && (
                        <button
                          type="button"
                          onClick={() => onTogglePin(rec.id)}
                          title={
                            isPinned
                              ? "상단 핀 고정 해제"
                              : "중요 메모로 최상단 핀 고정"
                          }
                          className={`shrink-0 whitespace-nowrap inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[12px] font-semibold transition-all ${
                            isPinned
                              ? "bg-amber-500 text-white"
                              : "bg-white border border-slate-300 text-slate-500 hover:border-amber-400 hover:text-amber-800"
                          }`}
                        >
                          <Pin
                            className={`w-3 h-3 ${
                              isPinned ? "fill-white" : ""
                            }`}
                          />
                          {isPinned ? "고정됨" : "핀 고정"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(rec.id)}
                        title="심방 기록 삭제"
                        className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed break-words">
                    {rec.memo}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
