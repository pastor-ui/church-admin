"use client";

import { isCellRosterMember } from "@/modules/groups/roster";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRememberedState } from "@/lib/view-memory";
import {
  Users,
  TrendingUp,
  Award,
  UserPlus,
  Printer,
  Download,
  ArrowUpDown,
  BarChart3,
} from "lucide-react";
import {
  formatDateWithWeekday,
  formatDotDate,
  formatShortDate,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import {
  UI_DATE_SHORTCUT_BTN,
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TABLE_CTRL_SELECT,
  UI_TABLE_SEGMENT_GROUP,
  UI_TABLE_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_DATE_SELECT,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import {
  CELL_GROUP_COLOR_OPTIONS,
  getSafeCellGroupStyle,
  normalizeCellGroupColor,
} from "@/modules/groups";
import {
  WeeklyAttendanceReportSheet,
  type WeeklyAttendanceReportHandle,
} from "./WeeklyAttendanceReportSheet";
import { defaultChurchSunday } from "@/lib/church-week";
import { getAfternoonOffMap } from "@/modules/attendance/types";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import { secondaryServiceSessions } from "@/modules/attendance/types";

type MemberSortKey = "rate_desc" | "rate_asc" | "name_asc";
/** 오후예배 없음(휴회)으로 기록된 주일 */
interface AfternoonOffSunday {
  date: string;
  reason: string;
}
const offSundayLabel = (o: AfternoonOffSunday) =>
  `${formatShortDate(o.date)}${o.reason ? ` (${o.reason})` : ""}`;

type AttendancePeriodMode = "weekly" | "monthly" | "quarterly" | "half" | "annual";

/** 오후예배 평균·오전 대비 비율 — 오후예배 없음 주일은 분자·분모 모두에서 제외 (모두 없음이면 null) */
function summarizeAfternoon(
  sundays: {
    date: string;
    morningCount: number;
    afternoonCount: number;
    afternoonOff: string | null;
  }[]
): {
  heldCount: number;
  offSundays: AfternoonOffSunday[];
  avg: number | null;
  ratio: number | null;
} {
  const held = sundays.filter((r) => r.afternoonOff === null);
  const offSundays = sundays.flatMap((r) =>
    r.afternoonOff === null ? [] : [{ date: r.date, reason: r.afternoonOff }]
  );
  if (held.length === 0) return { heldCount: 0, offSundays, avg: null, ratio: null };
  const aSum = held.reduce((s, r) => s + r.afternoonCount, 0);
  const mSum = held.reduce((s, r) => s + r.morningCount, 0);
  return {
    heldCount: held.length,
    offSundays,
    avg: Math.round((aSum / held.length) * 10) / 10,
    ratio: mSum > 0 ? aSum / mSum : 0,
  };
}

export function AttendanceAnalyticsTab() {
  const tx = useLabelText();
  const {
    members,
    cellGroups,
    sundayMorningAttendance: allMorningRecords,
    afternoonSessions: allSessions,
    settings,
  } = useChurchStore();
  const { secondaryOn } = useServiceOptions();
  // 보조 예배 통계 대상 — 따로 기록한 양육 과정은 제외, 보조 예배를 쓰지 않으면 비움
  const afternoonSessions = useMemo(
    () => (secondaryOn ? secondaryServiceSessions(allSessions) : []),
    [allSessions, secondaryOn]
  );
  // 체크한 사람이 없는 주일(아직 시작 전)은 기본 선택·평균에서 제외
  const sundayMorningAttendance = useMemo(
    () => allMorningRecords.filter((r) => r.memberIds.length > 0),
    [allMorningRecords]
  );

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([new Date().getFullYear()]);
    for (const r of sundayMorningAttendance) {
      const y = Number(r.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) yearSet.add(y);
    }
    for (const s of afternoonSessions) {
      if (s.type === "none") continue; // 미리 적어 둔 휴회만으로 다음 연도가 기본 선택되지 않게
      const y = Number(s.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) yearSet.add(y);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [sundayMorningAttendance, afternoonSessions]);

  const availableSundays = useMemo(
    () =>
      [...sundayMorningAttendance]
        .map((r) => r.date)
        .sort((a, b) => b.localeCompare(a)),
    [sundayMorningAttendance]
  );

  // 처음 열면 '주간' 기본 · 앱을 켜 둔 동안에는 직전에 보던 기간을 기억
  const [periodMode, setPeriodMode] = useRememberedState<AttendancePeriodMode>(
    "attendance-analytics:periodMode",
    "weekly"
  );
  const [weeklySundayDate, setWeeklySundayDate] = useRememberedState<string>(
    "attendance-analytics:weeklySunday",
    () => availableSundays[0] || defaultChurchSunday()
  );
  const [selectedYear, setSelectedYear] = useRememberedState<number>(
    "attendance-analytics:year",
    () => availableYears[0] ?? new Date().getFullYear()
  );
  const [selectedMonth, setSelectedMonth] = useRememberedState<number>(
    "attendance-analytics:month",
    12
  );
  const [selectedQuarter, setSelectedQuarter] = useRememberedState<1 | 2 | 3 | 4>(
    "attendance-analytics:quarter",
    4
  );
  const [selectedHalf, setSelectedHalf] = useRememberedState<1 | 2>(
    "attendance-analytics:half",
    2
  );
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null);
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<MemberSortKey>("rate_desc");
  const weeklyAttendanceRef = useRef<WeeklyAttendanceReportHandle>(null);

  // 메인 홈 `2~3주 연속 결석 주의` 카드에서 이동(?focus=absence):
  // 주간 · 최근 주일로 맞춘 뒤 `연속 결석 주의` 구역으로 부드럽게 스크롤
  const searchParams = useSearchParams();
  const focusParam = searchParams.get("focus");
  const [highlightAbsence, setHighlightAbsence] = useState(false);
  useEffect(() => {
    if (focusParam !== "absence") return;
    setPeriodMode("weekly");
    if (availableSundays[0]) setWeeklySundayDate(availableSundays[0]);
    setHighlightAbsence(true);
    // 화면 전환 직후 라우터의 맨 위 스크롤·레이아웃 변화와 겹치지 않도록 조금 기다렸다가 이동하고,
    // 아직 구역이 화면 밖이면 한 번 더 맞춤
    const timers: ReturnType<typeof setTimeout>[] = [];
    let tries = 0;
    let scrolledOnce = false;
    const tryScroll = () => {
      const el = document.getElementById("weekly-absence-alerts");
      if (el) {
        const r = el.getBoundingClientRect();
        const inView = r.top >= 0 && r.top < window.innerHeight * 0.6;
        // 첫 번째는 부드럽게, 확인 시점에도 화면 밖이면(부드러운 스크롤이 끊긴 경우) 바로 맞춤
        if (!inView) {
          el.scrollIntoView({
            behavior: scrolledOnce ? "auto" : "smooth",
            block: "center",
          });
        }
        if (!scrolledOnce) {
          scrolledOnce = true;
          timers.push(setTimeout(tryScroll, 700));
        }
        return;
      }
      if (tries++ < 30) timers.push(setTimeout(tryScroll, 100));
    };
    timers.push(setTimeout(tryScroll, 350));
    timers.push(setTimeout(() => setHighlightAbsence(false), 3200));
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusParam]);

  const periodMeta = useMemo(() => {
    if (periodMode === "monthly") {
      return {
        startMonth: selectedMonth,
        endMonth: selectedMonth,
        titleLabel: `${selectedYear}년 ${selectedMonth}월 월간 출석 통계 보고서`,
        shortLabel: `${selectedMonth}월`,
        avgPrefix: `${selectedMonth}월 평균`,
      };
    }
    if (periodMode === "quarterly") {
      const startMonth = (selectedQuarter - 1) * 3 + 1;
      const endMonth = selectedQuarter * 3;
      return {
        startMonth,
        endMonth,
        titleLabel: `${selectedYear}년 ${selectedQuarter}분기(${startMonth}~${endMonth}월) 출석 통계 보고서`,
        shortLabel: `${selectedQuarter}분기`,
        avgPrefix: `${selectedQuarter}분기 평균`,
      };
    }
    if (periodMode === "half") {
      const startMonth = selectedHalf === 1 ? 1 : 7;
      const endMonth = selectedHalf === 1 ? 6 : 12;
      const hName = selectedHalf === 1 ? "상반기" : "하반기";
      return {
        startMonth,
        endMonth,
        titleLabel: `${selectedYear}년 ${hName}(${startMonth}~${endMonth}월) 출석 통계 보고서`,
        shortLabel: hName,
        avgPrefix: `${hName} 평균`,
      };
    }
    return {
      startMonth: 1,
      endMonth: 12,
      titleLabel: `${selectedYear}년 연간 출석 통계 분석 보고서`,
      shortLabel: "연간",
      avgPrefix: "연평균",
    };
  }, [periodMode, selectedYear, selectedMonth, selectedQuarter, selectedHalf]);

  // Active roster members (출석 + 새가족 진행중)
  const activeMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === "출석" ||
          (m.status === "새가족" && m.newcomerStage !== "보류·중단")
      ),
    [members]
  );

  const activeIdSet = useMemo(
    () => new Set(activeMembers.map((m) => m.id)),
    [activeMembers]
  );

  // Selected period's Sunday morning & afternoon records
  const yearSundays = useMemo(() => {
    const prefix = `${selectedYear}-`;
    const morningInYear = sundayMorningAttendance
      .filter((r) => {
        if (!r.date.startsWith(prefix)) return false;
        const m = Number(r.date.slice(5, 7));
        return m >= periodMeta.startMonth && m <= periodMeta.endMonth;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const afternoonByDate = new Map<string, Set<string>>();
    for (const ses of afternoonSessions) {
      if (!ses.date.startsWith(prefix)) continue;
      const m = Number(ses.date.slice(5, 7));
      if (m < periodMeta.startMonth || m > periodMeta.endMonth) continue;
      const bucket = afternoonByDate.get(ses.date) ?? new Set<string>();
      for (const mid of ses.memberIds) {
        bucket.add(mid);
      }
      afternoonByDate.set(ses.date, bucket);
    }

    const offMap = getAfternoonOffMap(afternoonSessions);
    return morningInYear.map((rec) => {
      const aftSet = afternoonByDate.get(rec.date) ?? new Set<string>();
      return {
        date: rec.date,
        month: Number(rec.date.slice(5, 7)),
        morningIds: rec.memberIds,
        morningCount: rec.memberIds.length,
        afternoonIds: Array.from(aftSet),
        afternoonCount: aftSet.size,
        /** 오후예배 없음이면 사유, 열린 주일(기록 누락 포함)이면 null */
        afternoonOff: offMap.get(rec.date) ?? null,
      };
    });
  }, [
    selectedYear,
    periodMeta.startMonth,
    periodMeta.endMonth,
    sundayMorningAttendance,
    afternoonSessions,
  ]);

  // 1. Annual KPI summary
  const annualKpi = useMemo(() => {
    const totalSundays = yearSundays.length;
    if (totalSundays === 0) {
      return {
        totalSundays: 0,
        avgMorning: 0,
        morningRosterRate: 0,
        afternoonSundays: 0,
        offSundays: [] as AfternoonOffSunday[],
        avgAfternoon: 0 as number | null,
        afternoonToMorningRatio: 0 as number | null,
        highestSunday: null as { date: string; count: number } | null,
        lowestSunday: null as { date: string; count: number } | null,
      };
    }

    const sumMorning = yearSundays.reduce((s, r) => s + r.morningCount, 0);
    const avgMorning = Math.round((sumMorning / totalSundays) * 10) / 10;
    const afternoon = summarizeAfternoon(yearSundays);
    const morningRosterRate =
      activeMembers.length > 0
        ? Math.round((avgMorning / activeMembers.length) * 1000) / 10
        : 0;

    let highest = yearSundays[0];
    let lowest = yearSundays[0];
    for (const r of yearSundays) {
      if (r.morningCount > highest.morningCount) highest = r;
      if (r.morningCount < lowest.morningCount) lowest = r;
    }

    return {
      totalSundays,
      avgMorning,
      morningRosterRate,
      afternoonSundays: afternoon.heldCount,
      offSundays: afternoon.offSundays,
      avgAfternoon: afternoon.avg,
      afternoonToMorningRatio:
        afternoon.ratio === null ? null : Math.round(afternoon.ratio * 1000) / 10,
      highestSunday: { date: highest.date, count: highest.morningCount },
      lowestSunday: { date: lowest.date, count: lowest.morningCount },
    };
  }, [yearSundays, activeMembers.length]);

  // 2. Trend buckets: 월간 -> 주일별 / 분기·반기·연간 -> 월별
  const monthlyStats = useMemo(() => {
    const rows: {
      key: string;
      label: string;
      month: number;
      sundayCount: number;
      avgMorning: number;
      /** null = 그 기간의 오후예배가 모두 없음(휴회) */
      avgAfternoon: number | null;
      afternoonRatio: number | null;
      offSundays: AfternoonOffSunday[];
      momDelta: number | null;
    }[] = [];

    if (periodMode === "monthly") {
      let prevMorning: number | null = null;
      for (const r of yearSundays) {
        const afternoon = summarizeAfternoon([r]);
        const momDelta =
          prevMorning !== null ? r.morningCount - prevMorning : null;
        prevMorning = r.morningCount;
        rows.push({
          key: r.date,
          label: formatShortDate(r.date),
          month: r.month,
          sundayCount: 1,
          avgMorning: r.morningCount,
          avgAfternoon: afternoon.avg,
          afternoonRatio:
            afternoon.ratio === null ? null : Math.round(afternoon.ratio * 100),
          offSundays: afternoon.offSundays,
          momDelta,
        });
      }
      return rows;
    }

    let prevAvgMorning: number | null = null;
    for (let m = periodMeta.startMonth; m <= periodMeta.endMonth; m += 1) {
      const bucket = yearSundays.filter((r) => r.month === m);
      const sundayCount = bucket.length;
      if (sundayCount === 0) {
        rows.push({
          key: `m-${m}`,
          label: `${m}월`,
          month: m,
          sundayCount: 0,
          avgMorning: 0,
          avgAfternoon: 0,
          afternoonRatio: 0,
          offSundays: [],
          momDelta: null,
        });
        continue;
      }
      const mSum = bucket.reduce((s, r) => s + r.morningCount, 0);
      const avgMorning = Math.round((mSum / sundayCount) * 10) / 10;
      const afternoon = summarizeAfternoon(bucket);
      const momDelta =
        prevAvgMorning !== null
          ? Math.round((avgMorning - prevAvgMorning) * 10) / 10
          : null;
      prevAvgMorning = avgMorning;

      rows.push({
        key: `m-${m}`,
        label: `${m}월`,
        month: m,
        sundayCount,
        avgMorning,
        avgAfternoon: afternoon.avg,
        afternoonRatio:
          afternoon.ratio === null ? null : Math.round(afternoon.ratio * 100),
        offSundays: afternoon.offSundays,
        momDelta,
      });
    }
    return rows;
  }, [yearSundays, periodMode, periodMeta.startMonth, periodMeta.endMonth]);

  const maxMonthlyVal = useMemo(() => {
    const peak = Math.max(
      10,
      ...monthlyStats.map((r) => Math.max(r.avgMorning, r.avgAfternoon ?? 0))
    );
    return Math.ceil(peak / 5) * 5;
  }, [monthlyStats]);

  // 3. Cell-group attendance rate comparison
  const groupComparison = useMemo(() => {
    const totalSundays = yearSundays.length;

    const list = cellGroups.map((cg) => {
      const grpMembers = members.filter((m) =>
        isCellRosterMember(m, cg.id, settings)
      );
      const idSet = new Set(grpMembers.map((m) => m.id));
      const headcount = grpMembers.length;

      let sumPresent = 0;
      for (const r of yearSundays) {
        sumPresent += r.morningIds.filter((id) => idSet.has(id)).length;
      }

      const avgPresent =
        totalSundays > 0
          ? Math.round((sumPresent / totalSundays) * 10) / 10
          : 0;
      const avgRate =
        totalSundays > 0 && headcount > 0
          ? Math.round((sumPresent / (totalSundays * headcount)) * 1000) / 10
          : 0;

      const safeColor = normalizeCellGroupColor(cg.color);
      const colorMeta = CELL_GROUP_COLOR_OPTIONS.find(
        (o) => o.value === safeColor
      );

      return {
        id: cg.id,
        name: cg.name,
        leaderName: cg.leaderName || "-",
        color: safeColor,
        hex: colorMeta?.hex ?? "#14b8a6",
        headcount,
        avgPresent,
        avgRate,
      };
    });

    return list;
  }, [cellGroups, members, yearSundays, settings]);

  // 4. Newcomer settlement analysis for selectedYear
  const newcomerAnalysis = useMemo(() => {
    const yearStr = String(selectedYear);

    const cohort = members.filter((m) => {
      const regInYear = (m.registeredDate ?? "").startsWith(yearStr);
      const gradInYear = (m.manualTrainings ?? []).some(
        (t) =>
          t.title.includes("새가족") &&
          (t.year === yearStr || t.title.includes(yearStr))
      );
      if (regInYear && (m.status === "새가족" || m.status === "미정착(방문종료)" || gradInYear)) {
        return true;
      }
      if (gradInYear) return true;
      // Include active/paused newcomers registered in selectedYear or without old year mismatch
      if (
        (m.status === "새가족" || m.status === "미정착(방문종료)") &&
        regInYear
      ) {
        return true;
      }
      return false;
    });

    // Fallback: if cohort for current year is small/empty due to sample dates, include current status === '새가족' / '미정착(방문종료)' when viewing latest year
    const effectiveCohort =
      cohort.length > 0
        ? cohort
        : selectedYear === availableYears[0]
        ? members.filter(
            (m) =>
              m.status === "새가족" ||
              m.status === "미정착(방문종료)" ||
              (m.manualTrainings ?? []).some((t) => t.title.includes("새가족"))
          )
        : [];

    const settled = effectiveCohort.filter((m) => m.status === "출석");
    const inProgress = effectiveCohort.filter(
      (m) => m.status === "새가족" && m.newcomerStage !== "보류·중단"
    );
    const pausedOrUnsettled = effectiveCohort.filter(
      (m) =>
        (m.status === "새가족" && m.newcomerStage === "보류·중단") ||
        m.status === "미정착(방문종료)"
    );

    const total =
      settled.length + inProgress.length + pausedOrUnsettled.length;
    const settlementRate =
      total > 0 ? Math.round((settled.length / total) * 1000) / 10 : 0;

    return {
      total,
      settled,
      inProgress,
      pausedOrUnsettled,
      settlementRate,
    };
  }, [members, selectedYear, availableYears]);

  // 5. Member-by-member annual attendance table
  const memberAttendanceRows = useMemo(() => {
    const totalSundays = yearSundays.length;

    const rows = activeMembers.map((m) => {
      let morningCount = 0;
      let afternoonCount = 0;
      for (const r of yearSundays) {
        if (r.morningIds.includes(m.id)) morningCount += 1;
        if (r.afternoonIds.includes(m.id)) afternoonCount += 1;
      }

      // Eligible Sundays (if registered mid-year in selectedYear, also calculate personal rate cleanly against totalSundays so all members compare on same annual basis)
      const rate =
        totalSundays > 0
          ? Math.round((morningCount / totalSundays) * 1000) / 10
          : 0;

      const group = cellGroups.find((g) => g.id === m.cellGroupId);
      const groupName =
        m.status === "새가족" ? "새가족 (진행중)" : group?.name ?? "미배정";

      return {
        member: m,
        groupId: m.status === "새가족" ? "newcomer" : m.cellGroupId,
        groupName,
        groupColor: m.status === "새가족" ? "emerald" : group?.color,
        morningCount,
        afternoonCount,
        totalSundays,
        rate,
      };
    });

    const filtered = rows.filter((r) => {
      if (groupFilter === "all") return true;
      return r.groupId === groupFilter;
    });

    return filtered.sort((a, b) => {
      if (sortKey === "rate_desc") {
        if (b.rate !== a.rate) return b.rate - a.rate;
        return a.member.name.localeCompare(b.member.name, "ko");
      }
      if (sortKey === "rate_asc") {
        if (a.rate !== b.rate) return a.rate - b.rate;
        return a.member.name.localeCompare(b.member.name, "ko");
      }
      return a.member.name.localeCompare(b.member.name, "ko");
    });
  }, [activeMembers, yearSundays, cellGroups, groupFilter, sortKey]);

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [];

    lines.push(
      [
        `${settings.officialName} ${selectedYear}년 출석 통계 분석 보고서`,
        `출력일: ${getTodayISO()}`,
      ]
        .map(esc)
        .join(",")
    );
    lines.push("");

    lines.push(["[1] 월별 출석 추이"].map(esc).join(","));
    lines.push(
      [
        "월",
        "주일 횟수",
        "월평균 오전(명)",
        ...(secondaryOn ? [tx("월평균 오후(명)"), tx("오후 참석비율(%)")] : []),
        "전월 대비(명)",
        ...(secondaryOn ? [tx("오후예배 없음(휴회)")] : []),
      ]
        .map(esc)
        .join(",")
    );
    for (const m of monthlyStats) {
      lines.push(
        [
          `${m.month}월`,
          m.sundayCount,
          m.avgMorning,
          ...(secondaryOn
            ? [
                m.avgAfternoon ?? "휴회",
                m.afternoonRatio === null ? "-" : `${m.afternoonRatio}%`,
              ]
            : []),
          m.momDelta === null
            ? "-"
            : m.momDelta > 0
            ? `+${m.momDelta}`
            : String(m.momDelta),
          ...(secondaryOn ? [m.offSundays.map(offSundayLabel).join(" · ")] : []),
        ]
          .map(esc)
          .join(",")
      );
    }
    lines.push("");

    lines.push([tx("[2] 목장별 연간 출석률 비교")].map(esc).join(","));
    lines.push(
      [tx("목장명"), tx("리더"), "현재 인원(명)", "연평균 출석(명)", "연간 출석률(%)"]
        .map(esc)
        .join(",")
    );
    for (const g of groupComparison) {
      lines.push(
        [g.name, g.leaderName, g.headcount, g.avgPresent, `${g.avgRate}%`]
          .map(esc)
          .join(",")
      );
    }
    lines.push("");

    lines.push(["[3] 성도별 연간 출석 집계"].map(esc).join(","));
    lines.push(
      ["이름", "직분", tx("소속 목장"), "주일 오전 출석(회)", ...(secondaryOn ? [tx("오후예배 출석(회)")] : []), "집계 주일수", "연간 오전 출석률(%)"]
        .map(esc)
        .join(",")
    );
    for (const row of memberAttendanceRows) {
      lines.push(
        [
          row.member.name,
          row.member.role,
          row.groupName,
          row.morningCount,
          ...(secondaryOn ? [row.afternoonCount] : []),
          row.totalSundays,
          `${row.rate}%`,
        ]
          .map(esc)
          .join(",")
      );
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_${selectedYear}년_${periodMeta.shortLabel}_출석통계_${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG polyline points for afternoon attendance line
  const afternoonPolylinePoints = useMemo(() => {
    const totalCols = Math.max(1, monthlyStats.length);
    return monthlyStats
      .flatMap((m, idx) => {
        if (m.avgAfternoon === null) return []; // 휴회는 점 없이 앞뒤를 이음
        const x = ((idx + 0.5) / totalCols) * 100;
        const ratio =
          maxMonthlyVal > 0 ? Math.min(1, m.avgAfternoon / maxMonthlyVal) : 0;
        const y = 100 - ratio * 100;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ");
  }, [monthlyStats, maxMonthlyVal]);

  const activeOnlyPresentCount = useMemo(() => {
    if (yearSundays.length === 0) return 0;
    const latest = yearSundays[yearSundays.length - 1];
    return latest.morningIds.filter((id) => activeIdSet.has(id)).length;
  }, [yearSundays, activeIdSet]);

  return (
    <div className="space-y-6 print:space-y-3">
      {/* Top 5-Period Selector Bar (주간 · 월간 · 분기 · 반기 · 연간 — hidden on print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* 5종 보고서 기간 버튼 (44px) */}
            <div className={UI_SEGMENT_GROUP}>
              {(
                [
                  { id: "weekly", label: "주간" },
                  { id: "monthly", label: "월간" },
                  { id: "quarterly", label: "분기" },
                  { id: "half", label: "반기" },
                  { id: "annual", label: "연간" },
                ] as { id: AttendancePeriodMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodMode(opt.id)}
                  className={`${UI_SEGMENT_ITEM} ${
                    periodMode === opt.id
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {periodMode === "weekly" ? (
              <>
                <DateBadgePicker
                  value={weeklySundayDate}
                  onChange={setWeeklySundayDate}
                  ariaLabel="주간 출석 보고서 기준 주일"
                  badgeText={
                    availableSundays[0] === weeklySundayDate
                      ? "최근"
                      : undefined
                  }
                  tone="teal"
                  fixedWidth
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {availableSundays.slice(0, 4).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setWeeklySundayDate(d)}
                      className={`${UI_DATE_SHORTCUT_BTN} ${
                        weeklySundayDate === d
                          ? "bg-teal-700 text-white"
                          : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {formatShortDate(d)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className={`${UI_TOOLBAR_DATE_SELECT} bg-slate-50`}
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}년
                    </option>
                  ))}
                </select>

                {periodMode === "monthly" && (
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className={`${UI_TOOLBAR_DATE_SELECT} text-teal-800`}
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                      <option key={m} value={m}>
                        {m}월
                      </option>
                    ))}
                  </select>
                )}

                {periodMode === "quarterly" && (
                  <div className={UI_SEGMENT_GROUP}>
                    {([1, 2, 3, 4] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSelectedQuarter(q)}
                        className={`${UI_SEGMENT_ITEM} ${
                          selectedQuarter === q
                            ? "bg-white text-teal-800 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {q}분기
                      </button>
                    ))}
                  </div>
                )}

                {periodMode === "half" && (
                  <div className={UI_SEGMENT_GROUP}>
                    {([1, 2] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setSelectedHalf(h)}
                        className={`${UI_SEGMENT_ITEM} ${
                          selectedHalf === h
                            ? "bg-white text-teal-800 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {h === 1 ? "상반기(1~6월)" : "하반기(7~12월)"}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap md:flex-nowrap items-center gap-2 min-w-0 max-w-full md:shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() =>
                periodMode === "weekly"
                  ? weeklyAttendanceRef.current?.printReport()
                  : window.print()
              }
              className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white shadow-2xs`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={() =>
                periodMode === "weekly"
                  ? weeklyAttendanceRef.current?.exportCsv()
                  : handleExportCsv()
              }
              className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white shadow-2xs`}
            >
              <Download className={UI_TOOLBAR_ICON} />
              엑셀(CSV) 내보내기
            </button>
          </div>
        </div>

        {periodMode === "weekly" ? (
          <p className="text-xs text-slate-500 tabular-nums">
            기준 주일:{" "}
            <strong className="text-slate-800">
              {formatDateWithWeekday(weeklySundayDate)}
            </strong>{" "}
            · 현역 활동 재적{" "}
            <strong className="text-slate-800">{activeMembers.length}명</strong>
          </p>
        ) : (
          <p className="text-xs text-slate-500 tabular-nums">
            기준 기간: <strong className="text-slate-800">{periodMeta.titleLabel}</strong> ·
            집계된 주일 {annualKpi.totalSundays}주 · 현역 활동 재적{" "}
            <strong className="text-slate-800">{activeMembers.length}명</strong>
            {yearSundays.length > 0 && (
              <span className="ml-1 text-slate-400">
                (최근 주일 현역 출석 {activeOnlyPresentCount}명)
              </span>
            )}
          </p>
        )}
      </div>

      {/* 주간 선택 시 통일 웹 폼 + 전용 A4 1페이지 인쇄 서식 */}
      {periodMode === "weekly" ? (
        <WeeklyAttendanceReportSheet
          ref={weeklyAttendanceRef}
          sundayDate={weeklySundayDate}
          onChangeSundayDate={setWeeklySundayDate}
          availableSundays={availableSundays}
          hideTopBar
          highlightAbsence={highlightAbsence}
        />
      ) : (
        <>
      {/* Print-only Report Title Header */}
      <div className="hidden print:flex items-end justify-between border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-[11px] font-semibold text-slate-500">
            {settings.officialName}
          </p>
          <h1 className="text-lg font-extrabold text-slate-900">
            {periodMeta.titleLabel}
          </h1>
        </div>
        <p className="text-[11px] text-slate-500 tabular-nums">
          출력일: {formatDotDate(getTodayISO())} · 집계 주일: {annualKpi.totalSundays}주
        </p>
      </div>

      {/* 1. Period Summary KPI 4 Cards (인쇄 시 가로 1줄 4칸 강제) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-4 print:gap-2 break-inside-avoid ${
          secondaryOn
            ? "lg:grid-cols-4 print:grid-cols-4"
            : "lg:grid-cols-2 print:grid-cols-2"
        }`}
      >
        <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 print:p-2.5 space-y-1.5 print:space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="text-xs print:text-[10px] font-bold text-slate-500 whitespace-nowrap">
              {periodMeta.avgPrefix} 주일 오전 출석
            </span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center print:hidden">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl print:text-base font-extrabold text-slate-900 tabular-nums">
            {annualKpi.avgMorning.toLocaleString("ko-KR")}명
          </p>
          <p className="text-xs print:text-[10px] text-slate-500 tabular-nums">
            활동 재적({activeMembers.length}명) 대비{" "}
            <strong className="text-blue-700 font-bold">
              {annualKpi.morningRosterRate}%
            </strong>
          </p>
        </div>

        {secondaryOn && (
          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 print:p-2.5 space-y-1.5 print:space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs print:text-[10px] font-bold text-slate-500 whitespace-nowrap">
                {periodMeta.avgPrefix}{tx(" 오후예배 출석")}
              </span>
              <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center print:hidden">
                <BarChart3 className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl print:text-base font-extrabold text-slate-900 tabular-nums">
              {annualKpi.avgAfternoon === null
                ? tx("오후예배 없음")
                : `${annualKpi.avgAfternoon.toLocaleString("ko-KR")}명`}
            </p>
            <p className="text-xs print:text-[10px] text-slate-500 tabular-nums">
              {annualKpi.offSundays.length === 0
                ? `${periodMeta.shortLabel} 총 ${annualKpi.totalSundays}주 평균`
                : annualKpi.avgAfternoon === null
                ? `${periodMeta.shortLabel} ${annualKpi.offSundays.length}주 모두 휴회`
                : `${periodMeta.shortLabel} ${annualKpi.afternoonSundays}주 평균 (휴회 ${annualKpi.offSundays.length}주 제외)`}
            </p>
          </div>
        )}

        {secondaryOn && (
          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 print:p-2.5 space-y-1.5 print:space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs print:text-[10px] font-bold text-slate-500 whitespace-nowrap">
                {tx("오전 대비 오후예배 참석률")}
              </span>
              <span className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center print:hidden">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl print:text-base font-extrabold text-teal-800 tabular-nums">
              {annualKpi.afternoonToMorningRatio === null
                ? "-"
                : `${annualKpi.afternoonToMorningRatio}%`}
            </p>
            <p className="text-xs print:text-[10px] text-slate-500">
              {tx("오전 출석자 중 오후 동시 참여율")}
            </p>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 print:p-2.5 space-y-1.5 print:space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="text-xs print:text-[10px] font-bold text-slate-500 whitespace-nowrap">
              {periodMode === "annual" ? "올해" : periodMeta.shortLabel} 최고 /
              최저 출석 주일
            </span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center print:hidden">
              <Award className="w-4 h-4" />
            </span>
          </div>
          {annualKpi.highestSunday && annualKpi.lowestSunday ? (
            <div className="space-y-1 print:space-y-0.5 pt-0.5 text-xs print:text-[10px] tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-700">
                  최고 ({formatShortDate(annualKpi.highestSunday.date)})
                </span>
                <strong className="text-sm print:text-xs font-extrabold text-slate-900">
                  {annualKpi.highestSunday.count.toLocaleString("ko-KR")}명
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-500">
                  최저 ({formatShortDate(annualKpi.lowestSunday.date)})
                </span>
                <strong className="text-sm print:text-xs font-bold text-slate-700">
                  {annualKpi.lowestSunday.count.toLocaleString("ko-KR")}명
                </strong>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400 pt-1">출석 기록 없음</p>
          )}
        </div>
      </div>

      {/* 2. Trend Combo Chart & Summary Table */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden print:break-inside-avoid">
        <div className="px-5 py-4 print:px-3 print:py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base print:text-xs font-extrabold text-slate-900">
              {periodMode === "monthly"
                ? `${selectedYear}년 ${selectedMonth}월 주일별 출석 추이 및 증감표`
                : `${selectedYear}년 ${periodMeta.shortLabel} 월별 출석 추이 및 증감표`}
            </h2>
            <p className="text-xs print:text-[10px] text-slate-500 mt-0.5">
              {!secondaryOn
                ? periodMode === "monthly"
                  ? "해당 월 각 주일의 오전 출석을 비교합니다"
                  : "월평균 주일 오전 출석 흐름을 월별로 비교합니다"
                : periodMode === "monthly"
                ? tx("해당 월 각 주일의 오전 출석(막대)과 오후예배 출석(꺾은선)을 비교합니다")
                : tx("월평균 주일 오전 출석(막대)과 오후예배 출석(꺾은선) 흐름을 월별로 비교합니다")}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs print:text-[10px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-blue-500 inline-block" />
              {periodMode === "monthly" ? "주일 오전" : "월평균 주일 오전"}
            </span>
            {secondaryOn && (
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="relative w-4 h-3 inline-flex items-center justify-center">
                  <span className="w-4 h-0.5 bg-orange-500 block" />
                  <span className="w-2 h-2 rounded-full bg-white border-2 border-orange-500 absolute" />
                </span>
                {periodMode === "monthly" ? tx("오후예배") : tx("월평균 오후예배")}
              </span>
            )}
          </div>
        </div>

        {/* Combo Chart */}
        <div className="p-5 print:p-3 border-b border-slate-200">
          <div className="relative h-52 print:h-36 pt-6 print:pt-4 pb-2 px-2">
            {/* Horizontal guide lines */}
            <div className="absolute inset-x-2 top-6 bottom-8 flex flex-col justify-between pointer-events-none">
              {[1, 0.5, 0].map((ratio) => (
                <div
                  key={ratio}
                  className="border-b border-dashed border-slate-200 flex items-center justify-end"
                >
                  <span className="text-[11px] text-slate-400 tabular-nums -mt-4">
                    {Math.round(maxMonthlyVal * ratio)}명
                  </span>
                </div>
              ))}
            </div>

            {/* Bars + SVG Line */}
            <div className="relative h-full flex flex-col">
              <div
                className="relative flex-1 grid gap-1.5 sm:gap-3 items-end"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(
                    1,
                    monthlyStats.length
                  )}, minmax(0, 1fr))`,
                }}
              >
                {monthlyStats.map((m, mi) => {
                  const barPct =
                    maxMonthlyVal > 0
                      ? Math.min(100, (m.avgMorning / maxMonthlyVal) * 100)
                      : 0;
                  const isHovered = hoveredBucketKey === m.key;

                  return (
                    <div
                      key={m.key}
                      onMouseEnter={() => setHoveredBucketKey(m.key)}
                      onMouseLeave={() => setHoveredBucketKey(null)}
                      className="relative h-full flex flex-col items-center justify-end group"
                    >
                      {isHovered && m.sundayCount > 0 && (
                        <div className="no-print absolute -top-3 left-1/2 -translate-x-1/2 -translate-y-full z-20 w-40 rounded-xl bg-white border border-slate-300 shadow-lg p-2.5 text-xs pointer-events-none">
                          <p className="font-extrabold text-slate-900 border-b border-slate-200 pb-1 mb-1 tabular-nums">
                            {periodMode === "monthly"
                              ? `${m.label} 주일`
                              : `${m.label} (${m.sundayCount}주 평균)`}
                          </p>
                          <div className="flex items-center justify-between tabular-nums">
                            <span className="text-blue-600 font-semibold">
                              ● 오전
                            </span>
                            <strong className="text-slate-900">
                              {m.avgMorning}명
                            </strong>
                          </div>
                          {secondaryOn && (
                            <div className="flex items-center justify-between tabular-nums mt-0.5">
                              <span className="text-orange-600 font-semibold">
                                {tx("● 오후")}
                              </span>
                              <strong className="text-slate-900">
                                {m.avgAfternoon === null
                                  ? "없음"
                                  : `${m.avgAfternoon}명 (${m.afternoonRatio}%)`}
                              </strong>
                            </div>
                          )}
                          {m.offSundays.length > 0 && (
                            <p className="mt-1 pt-1 border-t border-slate-200 text-slate-500 tabular-nums">
                              {periodMode === "monthly"
                                ? `${tx("오후예배: 없음")}${m.offSundays[0].reason ? ` (${m.offSundays[0].reason})` : ""}`
                                : `휴회 ${m.offSundays.map(offSundayLabel).join(", ")}`}
                            </p>
                          )}
                        </div>
                      )}

                      {m.avgMorning > 0 && (
                        <span className="text-[11px] font-bold text-slate-600 tabular-nums mb-1">
                          {m.avgMorning}
                        </span>
                      )}
                      <div
                        key={`bar-${selectedYear}-${periodMode}`}
                        style={{ height: `${Math.max(barPct, m.sundayCount > 0 ? 4 : 0)}%`, ["--bar-i" as string]: mi }}
                        className={`bar-grow-y w-full max-w-9 rounded-t-lg transition-colors ${
                          m.sundayCount === 0
                            ? "bg-slate-100 h-1"
                            : isHovered
                            ? "bg-blue-600"
                            : "bg-blue-300/85"
                        }`}
                      />
                    </div>
                  );
                })}

                {/* Orange SVG Polyline overlay */}
                {secondaryOn && monthlyStats.length > 1 && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
                  >
                    <polyline
                      fill="none"
                      stroke="#f97316"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                      points={afternoonPolylinePoints}
                    />
                  </svg>
                )}

                {/* Circular orange nodes */}
                {monthlyStats.map((m, idx) => {
                  if (!secondaryOn || m.avgAfternoon === null) return null;
                  const leftPct =
                    ((idx + 0.5) / Math.max(1, monthlyStats.length)) * 100;
                  const bottomPct =
                    maxMonthlyVal > 0
                      ? Math.min(100, (m.avgAfternoon / maxMonthlyVal) * 100)
                      : 0;
                  return (
                    <span
                      key={`pt-${m.key}`}
                      style={{
                        left: `${leftPct}%`,
                        bottom: `${bottomPct}%`,
                      }}
                      className={`pointer-events-none absolute -translate-x-1/2 translate-y-1/2 w-2.5 h-2.5 rounded-full border-2 ${
                        m.sundayCount > 0
                          ? "bg-white border-orange-500"
                          : "bg-slate-200 border-slate-300"
                      }`}
                    />
                  );
                })}
              </div>

              {/* X-axis labels */}
              <div
                className="grid gap-1.5 sm:gap-3 pt-2 text-center"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(
                    1,
                    monthlyStats.length
                  )}, minmax(0, 1fr))`,
                }}
              >
                {monthlyStats.map((m) => (
                  <span
                    key={`lbl-${m.key}`}
                    className={`text-xs font-bold tabular-nums ${
                      m.sundayCount > 0 ? "text-slate-700" : "text-slate-400"
                    }`}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm print:text-[10.5px] [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
            <thead>
              <tr>
                <th className="py-2.5 print:py-1.5 px-4 print:px-2.5">
                  {periodMode === "monthly" ? "주일" : "월"}
                </th>
                {periodMode !== "monthly" && (
                  <th className="py-2.5 print:py-1.5 px-3 print:px-2 text-right">
                    주일 횟수
                  </th>
                )}
                <th className="py-2.5 print:py-1.5 px-3 print:px-2 text-right">
                  {periodMode === "monthly" ? "주일 오전" : "월평균 오전"}
                </th>
                {secondaryOn && (
                  <th className="py-2.5 print:py-1.5 px-3 print:px-2 text-right">
                    {periodMode === "monthly" ? tx("오후예배") : tx("월평균 오후")}
                  </th>
                )}
                {secondaryOn && (
                  <th className="py-2.5 print:py-1.5 px-3 print:px-2 text-right">
                    {tx("오후 참석비율")}
                  </th>
                )}
                <th className="py-2.5 print:py-1.5 px-4 print:px-2.5 text-right">
                  {periodMode === "monthly" ? "전주 대비 증감" : "전월 대비 증감"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {monthlyStats.map((m) => (
                <tr
                  key={`tbl-${m.key}`}
                  className={m.sundayCount === 0 ? "text-slate-400" : ""}
                >
                  <td className="py-2.5 print:py-1 px-4 print:px-2.5 font-bold text-slate-900">
                    {m.label}
                  </td>
                  {periodMode !== "monthly" && (
                    <td className="py-2.5 print:py-1 px-3 print:px-2 text-right">
                      {m.sundayCount > 0 ? `${m.sundayCount}주` : "-"}
                    </td>
                  )}
                  <td className="py-2.5 print:py-1 px-3 print:px-2 text-right font-bold text-slate-900">
                    {m.sundayCount > 0 ? `${m.avgMorning}명` : "-"}
                  </td>
                  {secondaryOn && (
                    <td className="py-2.5 print:py-1 px-3 print:px-2 text-right font-semibold text-slate-700">
                      {m.sundayCount === 0 ? (
                        "-"
                      ) : m.avgAfternoon === null ? (
                        <span className="text-slate-500">
                          휴회
                          {periodMode === "monthly" && m.offSundays[0]?.reason
                            ? ` (${m.offSundays[0].reason})`
                            : ""}
                        </span>
                      ) : (
                        `${m.avgAfternoon}명`
                      )}
                    </td>
                  )}
                  {secondaryOn && (
                    <td className="py-2.5 px-3 text-right">
                      {m.sundayCount > 0 && m.afternoonRatio !== null
                        ? `${m.afternoonRatio}%`
                        : "-"}
                    </td>
                  )}
                  <td className="py-2.5 px-4 text-right font-bold">
                    {m.momDelta === null ? (
                      <span className="text-slate-400 font-normal">-</span>
                    ) : m.momDelta > 0 ? (
                      <span className="text-emerald-700">+{m.momDelta}명</span>
                    ) : m.momDelta < 0 ? (
                      <span className="text-rose-600">{m.momDelta}명</span>
                    ) : (
                      <span className="text-slate-500">변동 없음</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {annualKpi.offSundays.length > 0 && (
          <p className="px-4 py-2.5 print:px-2.5 print:py-1.5 border-t border-slate-200 text-xs print:text-[10px] text-slate-600 tabular-nums break-keep">
            <strong className="font-bold text-slate-800">{tx("오후예배 없음(휴회)")}</strong>{" "}
            {annualKpi.offSundays.map(offSundayLabel).join(", ")}{tx(" · 오후예배 평균과 참석비율에서 제외했습니다")}
          </p>
        )}
      </section>

      {/* 3 & 4. Cell-Group Attendance Comparison + Newcomer Settlement Analysis (인쇄 시 페이지 경계 쪼개짐 방지) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 print:grid-cols-12 gap-5 print:gap-3">
        {/* 3. Cell-Group Comparison (7 cols) */}
        <section className="lg:col-span-7 print:col-span-7 bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden flex flex-col print:break-inside-avoid">
          <div className="px-5 py-4 print:px-3 print:py-2 border-b border-slate-300">
            <h2 className="text-base print:text-xs font-extrabold text-slate-900">
              {tx("목장별 ")}{periodMeta.shortLabel} 출석률 비교 분석
            </h2>
            <p className="text-xs print:text-[10px] text-slate-500 mt-0.5">
              {tx("교회 설정의 목장 컬러가 반영된 목장별 현재 인원 ·")}{" "}
              {periodMode === "annual" ? "연평균" : "기간 평균"} 출석 · 출석률(%)
              비교
            </p>
          </div>

          <div className="p-5 print:p-3 space-y-3.5 print:space-y-2 border-b border-slate-200">
            {groupComparison.map((grp) => {
              const style = getSafeCellGroupStyle(grp.color);
              return (
                <div key={grp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${style.dot}`}
                      />
                      <span className="font-extrabold text-slate-900">
                        {grp.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {tx("리더 ")}{grp.leaderName}
                      </span>
                    </div>
                    <div className="tabular-nums text-xs sm:text-sm">
                      <span className="text-slate-600 mr-2">
                        평균{" "}
                        <strong className="text-slate-900">
                          {grp.avgPresent}
                        </strong>
                        /{grp.headcount}명
                      </span>
                      <strong className="font-extrabold text-slate-900">
                        {grp.avgRate}%
                      </strong>
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${style.bar}`}
                      style={{ width: `${Math.min(100, grp.avgRate)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 모바일(md 미만)은 위 막대 목록(목장·리더·평균/인원·출석률)과 내용이 같아 표를 숨김 */}
          <div className="hidden md:block print:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm print:text-[10px] [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
              <thead>
                <tr>
                  <th className="py-2.5 print:py-1 px-4 print:px-2">{tx("목장명")}</th>
                  <th className="py-2.5 print:py-1 px-3 print:px-2">{tx("리더")}</th>
                  <th className="py-2.5 print:py-1 px-3 print:px-2 text-right">
                    현재 인원
                  </th>
                  <th className="py-2.5 print:py-1 px-3 print:px-2 text-right">
                    {periodMode === "annual" ? "연평균 출석" : "기간 평균 출석"}
                  </th>
                  <th className="py-2.5 print:py-1 px-4 print:px-2 text-right">
                    {periodMode === "annual"
                      ? "연간 평균 출석률"
                      : `${periodMeta.shortLabel} 평균 출석률`}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {groupComparison.map((grp) => {
                  const style = getSafeCellGroupStyle(grp.color);
                  return (
                    <tr key={`gt-${grp.id}`}>
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${style.dot}`}
                          />
                          {grp.name}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {grp.leaderName}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {grp.headcount}명
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {grp.avgPresent}명
                      </td>
                      <td className="py-2.5 px-4 text-right font-extrabold text-teal-800">
                        {grp.avgRate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Newcomer Settlement Analysis (5 cols) */}
        <section className="lg:col-span-5 print:col-span-5 bg-white rounded-2xl border border-slate-300 shadow-xs p-5 print:p-3 flex flex-col justify-between space-y-5 print:space-y-2.5 print:break-inside-avoid">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {selectedYear}년 새가족 정착 현황 분석
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tx("등록 새가족 총원 대비 목장 정착 완료 및 진행 단계 요약")}
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </span>
            </div>

            {/* Total & Settlement Rate Highlight */}
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2.5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs font-bold text-emerald-900">
                    {tx("새가족 정착률 (목장 배정 완료 기준)")}
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-950 tabular-nums mt-0.5">
                    {newcomerAnalysis.settlementRate}%
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-800 tabular-nums">
                  총 등록 {newcomerAnalysis.total}명 중{" "}
                  {newcomerAnalysis.settled.length}명 정착
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-white border border-emerald-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{
                    width: `${Math.min(100, newcomerAnalysis.settlementRate)}%`,
                  }}
                />
              </div>
            </div>

            {/* 3 Breakdown Boxes */}
            <div className="grid grid-cols-3 gap-2.5 tabular-nums">
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 text-center">
                <p className="text-xs font-bold text-teal-800">
                  정착 완료
                </p>
                <p className="text-xl font-extrabold text-teal-950 mt-1">
                  {newcomerAnalysis.settled.length}명
                </p>
                <p className="text-[11px] text-teal-700 mt-0.5">{tx("목장 배정")}</p>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 text-center">
                <p className="text-xs font-bold text-sky-800">진행중</p>
                <p className="text-xl font-extrabold text-sky-950 mt-1">
                  {newcomerAnalysis.inProgress.length}명
                </p>
                <p className="text-[11px] text-sky-700 mt-0.5">새가족 양육</p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-center">
                <p className="text-xs font-bold text-amber-800">
                  보류 · 미정착
                </p>
                <p className="text-xl font-extrabold text-amber-950 mt-1">
                  {newcomerAnalysis.pausedOrUnsettled.length}명
                </p>
                <p className="text-[11px] text-amber-700 mt-0.5">돌봄/방문종료</p>
              </div>
            </div>
          </div>

          {/* Member name pills per stage */}
          <div className="space-y-2 pt-3 border-t border-slate-200 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-600 w-20 shrink-0">
                정착 완료:
              </span>
              {newcomerAnalysis.settled.length === 0 ? (
                <span className="text-slate-400">없음</span>
              ) : (
                newcomerAnalysis.settled.map((m) => (
                  <span
                    key={m.id}
                    className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 font-semibold text-teal-900"
                  >
                    {m.name}
                  </span>
                ))
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-600 w-20 shrink-0">
                양육 진행중:
              </span>
              {newcomerAnalysis.inProgress.length === 0 ? (
                <span className="text-slate-400">없음</span>
              ) : (
                newcomerAnalysis.inProgress.map((m) => (
                  <span
                    key={m.id}
                    className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 font-semibold text-sky-900"
                  >
                    {m.name}
                  </span>
                ))
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-600 w-20 shrink-0">
                보류·미정착:
              </span>
              {newcomerAnalysis.pausedOrUnsettled.length === 0 ? (
                <span className="text-slate-400">없음</span>
              ) : (
                newcomerAnalysis.pausedOrUnsettled.map((m) => (
                  <span
                    key={m.id}
                    className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 font-semibold text-amber-900"
                  >
                    {m.name}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 5. Member-by-member Period Attendance Table */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden print:break-before-page">
        <div className="px-5 py-4 print:px-3 print:py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base print:text-xs font-extrabold text-slate-900">
              성도별 {selectedYear}년 {periodMeta.shortLabel} 출석 집계표
            </h2>
            <p className="text-xs print:text-[10px] text-slate-500 mt-0.5">
              현역 성도 {memberAttendanceRows.length}명 표시 · 총{" "}
              {annualKpi.totalSundays}{secondaryOn
                ? tx("주 기준 개인별 주일 오전·오후 출석 횟수 및")
                : "주 기준 개인별 주일 오전 출석 횟수 및"}{" "}
              {periodMeta.shortLabel} 출석률
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className={UI_TABLE_CTRL_SELECT}
            >
              <option value="all">{tx("목장 필터: 전체 (")}{activeMembers.length}명)</option>
              {cellGroups.map((cg) => (
                <option key={cg.id} value={cg.id}>
                  {cg.name}
                </option>
              ))}
              <option value="newcomer">새가족 (진행중)</option>
            </select>

            <div className={UI_TABLE_SEGMENT_GROUP}>
              <button
                type="button"
                onClick={() => setSortKey("rate_desc")}
                className={`${UI_TABLE_SEGMENT_ITEM} ${
                  sortKey === "rate_desc"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ArrowUpDown className={UI_TOOLBAR_ICON} />
                출석률 높은순
              </button>
              <button
                type="button"
                onClick={() => setSortKey("rate_asc")}
                className={`${UI_TABLE_SEGMENT_ITEM} ${
                  sortKey === "rate_asc"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                출석률 낮은순
              </button>
              <button
                type="button"
                onClick={() => setSortKey("name_asc")}
                className={`${UI_TABLE_SEGMENT_ITEM} ${
                  sortKey === "name_asc"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                이름순
              </button>
            </div>
          </div>
        </div>

        {/* 모바일(md 미만): 성도별 2줄 카드 (1줄 이름·직분·목장 + 출석률 / 2줄 오전·오후 출석) */}
        <ul className="md:hidden print:hidden divide-y divide-slate-200 tabular-nums">
          {memberAttendanceRows.length === 0 ? (
            <li className="py-10 text-center text-sm text-slate-400">
              조건에 해당하는 성도가 없습니다.
            </li>
          ) : (
            memberAttendanceRows.map((row) => {
              const style = getSafeCellGroupStyle(row.groupColor);
              return (
                <li key={row.member.id} className="px-4 py-2.5 space-y-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-extrabold text-sm text-slate-900 whitespace-nowrap">
                      {row.member.name}
                    </span>
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {row.member.role}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[12px] font-semibold whitespace-nowrap min-w-0 truncate ${style.bg} ${style.text} ${style.border}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`}
                      />
                      {row.groupName}
                    </span>
                    <span
                      className={`ml-auto shrink-0 font-extrabold text-sm ${
                        row.rate >= 80
                          ? "text-emerald-700"
                          : row.rate >= 50
                          ? "text-slate-800"
                          : "text-amber-700"
                      }`}
                    >
                      {row.rate}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-2.5 text-xs text-slate-500">
                    <span className="whitespace-nowrap">
                      주일 오전{" "}
                      <strong className="text-slate-900">
                        {row.morningCount.toLocaleString("ko-KR")}회
                      </strong>{" "}
                      / {row.totalSundays}주
                    </span>
                    {secondaryOn && <span className="text-slate-300">·</span>}
                    {secondaryOn && (
                      <span className="whitespace-nowrap">
                        {tx("오후예배")}{" "}
                        <strong className="text-slate-700">
                          {row.afternoonCount.toLocaleString("ko-KR")}회
                        </strong>
                      </span>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="hidden md:block print:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr>
                <th className="py-3 px-4">성도명 / 직분</th>
                <th className="py-3 px-3">{tx("소속 목장")}</th>
                <th className="py-3 px-3 text-right">주일 오전 출석</th>
                {secondaryOn && (
                  <th className="py-3 px-3 text-right">{tx("오후예배 출석")}</th>
                )}
                <th className="py-3 px-4 text-right w-56">
                  {periodMode === "annual" ? "연간" : periodMeta.shortLabel} 오전 출석률
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {memberAttendanceRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={secondaryOn ? 5 : 4}
                    className="py-10 text-center text-sm text-slate-400"
                  >
                    조건에 해당하는 성도가 없습니다.
                  </td>
                </tr>
              ) : (
                memberAttendanceRows.map((row) => {
                  const style = getSafeCellGroupStyle(row.groupColor);
                  return (
                    <tr key={row.member.id}>
                      <td className="py-2.5 px-4">
                        <span className="font-extrabold text-slate-900">
                          {row.member.name}
                        </span>
                        <span className="ml-1.5 text-xs text-slate-500">
                          {row.member.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${style.dot}`}
                          />
                          {row.groupName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {row.morningCount.toLocaleString("ko-KR")}회
                        <span className="ml-1 text-xs font-normal text-slate-400">
                          / {row.totalSundays}주
                        </span>
                      </td>
                      {secondaryOn && (
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                          {row.afternoonCount.toLocaleString("ko-KR")}회
                        </td>
                      )}
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-end gap-2.5">
                          <div className="hidden sm:block w-28 h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.rate >= 80
                                  ? "bg-emerald-500"
                                  : row.rate >= 50
                                  ? "bg-sky-500"
                                  : "bg-amber-500"
                              }`}
                              style={{ width: `${Math.min(100, row.rate)}%` }}
                            />
                          </div>
                          <span
                            className={`w-14 text-right font-extrabold ${
                              row.rate >= 80
                                ? "text-emerald-700"
                                : row.rate >= 50
                                ? "text-slate-800"
                                : "text-amber-700"
                            }`}
                          >
                            {row.rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
