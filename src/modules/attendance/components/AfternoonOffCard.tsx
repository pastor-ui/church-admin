"use client";

import React, { useState } from "react";
import { CalendarOff, RotateCcw } from "lucide-react";
import { formatDotDate } from "@/lib/mock-store";
import { UI_TABLE_CTRL_INPUT, UI_TOOLBAR_BTN, UI_TOOLBAR_ICON } from "@/lib/ui-tokens";
import { AFTERNOON_OFF_REASONS } from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";

/** 오후예배 없음(휴회)으로 기록된 주일의 안내 카드 — 사유 메모 · 되돌리기 */
export function AfternoonOffCard({
  date,
  reason,
  editable,
  onChangeReason,
  onRevert,
}: {
  date: string;
  reason: string;
  editable: boolean;
  onChangeReason: (reason: string) => void;
  onRevert: () => void;
}) {
  const tx = useLabelText();
  // 입력 중인 글자는 화면에만 두고, 칸을 벗어나거나 Enter를 누를 때 한 번만 저장
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next !== reason) onChangeReason(next);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm px-5 py-9 sm:py-12">
      <div className="mx-auto max-w-xl flex flex-col items-center text-center gap-5">
        <span className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <CalendarOff className="w-6 h-6" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 break-keep">
            <span className="tabular-nums">{formatDotDate(date)}</span>{tx(" 주일은 오후예배 없음으로 기록되었습니다")}
          </h2>
          <p className="text-[13px] text-slate-500 break-keep">
            출석 평균에서 제외되고, 양육 과정은 다음 주일에 이어집니다
          </p>
        </div>

        {editable ? (
          <div className="w-full space-y-3">
            <label className="block text-left space-y-1.5">
              <span className="text-[13px] font-semibold text-slate-600">사유 (선택)</span>
              <input
                type="text"
                value={draft ?? reason}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                }}
                placeholder="한 줄 메모"
                className={`${UI_TABLE_CTRL_INPUT} w-full px-3.5`}
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AFTERNOON_OFF_REASONS.map((r) => {
                const active = reason === r;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setDraft(null);
                      onChangeReason(active ? "" : r);
                    }}
                    className={`h-[36px] px-3 rounded-full border text-[13px] font-semibold transition-colors ${
                      active
                        ? "bg-slate-800 border-slate-800 text-white"
                        : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          reason && <p className="text-sm font-semibold text-slate-700">사유: {reason}</p>
        )}

        {editable && (
          <button
            type="button"
            onClick={onRevert}
            className={`${UI_TOOLBAR_BTN} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
          >
            <RotateCcw className={UI_TOOLBAR_ICON} />
            {tx("오후예배 출석 체크로 되돌리기")}
          </button>
        )}
      </div>
    </section>
  );
}
