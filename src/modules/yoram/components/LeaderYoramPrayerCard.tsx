"use client";

import React, { useState } from "react";
import { Check, HandHeart, Loader2 } from "lucide-react";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { useYoramNotifications } from "../use-yoram-notifications";
import { formatYoramDateTime } from "../types";

/**
 * 목장(소그룹) 리더 전용: 우리 소그룹 새 기도요청 카드
 *  - 본인 담당 소그룹 성도가 `목사님 + 리더`(pastor_and_leader)로 보낸 미확인 기도요청이
 *    1건 이상일 때만 표시합니다. (`pastor_only` 요청은 DB RLS·훅 양쪽에서 완전 차단)
 */
export function LeaderYoramPrayerCard() {
  const tx = useLabelText();
  const { unreadLeaderPrayers, markPrayerRead } = useYoramNotifications();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (unreadLeaderPrayers.length === 0) return null;

  const handleConfirm = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await markPrayerRead(id, "leader");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label={tx("우리 목장 새 기도요청")}
      className="rounded-2xl border border-indigo-200 bg-indigo-50/70 shadow-sm overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-indigo-200/80 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-indigo-950 break-keep">
          <span className="w-7 h-7 rounded-lg bg-white border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
            <HandHeart className="w-4 h-4" />
          </span>
          🙏 {tx("우리 목장 새 기도요청")} {unreadLeaderPrayers.length}건
        </p>
        <span className="text-[11px] font-semibold text-indigo-700/80 whitespace-nowrap">
          모바일 요람 접수
        </span>
      </div>

      <ul className="divide-y divide-indigo-200/60 bg-white/90">
        {unreadLeaderPrayers.map((item) => {
          const isBusy = busyId === item.id;
          return (
            <li
              key={item.id}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-1 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {item.member_name || "목원"}
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {formatYoramDateTime(item.created_at)}
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-keep">
                  {item.content}
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirm(item.id)}
                className="inline-flex items-center justify-center gap-1 self-end sm:self-center px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shadow-xs transition-colors disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                확인
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
