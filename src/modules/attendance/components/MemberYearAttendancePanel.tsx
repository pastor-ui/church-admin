"use client";

import React, { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { PrintPortal, usePrintRequest } from "@/components/PrintPortal";
import { formatDotDate, formatShortDate, getTodayISO, useChurchStore } from "@/lib/mock-store";
import { getMemberAffiliation } from "@/modules/groups/affiliation";
import type { Member } from "@/modules/members/types";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import {
  buildAttendanceDays,
  recordedAttendanceYears,
  tallyMember,
  type AttendanceDay,
} from "../attendance-days";
import { MemberYearLegend, MemberYearTable } from "./MemberYearTable";
import { formatMemberRole } from "@/modules/members/roles";

interface MemberYearAttendancePanelProps {
  member: Member;
  /** 처음 보여 줄 연도 (기록이 없는 연도면 가장 최근 연도) */
  initialYear?: number;
  printLabel?: string;
  /** 인쇄 버튼 옆에 더할 버튼 */
  actions?: React.ReactNode;
}

/** 가장 최근 기록 기준 한 줄 상태: `최근 주일(12.13) 출석` · `최근 3주 결석` */
function recentLabel(days: AttendanceDay[], memberId: string): string {
  if (days.length === 0) return "출석 기록 없음";
  let streak = 0;
  for (let i = days.length - 1; i >= 0 && !days[i].morning.has(memberId); i -= 1) streak += 1;
  return streak === 0
    ? `최근 주일(${formatShortDate(days[days.length - 1].date)}) 출석`
    : `최근 ${streak}주 결석`;
}

/** 개인별 연간 출석표 — 목회노트 `올해 출석` 탭과 출석 통계의 성도 팝업이 함께 사용 */
export function MemberYearAttendancePanel({
  member,
  initialYear,
  printLabel = "인쇄",
  actions,
}: MemberYearAttendancePanelProps) {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const { cellGroups, sundayMorningAttendance, afternoonSessions, settings } = useChurchStore();
  const { requestId, requestPrint, clearPrint } = usePrintRequest();

  const currentYear = Number(getTodayISO().slice(0, 4));
  const years = useMemo(
    () => recordedAttendanceYears(sundayMorningAttendance, currentYear),
    [sundayMorningAttendance, currentYear]
  );
  const [pickedYear, setPickedYear] = useState(initialYear ?? currentYear);
  const year = years.includes(pickedYear) ? pickedYear : years[0];

  const days = useMemo(
    () => buildAttendanceDays(sundayMorningAttendance, afternoonSessions, { year, secondaryOn }),
    [sundayMorningAttendance, afternoonSessions, year, secondaryOn]
  );
  const tally = useMemo(() => tallyMember(days, member.id), [days, member.id]);
  const affiliation = getMemberAffiliation(member, cellGroups, settings);
  const recent = recentLabel(days, member.id);
  const registeredThisYear = (member.registeredDate ?? "").startsWith(`${year}-`);
  const registeredNote = registeredThisYear
    ? `등록일(${formatShortDate(member.registeredDate)}) 이전 주일도 같은 기준으로 집계했습니다.`
    : null;

  const stats = [
    {
      label: "주일 오전 출석",
      tone: "border-sky-300 text-sky-800",
      count: tally.morning,
      total: tally.morningTotal,
      rate: tally.morningRate,
    },
    ...(secondaryOn
      ? [
          {
            label: separate ? tx("오후예배 출석") : tx("오후예배 · 과정 출석"),
            tone: "border-orange-300 text-orange-800",
            count: tally.afternoon,
            total: tally.afternoonTotal,
            rate: tally.afternoonRate,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-300 px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">개인별 연간 출석표</h3>
          <p className="text-xs text-slate-500">{recent}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={year}
            onChange={(e) => setPickedYear(Number(e.target.value))}
            aria-label="출석표 연도"
            className="h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-800 tabular-nums"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={requestPrint}
            className="h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            {printLabel}
          </button>
          {actions}
        </div>
      </div>

      <div className={`grid gap-3 ${secondaryOn ? "grid-cols-2" : "grid-cols-1"}`}>
        {stats.map((s) => (
          <div
            key={s.label}
            className={`rounded-2xl bg-white border px-4 py-2 flex flex-wrap items-baseline justify-between gap-x-3 ${s.tone}`}
          >
            <p className="text-xs font-semibold">{s.label}</p>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              {s.count}회{" "}
              <span className="text-xs font-semibold text-slate-500">
                / {s.total}주 ({s.rate}%)
              </span>
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl bg-white border border-slate-300 p-2.5 sm:p-4 space-y-2.5">
        <MemberYearLegend secondaryOn={secondaryOn} />
        <MemberYearTable memberId={member.id} days={days} secondaryOn={secondaryOn} />
        {registeredNote && <p className="text-xs text-slate-500">{registeredNote}</p>}
      </section>

      {requestId > 0 && (
        <PrintPortal
          key={requestId}
          title={`${member.name}_${year}년_개인출석표`}
          onDone={clearPrint}
        >
          <article className="bg-white text-slate-900">
            <header className="flex items-end justify-between border-b-2 border-slate-900 pb-[2mm] mb-[2.5mm]">
              <div>
                <p className="text-[9pt] font-semibold text-slate-500">{settings.officialName}</p>
                <h1 className="text-[15pt] leading-tight font-extrabold">
                  {year}년 개인별 연간 출석표
                </h1>
                <p className="mt-[1mm] text-[11pt] font-bold">
                  {member.name}
                  <span className="ml-[2mm] text-[10pt] font-semibold text-slate-600">
                    {[formatMemberRole(member), affiliation.name].filter(Boolean).join(" · ")}
                  </span>
                </p>
              </div>
              <p className="text-[8.5pt] text-slate-500 text-right tabular-nums">
                출력일: {formatDotDate(getTodayISO())}
              </p>
            </header>
            <div className="mb-[2mm]">
              <MemberYearLegend secondaryOn={secondaryOn} />
            </div>
            <MemberYearTable memberId={member.id} days={days} secondaryOn={secondaryOn} print />
            {registeredNote && (
              <p className="mt-[1.5mm] text-[8.5pt] text-slate-500">{registeredNote}</p>
            )}
          </article>
        </PrintPortal>
      )}
    </div>
  );
}
