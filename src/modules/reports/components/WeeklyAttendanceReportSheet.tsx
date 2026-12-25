"use client";

import { getChurchWeek } from "@/lib/church-week";
import { isCellRosterMember } from "@/modules/groups/roster";
import React, { forwardRef, useImperativeHandle, useMemo } from "react";
import {
  Download,
  Printer,
  Users,
  Sparkles,
  MessageSquareHeart,
  BarChart3,
  HeartHandshake,
} from "lucide-react";
import {
  formatDateWithWeekday,
  formatDotDate,
  formatNewcomerWeekLabel,
  formatShortDate,
  getAfternoonDateSummary,
  getConsecutiveAbsences,
  getNewcomerWeekCount,
  getTodayISO,
  isEligibleForAttendance,
  useChurchStore,
} from "@/lib/mock-store";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import { fixJosa } from "@/modules/settings/church-labels";
import { countVisitors, describeVisitors, visitorsOn } from "@/modules/attendance/visitors";
import { getSafeCellGroupStyle, isNewcomerTeamGroup } from "@/modules/groups";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import { formatMemberRole } from "@/modules/members/roles";

export interface WeeklyAttendanceReportHandle {
  printReport: () => void;
  exportCsv: () => void;
}

interface WeeklyAttendanceReportSheetProps {
  sundayDate: string;
  onChangeSundayDate: (next: string) => void;
  availableSundays: string[];
  hideTopBar?: boolean;
  /** 메인 홈 결석 카드에서 이동해 왔을 때 `연속 결석 주의` 구역 잠깐 강조 */
  highlightAbsence?: boolean;
  /** 목장 줄을 눌렀을 때 (그룹 상세 현황 팝업) */
  onSelectGroup?: (groupId: string, isNewcomerTeam: boolean) => void;
}

/** 심방 기간 — 주일에 지난 한 주를 돌아보므로 재정 주간 기준과 관계없이 늘 월요일(S-6) ~ 주일(S) */
function getMonToSunRange(anchorISO: string) {
  const wk = getChurchWeek(anchorISO, "mon-sun");
  return { startISO: wk.startISO, endISO: wk.endISO };
}

export const WeeklyAttendanceReportSheet = forwardRef<
  WeeklyAttendanceReportHandle,
  WeeklyAttendanceReportSheetProps
