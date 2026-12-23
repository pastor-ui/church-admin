"use client";

import React, { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Download, Printer, Search } from "lucide-react";
import { formatDotDate, getTodayISO, useChurchStore } from "@/lib/mock-store";
import {
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_DATE_SELECT,
  UI_TOOLBAR_ICON,
  UI_TOOLBAR_INPUT,
  UI_TOOLBAR_SELECT,
} from "@/lib/ui-tokens";
import { buildAttendanceDays, recordedAttendanceYears } from "@/modules/attendance/attendance-days";
import { MemberYearAttendanceModal } from "@/modules/attendance/components/MemberYearAttendanceModal";
import { PASTOR_FAMILY_LABEL, UNASSIGNED_GROUP_LABEL } from "@/modules/members/roles";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import {
  buildSundayCsv,
  buildSundayRows,
  FILTER_ALL,
  FILTER_CLERGY,
  FILTER_NEWCOMER,
  FILTER_UNASSIGNED,
  groupFilter,
  isActiveRosterMember,
  matchesSundayFilter,
  safeSundayFilter,
  splitSundayBlocks,
  sumSundayDays,
  sundayFilterLabel,
  sundayPeriodRange,
  sundayServiceLabel,
  type SundayPeriod,
  type SundayService,
  type SundaySort,
  type SundayView,
} from "../../sunday-attendance";
import { SundayPrintSheet } from "./SundayPrintSheet";
import { SundayStampLegend, SundayStampTable } from "./SundayStampTable";

interface SundayAttendanceTabProps {
  view: SundayView;
  onChangeView: (next: SundayView) => void;
}

const PERIODS: { id: SundayPeriod; label: string }[] = [
  { id: "monthly", label: "월간" },
  { id: "quarterly", label: "분기" },
  { id: "h1", label: "상반기" },
  { id: "h2", label: "하반기" },
  { id: "annual", label: "연간" },
];

