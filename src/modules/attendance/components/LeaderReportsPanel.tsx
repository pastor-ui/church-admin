"use client";

import React, { useMemo } from "react";
import { HandHeart, MessageSquareText, Radio } from "lucide-react";
import { formatDotDate, useChurchStore } from "@/lib/mock-store";
import { getSafeCellGroupStyle } from "@/modules/groups";
import type { LeaderReport } from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";

/**
 * 담임목사(및 공개 설정된 열람 전용) 화면: 목장 리더 보고 모아보기
 *  - 리더 간편 화면에서 입력한 결석 사유 · 목장 기도제목이 같은 스토어로 즉시 반영
 *  - 클라우드 모드에서는 Supabase 실시간 구독으로 다른 기기의 보고가 자동 갱신
 *  - date 를 주면 그 주일만, 없으면 최근 보고 주일(최대 maxDates개) 묶음으로 표시
 */
export function LeaderReportsPanel({
  date,
  maxDates = 2,
  className = "",
}: {
  date?: string;
  maxDates?: number;
  className?: string;
}) {
  const tx = useLabelText();
  const { leaderReports, cellGroups, members, access, dataMode } =
    useChurchStore();

  const groupsByDate = useMemo(() => {
    const filtered = date
      ? leaderReports.filter((r) => r.date === date)
      : leaderReports;
    const byDate = new Map<string, LeaderReport[]>();
    filtered.forEach((r) => {
      const list = byDate.get(r.date) ?? [];
      list.push(r);
      byDate.set(r.date, list);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, date ? 1 : maxDates);
  }, [leaderReports, date, maxDates]);

  // 담임목사 또는 공개 허용된 열람 전용만 표시
  if (!access.canViewPastoral) {
    return null;
  }

  const groupName = (id: string) =>
    cellGroups.find((g) => g.id === id)?.name ?? tx("목장");
  const memberName = (id?: string) =>
    (id && members.find((m) => m.id === id)?.name) || "성도";
  const groupColor = (id: string) => cellGroups.find((g) => g.id === id)?.color;

  return (
    <section
      className={`bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <MessageSquareText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {tx("목장 리더 보고")}
              {date && (
                <span className="ml-1.5 text-xs font-semibold text-slate-500 tabular-nums">
                  {formatDotDate(date)}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              {tx("리더가 입력한 결석 사유 · 목장 기도제목 (한 줄 보고)")}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
          <Radio className="w-3 h-3" />
          {dataMode === "cloud" ? "실시간 연동" : "즉시 반영"}
        </span>
      </div>

      {groupsByDate.length === 0 ? (
        <p className="text-xs text-slate-400 py-3 text-center">
          {date ? "이 주일에 " : "아직 "}{tx("접수된 목장 리더 보고가 없습니다.")}
        </p>
      ) : (
        <div className="space-y-3">
          {groupsByDate.map(([reportDate, reports]) => {
            const prayers = reports.filter((r) => r.kind === "prayer");
            const absences = reports.filter((r) => r.kind === "absence");
            return (
              <div key={reportDate} className="space-y-2">
                {!date && (
                  <p className="text-xs font-bold text-slate-600 tabular-nums">
                    {formatDotDate(reportDate)} 주일 · {reports.length}건
                  </p>
                )}
                {prayers.map((r) => {
                  const style = getSafeCellGroupStyle(groupColor(r.groupId));
                  return (
                    <div
                      key={r.id}
                      className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-sm"
                    >
                      <HandHeart className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded-md text-[11px] font-bold border ${style.bg} ${style.text} ${style.border}`}
                      >
                        {groupName(r.groupId)}
                      </span>
                      <span className="text-slate-800 min-w-0 break-words">
                        {r.text}
                      </span>
                    </div>
                  );
                })}
                {absences.length > 0 && (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {absences.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2 text-sm"
                      >
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">
                          {groupName(r.groupId)}
                        </span>
                        <span className="font-bold text-slate-900 shrink-0">
                          {memberName(r.memberId)}
                        </span>
                        <span className="text-slate-600 min-w-0 break-words">
                          결석 · {r.text}
                        </span>
                        <span className="ml-auto text-[11px] text-slate-400 shrink-0">
                          {r.authorName}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
