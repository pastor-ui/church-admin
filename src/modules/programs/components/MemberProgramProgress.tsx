"use client";

import React from "react";
import { GraduationCap, Check } from "lucide-react";
import type { Program } from "../types";
import type { AfternoonAttendanceSession } from "@/modules/attendance/types";
import { formatShortDate, getMemberProgramStamps } from "@/lib/mock-store";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

interface MemberProgramProgressProps {
  memberId: string;
  programs: Program[];
  afternoonSessions: AfternoonAttendanceSession[];
}

export function MemberProgramProgress({
  memberId,
  programs,
  afternoonSessions,
}: MemberProgramProgressProps) {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const integrated = secondaryOn && !separate;
  return (
    <section className="rounded-2xl border border-slate-300 bg-white p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <GraduationCap className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {integrated ? tx("오후 양육 과정 출석 도장") : "양육 과정 출석 도장"}
          </h3>
        </div>
        <span className="text-[12px] text-slate-400">{integrated ? tx("오후 출석 연동") : "과정 출석 연동"}</span>
      </div>

      {programs.map((program) => {
        const stamps = getMemberProgramStamps(
          memberId,
          program,
          afternoonSessions
        );
        const completedCount = stamps.filter((s) => s.completed).length;
        const pct = Math.round((completedCount / program.totalLessons) * 100);

        return (
          <div
            key={program.id}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 truncate">
                {program.title}
              </span>
              <span className="font-bold text-emerald-700 tabular-nums shrink-0">
                {completedCount}/{program.totalLessons}강 ({pct}%)
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* 절반 높이로 슬림화한 컴팩트 회차 도장 칸 */}
            <div className="grid grid-cols-5 gap-1">
              {stamps.map((stamp) => (
                <div
                  key={stamp.lessonNumber}
                  title={`${stamp.lessonNumber}강: ${stamp.title}${
                    stamp.date ? ` (${stamp.date} 이수)` : " (미이수)"
                  }`}
                  className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[12px] tabular-nums transition-colors ${
                    stamp.completed
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-bold"
                      : "bg-white border-slate-200 text-slate-400"
                  }`}
                >
                  <span>{stamp.lessonNumber}강</span>
                  {stamp.completed ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700">
                      <Check className="w-3 h-3 stroke-[3]" />
                      <span className="hidden sm:inline">
                        {stamp.date ? formatShortDate(stamp.date) : ""}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-300">-</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