/** 주일 출석 현황 — 성도별·날짜별 도장표 (조회·인쇄 전용) */
export function SundayAttendanceTab({ view, onChangeView }: SundayAttendanceTabProps) {
  const tx = useLabelText();
  const { secondaryOn } = useServiceOptions();
  const {
    members,
    cellGroups,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    settings,
  } = useChurchStore();
  const [pickedMemberId, setPickedMemberId] = useState<string | null>(null);
  const pickMember = useCallback((id: string) => setPickedMemberId(id), []);

  const set = (patch: Partial<SundayView>) => onChangeView({ ...view, ...patch });
  const service: SundayService = secondaryOn ? view.service : "morning";
  const filter = safeSundayFilter(view.filter, cellGroups);
  const query = useDeferredValue(view.query);

  const currentYear = Number(getTodayISO().slice(0, 4));
  const years = useMemo(() => {
    const list = recordedAttendanceYears(sundayMorningAttendance, currentYear);
    return Array.from(new Set([...list, currentYear, view.year])).sort((a, b) => b - a);
  }, [sundayMorningAttendance, currentYear, view.year]);

  const { period, month, quarter, year, sort } = view;
  const { startMonth, endMonth, label } = sundayPeriodRange({ period, month, quarter });
  const days = useMemo(
    () =>
      buildAttendanceDays(sundayMorningAttendance, afternoonSessions, {
        year,
        startMonth,
        endMonth,
        secondaryOn,
        visitors: attendanceVisitors,
      }),
    [
      sundayMorningAttendance,
      afternoonSessions,
      attendanceVisitors,
      year,
      startMonth,
      endMonth,
      secondaryOn,
    ]
  );
  const blocks = useMemo(() => splitSundayBlocks(days, period, label), [days, period, label]);
  const rows = useMemo(
    () => buildSundayRows({ members, cellGroups, settings, days, filter, query, sort, service }),
    [members, cellGroups, settings, days, filter, query, sort, service]
  );

  const counts = useMemo(() => {
    const active = members.filter(isActiveRosterMember);
    const of = (f: string) =>
      active.filter((m) => matchesSundayFilter(m, f, cellGroups, settings)).length;
    return {
      all: active.length,
      clergy: of(FILTER_CLERGY),
      newcomer: of(FILTER_NEWCOMER),
      unassigned: of(FILTER_UNASSIGNED),
    };
  }, [members, cellGroups, settings]);

  const wholeChurch = filter === FILTER_ALL && !query.trim();
  const { totals, outside } = useMemo(
    () => sumSundayDays(days, rows, wholeChurch, service),
    [days, rows, wholeChurch, service]
  );

  const sortOptions: { id: SundaySort; label: string }[] = [
    { id: "name", label: "이름순" },
    { id: "group", label: `${tx("목장")}순` },
    { id: "role", label: "직분순" },
    { id: "rate_desc", label: "출석률 높은순" },
    { id: "rate_asc", label: "출석률 낮은순" },
  ];
  const filterName = `${filter.startsWith("role:") ? "직분: " : ""}${sundayFilterLabel(
    filter,
    cellGroups
  )}`;
  const metaParts = [
    sundayServiceLabel(service, tx),
    filterName + (query.trim() ? ` '${query.trim()}' 검색` : ""),
    sortOptions.find((o) => o.id === sort)?.label ?? "",
    `${rows.length}명`,
    `출력일 ${formatDotDate(getTodayISO())}`,
  ];

  const handleExportCsv = () => {
    const csv = buildSundayCsv({
      title: `${settings.officialName} ${year}년 ${label} 주일 출석 현황`,
      meta: metaParts,
      days,
      rows,
      totals,
      wholeChurch,
      service,
      tx,
    });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_${year}년_${label}_주일출석현황_${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const segment = (active: boolean) =>
    `${UI_SEGMENT_ITEM} ${
      active ? "bg-teal-700 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
    }`;

  return (
    <>
      <div data-ro-ignore className="space-y-4 print:hidden">
        <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className={UI_SEGMENT_GROUP}>
                {PERIODS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={period === p.id}
                    onClick={() => set({ period: p.id })}
                    className={segment(period === p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <select
                value={year}
                onChange={(e) => set({ year: Number(e.target.value) })}
                aria-label="연도"
                className={`${UI_TOOLBAR_DATE_SELECT} bg-slate-50`}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}년
                  </option>
                ))}
              </select>
              {period === "monthly" && (
                <select
                  value={month}
                  onChange={(e) => set({ month: Number(e.target.value) })}
                  aria-label="월"
                  className={`${UI_TOOLBAR_DATE_SELECT} text-teal-800`}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}월
                    </option>
                  ))}
                </select>
              )}
              {period === "quarterly" && (
                <select
                  value={quarter}
                  onChange={(e) => set({ quarter: Number(e.target.value) as SundayView["quarter"] })}
                  aria-label="분기"
                  className={`${UI_TOOLBAR_DATE_SELECT} text-teal-800`}
                >
                  {[1, 2, 3, 4].map((q) => (
                    <option key={q} value={q}>
                      {q}분기
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white shadow-2xs`}
              >
                <Printer className={UI_TOOLBAR_ICON} />
                인쇄 / PDF 저장
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white shadow-2xs`}
              >
                <Download className={UI_TOOLBAR_ICON} />
                엑셀(CSV) 내보내기
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {secondaryOn && (
              <div className={UI_SEGMENT_GROUP}>
                {(["morning", "afternoon", "both"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={service === s}
                    onClick={() => set({ service: s })}
                    className={segment(service === s)}
                  >
                    {sundayServiceLabel(s, tx)}
                  </button>
                ))}
              </div>
            )}
            <select
              value={filter}
              onChange={(e) => set({ filter: e.target.value })}
              aria-label={tx("목장 필터")}
              className={`${UI_TOOLBAR_SELECT} max-w-full`}
            >
              <option value={FILTER_ALL}>
                {tx("목장 필터")}: 전체 ({counts.all}명)
              </option>
              {cellGroups.map((g) => (
                <option key={g.id} value={groupFilter(g.id)}>
                  {g.name}
                </option>
              ))}
              <option value={FILTER_CLERGY}>
                {PASTOR_FAMILY_LABEL} ({counts.clergy}명)
              </option>
              {(counts.newcomer > 0 || filter === FILTER_NEWCOMER) && (
                <option value={FILTER_NEWCOMER}>새가족 (진행중 {counts.newcomer}명)</option>
              )}
              {(counts.unassigned > 0 || filter === FILTER_UNASSIGNED) && (
                <option value={FILTER_UNASSIGNED}>
                  {UNASSIGNED_GROUP_LABEL} ({counts.unassigned}명)
                </option>
              )}
              {/* 통계 탭의 팝업에서 넘어온 조건 — 다른 대상을 고르면 사라짐 */}
              {(filter.startsWith("role:") || filter.startsWith("team:")) && (
                <option value={filter}>{filterName}</option>
              )}
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={view.query}
                onChange={(e) => set({ query: e.target.value })}
                placeholder="성도 이름 검색"
                aria-label="성도 이름 검색"
                className={`${UI_TOOLBAR_INPUT} w-44 pl-9`}
              />
            </div>
            <select
              value={sort}
              onChange={(e) => set({ sort: e.target.value as SundaySort })}
              aria-label="정렬"
              className={UI_TOOLBAR_SELECT}
            >
              {sortOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {blocks.map((block, i) => (
          <section
            key={block.key}
            className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-300 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {year}년 {block.label} 주일 출석 현황
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {filterName} {rows.length}명 · 기록된 주일 {block.days.length}주
                  {i === 0 && " · 성도 이름을 누르면 1년 출석표가 열립니다"}
                </p>
              </div>
              <SundayStampLegend service={service} />
            </div>
            <SundayStampTable
              days={block.days}
              rows={rows}
              service={service}
              wholeChurch={wholeChurch}
              onPickMember={pickMember}
            />
          </section>
        ))}
        {outside > 0 && (
          <p className="px-1 text-xs text-slate-500">
            총 출석 인원에는 명단에 없는 성도(장결자·해외 성도 등)의 출석 {outside}건이 포함되어
            있습니다.
          </p>
        )}
      </div>

      <div className="hidden print:block">
        <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } }`}</style>
        <SundayPrintSheet
          churchName={settings.officialName}
          year={year}
          blocks={blocks}
          rows={rows}
          service={service}
          wholeChurch={wholeChurch}
          metaLine={metaParts.join(" · ")}
        />
      </div>

      <MemberYearAttendanceModal
        memberId={pickedMemberId}
        year={year}
        onClose={() => setPickedMemberId(null)}
      />
    </>
  );
}
