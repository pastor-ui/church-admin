"use client";

import React, { useEffect, useState } from "react";
import { BookHeart, Check, Save } from "lucide-react";
import { formatDotDate } from "@/lib/mock-store";

interface PastoralNoteCardProps {
  memberId: string;
  initialNote: string;
  updatedAt: string;
  onSave: (memberId: string, note: string) => void;
}

export function PastoralNoteCard({
  memberId,
  initialNote,
  updatedAt,
  onSave,
}: PastoralNoteCardProps) {
  const [draft, setDraft] = useState(initialNote);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(initialNote);
    setSavedNotice(false);
  }, [memberId, initialNote]);

  const isDirty = draft !== initialNote;

  const handleSave = () => {
    onSave(memberId, draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <section className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/70 via-white to-emerald-50/40 p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center">
            <BookHeart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">목회 노트</h3>
            <p className="text-[13px] text-slate-500">
              건강 · 가족/자녀 · 기도제목 상시 브리핑
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {updatedAt && (
            <span className="text-[13px] text-slate-400 hidden sm:inline tabular-nums">
              수정 {formatDotDate(updatedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty && !savedNotice}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              savedNotice
                ? "bg-emerald-600 text-white"
                : isDirty
                ? "bg-teal-700 text-white hover:bg-teal-800 shadow-sm"
                : "bg-slate-100 text-slate-400 cursor-default"
            }`}
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                저장됨
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                저장
              </>
            )}
          </button>
        </div>
      </div>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={4}
        placeholder="성도님의 건강 상태, 가족·자녀 상황, 주요 기도제목 등을 자유롭게 기록하세요..."
        className="w-full rounded-xl border border-teal-200/70 bg-white/90 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 resize-y leading-relaxed"
      />
    </section>
  );
}