>(function WeeklyAttendanceReportSheet(
  {
    sundayDate,
    onChangeSundayDate,
    availableSundays,
    hideTopBar = false,
    highlightAbsence = false,
    onSelectGroup,
  },
  ref
) {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const {
    members,
    cellGroups,
    programs,
    visitations,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    settings,
  } = useChurchStore();

  const weekRange = useMemo(() => getMonToSunRange(sundayDate), [sundayDate]);

  const data = useMemo(() => {
    const eligibleIds = new Set(
      members
        .filter((m) => isEligibleForAttendance(m.status))
        .map((m) => m.id)
    );
    const activeMembers = members.filter(
      (m) =>
        m.status === "출석" ||
        (m.status === "새가족" && m.newcomerStage !== "보류·중단")
    );

    const sortedMorning = [...sundayMorningAttendance].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const currentIdx = sortedMorning.findIndex((r) => r.date === sundayDate);
    const currentRec = currentIdx >= 0 ? sortedMorning[currentIdx] : null;
    const prevRec =
      currentIdx >= 0 && currentIdx + 1 < sortedMorning.length
        ? sortedMorning[currentIdx + 1]
        : sortedMorning.find((r) => r.date < sundayDate) ?? null;

    const presentSet = new Set(
      (currentRec?.memberIds ?? []).filter((id) => eligibleIds.has(id))
    );
    // 출석 인원 = 성도 + 방문자, 출석률은 성도만으로 계산
    const prevCount = prevRec
      ? prevRec.memberIds.filter((id) => eligibleIds.has(id)).length +
        countVisitors(attendanceVisitors, prevRec.date, "morning")
      : 0;
    const visitors = visitorsOn(attendanceVisitors, sundayDate, "morning");
    const visitorCount = countVisitors(attendanceVisitors, sundayDate, "morning");

    const morningCount = presentSet.size + visitorCount;
    const morningDiff = morningCount - prevCount;
    const morningRate =
      activeMembers.length > 0
        ? Math.round((presentSet.size / activeMembers.length) * 100)
        : 0;

    const afternoonSummary = getAfternoonDateSummary(
      sundayDate,
      afternoonSessions,
      programs,
      eligibleIds,
      tx,
      countVisitors(attendanceVisitors, sundayDate, "afternoon")
    );

    const activeNewcomers = members.filter(
      (m) => m.status === "새가족" && m.newcomerStage !== "보류·중단"
    );
    const presentNewcomers = activeNewcomers.filter((m) =>
      presentSet.has(m.id)
    );

    const groupRows = cellGroups.map((cg) => {
      const isNewcomerTeam = isNewcomerTeamGroup(cg);
      const roster = isNewcomerTeam
        ? [
            ...members.filter((m) => isCellRosterMember(m, cg.id, settings)),
            ...activeNewcomers,
          ]
        : members.filter((m) => isCellRosterMember(m, cg.id, settings));

      const presentList = roster
        .filter((m) => presentSet.has(m.id))
        .sort((a, b) => a.name.localeCompare(b.name, "ko"));
      const absentList = roster
        .filter((m) => !presentSet.has(m.id))
        .sort((a, b) => a.name.localeCompare(b.name, "ko"));
      const rate =
        roster.length > 0
          ? Math.round((presentList.length / roster.length) * 100)
          : 0;

      return {
        group: cg,
        isNewcomerTeam,
        total: roster.length,
        presentCount: presentList.length,
        absentCount: absentList.length,
        rate,
        presentNames: presentList.map((m) =>
          m.status === "새가족" ? `${m.name}(새)` : m.name
        ),
        absentNames: absentList.map((m) =>
          m.status === "새가족" ? `${m.name}(새)` : m.name
        ),
      };
    });

    const absenceAlerts = getConsecutiveAbsences(
      members,
      sundayMorningAttendance.filter((r) => r.date <= sundayDate),
      2,
      { includeAbsentees: false }
    );

    const weekVisitations = [...visitations]
      .filter((v) => v.date >= weekRange.startISO && v.date <= weekRange.endISO)
      .sort((a, b) => b.date.localeCompare(a.date));

    const pinnedCare = [...visitations]
      .filter((v) => v.pinned)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 4);

    return {
      activeCount: activeMembers.length,
      morningCount,
      morningDiff,
      morningRate,
      visitorCount,
      visitorText: describeVisitors(visitors),
      afternoonVisitorText: describeVisitors(
        visitorsOn(attendanceVisitors, sundayDate, "afternoon")
      ),
      afternoonSummary,
      activeNewcomers,
      presentNewcomers,
      groupRows,
      absenceAlerts,
      weekVisitations,
      pinnedCare,
    };
  }, [
    members,
    cellGroups,
    programs,
    visitations,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    sundayDate,
    weekRange.startISO,
    weekRange.endISO,
    settings,
    tx,
  ]);

  const newcomerTeamName = data.groupRows.find((r) => r.isNewcomerTeam)?.group.name;

  // 오후예배 없음(휴회)은 기록 누락(0명 · 기록 없음)과 구분해 표시
  const afternoonOff = data.afternoonSummary.mode === "off";
  const afternoonValue = afternoonOff
    ? data.afternoonSummary.shortLabel
    : `${data.afternoonSummary.count}명`;
  const afternoonNote = afternoonOff
    ? data.afternoonSummary.label
    : `${
        data.afternoonSummary.visitorCount > 0
          ? `방문 ${data.afternoonSummary.visitorCount}명 포함 · `
          : ""
      }${data.afternoonSummary.shortLabel}`;
  /** 방문자 줄: 오전 명단 + (있으면) 오후 명단 */
  const showVisitors =
    data.visitorCount > 0 || (secondaryOn && data.afternoonSummary.visitorCount > 0);
  const visitorLine = [
    `오전 ${data.visitorCount}명${data.visitorText ? ` (${data.visitorText})` : ""}`,
    ...(secondaryOn && data.afternoonSummary.visitorCount > 0
      ? [
          `${tx("오후")} ${data.afternoonSummary.visitorCount}명 (${data.afternoonVisitorText})`,
        ]
      : []),
  ].join(" · ");

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [
      [
        `${settings.officialName} 주간 출석·목회 보고서 (${formatDateWithWeekday(
          sundayDate
        )})`,
      ]
        .map(esc)
        .join(","),
      [
        "주일오전출석",
        `${data.morningCount}명 (${data.morningRate}%)`,
        ...(secondaryOn
          ? [
              separate ? tx("오후예배") : tx("오후예배·양육"),
              `${afternoonValue} (${afternoonNote})`,
            ]
          : []),
        "새가족출석",
        `${data.presentNewcomers.length}/${data.activeNewcomers.length}명`,
        "금주심방",
        `${data.weekVisitations.length}건`,
      ]
        .map(esc)
        .join(","),
      "",
      [tx("목장"), tx("리더"), "재적", "출석", "결석", "출석률(%)", "출석자", "결석자"]
        .map(esc)
        .join(","),
    ];

    for (const r of data.groupRows) {
      lines.push(
        [
          r.group.name,
          r.group.leaderName || "-",
          r.total,
          r.presentCount,
          r.absentCount,
          `${r.rate}%`,
          r.presentNames.join("·") || "-",
          r.absentNames.join("·") || "-",
        ]
          .map(esc)
          .join(",")
      );
    }
    if (showVisitors) {
      lines.push(
        ["방문자", "-", "-", data.visitorCount, "-", "-", visitorLine, "-"].map(esc).join(",")
      );
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_주간출석보고서_${sundayDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useImperativeHandle(ref, () => ({
    printReport: () => window.print(),
    exportCsv: () => handleExportCsv(),
  }));

  return (
    <div className="space-y-5">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>

      {/* 주일 선택 & 출력 바 (단독 사용 시에만 표시; AttendanceAnalyticsTab 내부에서는 상단 1칸 카드에 통합) */}
      {!hideTopBar && (
        <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <DateBadgePicker
              value={sundayDate}
              onChange={onChangeSundayDate}
              ariaLabel="주간 출석 보고서 기준 주일"
              badgeText={
                availableSundays[0] === sundayDate ? "최근 주일" : undefined
              }
              tone="teal"
              size="sm"
            />
            <div className="flex items-center gap-1">
              {availableSundays.slice(0, 4).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeSundayDate(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                    sundayDate === d
                      ? "bg-teal-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {formatShortDate(d)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap md:flex-nowrap items-center gap-2 min-w-0 max-w-full md:shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              <Printer className="w-3.5 h-3.5" />
              인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              엑셀(CSV) 내보내기
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* [모니터뷰 전용 — print:hidden] 월간·분기·반기·연간과 통일된 웹 카드/표 폼 */}
      {/* ===================================================================== */}
      <div className="print:hidden space-y-5">
        {/* 1. KPI 4카드 */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${
            secondaryOn ? "lg:grid-cols-4" : "lg:grid-cols-3"
          }`}
        >
          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                주일 오전 출석
              </span>
              <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {data.morningCount}명{" "}
              <span className="text-sm font-bold text-teal-700">
                ({data.morningRate}%)
              </span>
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              {data.visitorCount > 0 && `방문 ${data.visitorCount}명 포함 · `}활동 재적{" "}
              {data.activeCount}명 · 전주 대비{" "}
              <strong
                className={
                  data.morningDiff > 0
                    ? "text-emerald-700"
                    : data.morningDiff < 0
                    ? "text-rose-700"
                    : "text-slate-700"
                }
              >
                {data.morningDiff > 0
                  ? `+${data.morningDiff}명`
                  : data.morningDiff === 0
                  ? "동일"
                  : `${data.morningDiff}명`}
              </strong>
            </p>
          </div>

          {secondaryOn && (
            <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">
                  {separate ? tx("오후예배") : tx("오후예배 · 양육")}
                </span>
                <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <BarChart3 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {afternoonValue}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {afternoonNote}
              </p>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                새가족 출석
              </span>
              <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-emerald-800 tabular-nums">
              {data.presentNewcomers.length}명
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              진행중 새가족 총 {data.activeNewcomers.length}명
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                금주 심방 기록
              </span>
              <span className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <HeartHandshake className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {data.weekVisitations.length}건
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              {formatShortDate(weekRange.startISO)} ~{" "}
              {formatShortDate(weekRange.endISO)} 기준
            </p>
          </div>
        </div>

        {/* 2. 목장별 출석 현황 카드 */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-300 bg-slate-50/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700" />
                {tx("목장별 주일 오전 출석 현황 (")}{formatDotDate(sundayDate)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {newcomerTeamName ? `${newcomerTeamName}${fixJosa(newcomerTeamName, "과")} ` : ""}
                {tx("각 목장별 출석 인원, 출석률, 출석·결석 명단을 한눈에 확인합니다.")}
                {onSelectGroup && " 줄을 누르면 날짜별 출석이 열립니다."}
              </p>
            </div>
          </div>

          {/* 모바일(md 미만): 목장별 2줄 카드 (1줄 목장·리더·출석/재적·출석률 / 2줄 명단) */}
          <ul className="md:hidden divide-y divide-slate-200 tabular-nums">
            {data.groupRows.map((r) => {
              const style = getSafeCellGroupStyle(r.group.color);
              return (
                <li
                  key={r.group.id}
                  onClick={() => onSelectGroup?.(r.group.id, r.isNewcomerTeam)}
                  className={`px-4 py-3 space-y-1.5 ${onSelectGroup ? "cursor-pointer" : ""}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${style.dot} shrink-0`}
                    />
                    <button
                      type="button"
                      data-ro-ignore
                      disabled={!onSelectGroup}
                      className="font-bold text-sm text-slate-900 whitespace-nowrap underline decoration-slate-300 underline-offset-4"
                    >
                      {r.group.name}
                    </button>
                    <span className="text-xs text-slate-500 truncate min-w-0">
                      · {r.group.leaderName || "-"}
                    </span>
                    <span className="ml-auto flex items-center gap-1.5 shrink-0">
                      <span className="text-sm whitespace-nowrap">
                        <span className="font-extrabold text-teal-800">
                          {r.presentCount}
                        </span>
                        <span className="text-slate-400"> / {r.total}명</span>
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                          r.rate >= 80
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : r.rate >= 60
                            ? "bg-sky-50 text-sky-800 border border-sky-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {r.rate}%
                      </span>
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800 break-keep">
                    <strong className="text-teal-800">출석:</strong>{" "}
                    {r.presentNames.length > 0
                      ? r.presentNames.join(", ")
                      : "-"}
                    {r.absentNames.length > 0 && (
                      <span className="text-slate-500">
                        {" "}| <strong>결석:</strong> {r.absentNames.join(", ")}
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
                  <th className="py-2.5 px-4 font-bold">{tx("목장")}</th>
                  <th className="py-2.5 px-3 text-center font-bold">{tx("리더")}</th>
                  <th className="py-2.5 px-3 text-center font-bold">출석 / 재적</th>
                  <th className="py-2.5 px-3 text-center font-bold">출석률</th>
                  <th className="py-2.5 px-4 font-bold">출석자 · 결석자 명단</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {data.groupRows.map((r) => {
                  const style = getSafeCellGroupStyle(r.group.color);
                  return (
                    <tr
                      key={r.group.id}
                      onClick={() => onSelectGroup?.(r.group.id, r.isNewcomerTeam)}
                      className={`hover:bg-slate-50/80 ${onSelectGroup ? "cursor-pointer" : ""}`}
                    >
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${style.dot} shrink-0`}
                          />
                          <button
                            type="button"
                            data-ro-ignore
                            disabled={!onSelectGroup}
                            className="font-bold underline decoration-slate-300 underline-offset-4"
                          >
                            {r.group.name}
                          </button>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-slate-700 whitespace-nowrap">
                        {r.group.leaderName || "-"}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="font-extrabold text-teal-800">
                          {r.presentCount}
                        </span>
                        <span className="text-slate-400"> / {r.total}명</span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                            r.rate >= 80
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : r.rate >= 60
                              ? "bg-sky-50 text-sky-800 border border-sky-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {r.rate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs leading-relaxed">
                        <span className="text-slate-800">
                          <strong className="text-teal-800">출석:</strong>{" "}
                          {r.presentNames.length > 0
                            ? r.presentNames.join(", ")
                            : "-"}
                        </span>
                        {r.absentNames.length > 0 && (
                          <span className="ml-2.5 text-slate-500">
                            | <strong>결석:</strong> {r.absentNames.join(", ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {showVisitors && (
            <p className="px-4 py-3 border-t border-slate-300 bg-indigo-50/50 text-xs leading-relaxed text-slate-800 break-keep tabular-nums">
              <strong className="text-indigo-800">방문자:</strong> {visitorLine}
              <span className="text-slate-500"> · 출석 인원에는 포함, 출석률에는 미포함</span>
            </p>
          )}
        </section>

        {/* 3. 하단 2열 돌봄 요약 카드 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section
            id="weekly-absence-alerts"
            className={`scroll-mt-24 bg-white rounded-2xl border shadow-sm p-5 space-y-4 transition-shadow duration-500 ${
              highlightAbsence
                ? "border-rose-300 ring-4 ring-rose-200/70"
                : "border-slate-300"
            }`}
          >
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5 pb-2 border-b border-slate-200">
              <Sparkles className="w-4 h-4 text-amber-600" />
              연속 결석 주의 &amp; 새가족 현황
            </h3>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-amber-800">
                • 2주 이상 연속 결석 ({data.absenceAlerts.length}명)
              </p>
              {data.absenceAlerts.length === 0 ? (
                <p className="text-xs text-slate-400 pl-2">
                  2주 이상 연속 결석 성도 없음
                </p>
              ) : (
                <ul className="space-y-1 text-sm text-slate-700 pl-2">
                  {data.absenceAlerts.map((a) => (
                    <li key={a.member.id} className="tabular-nums">
                      <strong>{a.member.name}</strong> ({formatMemberRole(a.member)}) ·{" "}
                      <span className="text-amber-800 font-bold">
                        {a.consecutiveWeeks}주 연속 결석
                      </span>
                      {a.lastAttendedDate
                        ? ` (최근 ${formatShortDate(a.lastAttendedDate)})`
                        : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5 pt-3 border-t border-slate-200">
              <p className="text-xs font-bold text-emerald-800">
                • 진행중 새가족 ({data.activeNewcomers.length}명)
              </p>
              {data.activeNewcomers.length === 0 ? (
                <p className="text-xs text-slate-400 pl-2">
                  진행중인 새가족 없음
                </p>
              ) : (
                <ul className="space-y-1 text-sm text-slate-700 pl-2">
                  {data.activeNewcomers.map((m) => {
                    const wks = getNewcomerWeekCount(
                      m.id,
                      sundayMorningAttendance
                    );
                    const isHere = data.presentNewcomers.some(
                      (p) => p.id === m.id
                    );
                    return (
                      <li key={m.id} className="tabular-nums">
                        <strong>{m.name}</strong> ·{" "}
                        {formatNewcomerWeekLabel(wks)}{" "}
                        <span
                          className={
                            isHere
                              ? "text-emerald-700 font-bold"
                              : "text-slate-400"
                          }
                        >
                          ({isHere ? "금주 출석" : "금주 결석"})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5 pb-2 border-b border-slate-200">
              <MessageSquareHeart className="w-4 h-4 text-teal-700" />
              금주 심방 · 기억 핀 고정 돌봄 요약
            </h3>

            {data.weekVisitations.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-slate-700">
                {data.weekVisitations.slice(0, 6).map((v) => {
                  const m = members.find((item) => item.id === v.memberId);
                  return (
                    <li key={v.id} className="leading-snug">
                      <span className="tabular-nums text-slate-500 text-xs mr-1">
                        [{formatShortDate(v.date)}]
                      </span>
                      <strong className="text-slate-900">
                        {m?.name ?? "성도"}
                      </strong>
                      <span className="text-xs text-slate-500 mx-1">
                        ({v.type})
                      </span>
                      {v.memo}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                금주({formatShortDate(weekRange.startISO)}~
                {formatShortDate(weekRange.endISO)}) 등록된 심방 기록 없음
              </p>
            )}

            {data.pinnedCare.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <p className="text-xs font-bold text-amber-800">
                  • 📌 기억 핀 고정 돌봄 메모
                </p>
                <ul className="space-y-1 text-sm text-slate-700 pl-2">
                  {data.pinnedCare.map((v) => {
                    const m = members.find((item) => item.id === v.memberId);
                    return (
                      <li key={v.id} className="leading-snug">
                        <strong>{m?.name ?? "성도"}:</strong> {v.memo}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* [인쇄 전용 — hidden print:block] A4 세로 1페이지 결재란 포함 서식      */}
      {/* ===================================================================== */}
      <article className="hidden print:block bg-white text-slate-900 space-y-3">
        {/* 1. 상단 헤더 + 결재란 (기록 | 담임목사) */}
        <div className="border-b-2 border-slate-900 pb-2 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {settings.officialName} 목회행정
            </p>
            <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
              {settings.shortName} 주간 출석 · 목회 보고서
            </h1>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums font-semibold">
              기준 주일: {formatDateWithWeekday(sundayDate)} · 작성일:{" "}
              {formatDotDate(getTodayISO())}
            </p>
          </div>

          <table className="border-collapse border border-slate-600 text-[11px] text-center shrink-0">
            <tbody>
              <tr className="bg-slate-100">
                <td className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[70px]">
                  기록
                </td>
                <td className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[70px]">
                  담임목사
                </td>
              </tr>
              <tr>
                <td className="border border-slate-600 h-9 min-w-[70px]" />
                <td className="border border-slate-600 h-9 min-w-[70px]" />
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. 1줄 요약 카드 4칸 */}
        <div
          className={`grid gap-2 break-inside-avoid ${
            secondaryOn ? "grid-cols-4" : "grid-cols-3"
          }`}
        >
          <div className="rounded border border-teal-300 bg-teal-50/60 p-2">
            <p className="text-[10px] font-bold text-teal-800">주일 오전 출석</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              {data.morningCount}명 ({data.morningRate}%)
            </p>
            <p className="text-[10px] text-slate-600 tabular-nums">
              {data.visitorCount > 0 && `방문 ${data.visitorCount}명 포함 · `}재적{" "}
              {data.activeCount}명 · 전주 대비{" "}
              {data.morningDiff > 0
                ? `+${data.morningDiff}`
                : data.morningDiff === 0
                ? "동일"
                : data.morningDiff}
            </p>
          </div>

          {secondaryOn && (
            <div className="rounded border border-sky-300 bg-sky-50/60 p-2">
              <p className="text-[10px] font-bold text-sky-900">{separate ? tx("오후예배") : tx("오후예배 · 양육")}</p>
              <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
                {afternoonValue}
              </p>
              <p className="text-[10px] text-slate-600 truncate">
                {afternoonNote}
              </p>
            </div>
          )}

          <div className="rounded border border-emerald-300 bg-emerald-50/60 p-2">
            <p className="text-[10px] font-bold text-emerald-800">새가족 출석</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              {data.presentNewcomers.length}명
            </p>
            <p className="text-[10px] text-slate-600 tabular-nums">
              진행중 새가족 총 {data.activeNewcomers.length}명
            </p>
          </div>

          <div className="rounded border border-slate-400 bg-slate-50 p-2">
            <p className="text-[10px] font-bold text-slate-600">금주 심방</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              {data.weekVisitations.length}건
            </p>
            <p className="text-[10px] text-slate-500 tabular-nums">
              {formatShortDate(weekRange.startISO)}~
              {formatShortDate(weekRange.endISO)}
            </p>
          </div>
        </div>

        {/* 3. 목장별 출석 현황 표 */}
        <div className="space-y-1 break-inside-avoid">
          <h2 className="text-xs font-extrabold text-slate-900">
            {tx("1. 목장별 주일 오전 출석 현황")}
          </h2>
          <table className="w-full border-collapse border border-slate-500 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 py-1 px-2 text-left w-24 whitespace-nowrap">
                  {tx("목장")}
                </th>
                <th className="border border-slate-400 py-1 px-2 text-center w-16 whitespace-nowrap">
                  {tx("리더")}
                </th>
                <th className="border border-slate-400 py-1 px-1 text-center w-10 whitespace-nowrap">
                  재적
                </th>
                <th className="border border-slate-400 py-1 px-1 text-center w-10 whitespace-nowrap">
                  출석
                </th>
                <th className="border border-slate-400 py-1 px-1 text-center w-10 whitespace-nowrap">
                  결석
                </th>
                <th className="border border-slate-400 py-1 px-1 text-center w-12 whitespace-nowrap">
                  출석률
                </th>
                <th className="border border-slate-400 py-1 px-2 text-left">
                  출석자 · 결석자 명단 요약
                </th>
              </tr>
            </thead>
            <tbody>
              {data.groupRows.map((r) => (
                <tr key={r.group.id}>
                  <td className="border border-slate-300 py-1 px-2 font-bold whitespace-nowrap">
                    {r.group.name}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-center whitespace-nowrap">
                    {r.group.leaderName || "-"}
                  </td>
                  <td className="border border-slate-300 py-1 px-1 text-center tabular-nums">
                    {r.total}
                  </td>
                  <td className="border border-slate-300 py-1 px-1 text-center tabular-nums font-extrabold text-teal-900">
                    {r.presentCount}
                  </td>
                  <td className="border border-slate-300 py-1 px-1 text-center tabular-nums text-slate-600">
                    {r.absentCount}
                  </td>
                  <td className="border border-slate-300 py-1 px-1 text-center tabular-nums font-bold">
                    {r.rate}%
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-[10px] leading-snug">
                    <span>
                      <strong>출석:</strong>{" "}
                      {r.presentNames.length > 0
                        ? r.presentNames.join(", ")
                        : "-"}
                    </span>
                    {r.absentNames.length > 0 && (
                      <span className="ml-2 text-slate-600">
                        | <strong>결석:</strong> {r.absentNames.join(", ")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {showVisitors && (
                <tr>
                  <td className="border border-slate-300 py-1 px-2 font-bold whitespace-nowrap">
                    방문자
                  </td>
                  <td colSpan={6} className="border border-slate-300 py-1 px-2 text-[10px] leading-snug tabular-nums">
                    {visitorLine} · 출석 인원에는 포함, 출석률에는 미포함
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 4. 하단 2단 요약 */}
        <div className="grid grid-cols-2 gap-3 break-inside-avoid">
          <div className="rounded border border-slate-400 p-2.5 space-y-1.5">
            <h3 className="text-xs font-extrabold text-slate-900 pb-1 border-b border-slate-300">
              2. 연속 결석 주의 &amp; 새가족 현황
            </h3>
            <p className="text-[10.5px] font-bold text-amber-900">
              • 2주 이상 연속 결석 ({data.absenceAlerts.length}명)
            </p>
            {data.absenceAlerts.length === 0 ? (
              <p className="text-[10px] text-slate-500 pl-2">해당 성도 없음</p>
            ) : (
              <ul className="space-y-0.5 text-[10px] pl-2">
                {data.absenceAlerts.slice(0, 6).map((a) => (
                  <li key={a.member.id} className="tabular-nums">
                    <strong>{a.member.name}</strong> ({formatMemberRole(a.member)}) ·{" "}
                    {a.consecutiveWeeks}주 연속 결석
                  </li>
                ))}
              </ul>
            )}

            <p className="text-[10.5px] font-bold text-emerald-900 pt-1 border-t border-slate-200">
              • 진행중 새가족 ({data.activeNewcomers.length}명)
            </p>
            {data.activeNewcomers.length === 0 ? (
              <p className="text-[10px] text-slate-500 pl-2">해당 성도 없음</p>
            ) : (
              <ul className="space-y-0.5 text-[10px] pl-2">
                {data.activeNewcomers.map((m) => {
                  const wks = getNewcomerWeekCount(
                    m.id,
                    sundayMorningAttendance
                  );
                  const isHere = data.presentNewcomers.some(
                    (p) => p.id === m.id
                  );
                  return (
                    <li key={m.id} className="tabular-nums">
                      <strong>{m.name}</strong> · {formatNewcomerWeekLabel(wks)}{" "}
                      ({isHere ? "출석" : "결석"})
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded border border-slate-400 p-2.5 space-y-1.5">
            <h3 className="text-xs font-extrabold text-slate-900 pb-1 border-b border-slate-300">
              3. 금주 심방 · 고정 기도제목 요약
            </h3>
            {data.weekVisitations.length > 0 ? (
              <ul className="space-y-0.5 text-[10px]">
                {data.weekVisitations.slice(0, 5).map((v) => {
                  const m = members.find((item) => item.id === v.memberId);
                  return (
                    <li key={v.id} className="leading-snug">
                      [{formatShortDate(v.date)}]{" "}
                      <strong>{m?.name ?? "성도"}</strong>({v.type}): {v.memo}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[10px] text-slate-500">금주 심방 기록 없음</p>
            )}

            {data.pinnedCare.length > 0 && (
              <div className="pt-1 border-t border-slate-200 space-y-0.5">
                <p className="text-[10.5px] font-bold text-amber-900">
                  • 📌 기억 핀 고정 돌봄 메모
                </p>
                <ul className="space-y-0.5 text-[10px] pl-2">
                  {data.pinnedCare.map((v) => {
                    const m = members.find((item) => item.id === v.memberId);
                    return (
                      <li key={v.id}>
                        <strong>{m?.name ?? "성도"}:</strong> {v.memo}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </article>
    </div>
  );
});
