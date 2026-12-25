"use client";

import { isCellRosterMember } from "@/modules/groups/roster";
import React, { useMemo, useState } from "react";
import { BarChart3, Wallet, Landmark, Table2 } from "lucide-react";
import {
  useChurchStore,
  formatKRW,
  formatShortDate,
  getAfternoonDateSummary,
  getOfferingCategoryKind,
  getOperatingBalanceInfo,
  getTodayISO,
  isBuildingFundAccount,
  isEligibleForAttendance,
} from "@/lib/mock-store";
import {
  defaultChurchSunday,
  getChurchWeek,
  getFinanceWeekBasis,
  isInChurchWeek,
  recentChurchSundays,
  WEEK_BASIS_LABELS,
} from "@/lib/church-week";
import { countVisitors } from "@/modules/attendance/visitors";
import { getSafeCellGroupStyle, isNewcomerTeamGroup } from "@/modules/groups";
import { getYearBudget } from "@/modules/settings/year-budgets";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

interface WeeklyPoint {
  date: string;
  shortLabel: string;
  /** 성도 + 방문자 (오후도 같음) */
  morningCount: number;
  /** null = 오후예배 없음(휴회) → 꺾은선 점·평균에서 제외 */
  afternoonCount: number | null;
  afternoonTitle: string;
  /** 오전·오후 인원에 들어간 방문자 */
  morningVisitors: number;
  afternoonVisitors: number;
}

interface WeeklyOfferingPoint {
  date: string;
  shortLabel: string;
  /** 주간 기간 `12.07~12.13` */
  rangeLabel: string;
  /** `월요일~주일` · `주일~토요일` (교회 설정) */
  daysLabel: string;
  donationAmount: number;
  nonDonationAmount: number;
  totalAmount: number;
  count: number;
}

function formatCompactMan(amount: number): string {
  if (amount <= 0) return "0";
  if (amount >= 100000000) {
    const eok = Math.round((amount / 100000000) * 10) / 10;
    return `${eok}억`;
  }
  if (amount >= 10000) {
    const man = Math.round(amount / 10000);
    return `${man.toLocaleString("ko-KR")}만`;
  }
  return `${Math.round(amount / 1000)}천`;
}

export function DashboardCharts() {
  const tx = useLabelText();
  const { secondaryOn } = useServiceOptions();
  const {
    members,
    cellGroups,
    programs,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    offerings,
    expenses,
    settings,
  } = useChurchStore();

  // Left card: [주일 | 목장별]
  const [leftTab, setLeftTab] = useState<"sunday" | "groups">("sunday");
  const [hoveredWeekIdx, setHoveredWeekIdx] = useState<number | null>(null);

  // Right card: [교회 재정 | 최근 헌금] — 처음엔 교회 재정
  const [rightTab, setRightTab] = useState<"offerings" | "finance">(
    "finance"
  );
  const [showOfferingTable, setShowOfferingTable] = useState(false);
  const [hoveredOfferingIdx, setHoveredOfferingIdx] = useState<number | null>(
    null
  );

  const eligibleIds = useMemo(
    () =>
      new Set(
        members
          .filter((m) => isEligibleForAttendance(m.status))
          .map((m) => m.id)
      ),
    [members]
  );

  // Left Tab 1: 최근 8주 주일 오전(막대) + 오후예배(꺾은선) 복합 차트
  const weeklyPoints = useMemo<WeeklyPoint[]>(() => {
    // 새 주일에 아직 체크한 사람이 없으면 지난 주일까지만 표시
    const sortedMorning = sundayMorningAttendance
      .filter((r) => r.memberIds.length > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    const sliced = sortedMorning.slice(-8);

    return sliced.map((rec) => {
      const morningVisitors = countVisitors(attendanceVisitors, rec.date, "morning");
      const morningCount =
        rec.memberIds.filter((id) => eligibleIds.has(id)).length + morningVisitors;

      // 성도 ID 중복 제거 기준 오후예배·양육과정 통합 집계 (대시보드 KPI와 100% 일치)
      const afternoonSummary = getAfternoonDateSummary(
        rec.date,
        afternoonSessions,
        programs,
        eligibleIds,
        tx,
        countVisitors(attendanceVisitors, rec.date, "afternoon")
      );

      return {
        date: rec.date,
        shortLabel: formatShortDate(rec.date),
        morningCount,
        // 보조 예배를 쓰지 않는 교회는 선·점 없이 오전만 표시
        afternoonCount:
          !secondaryOn || afternoonSummary.mode === "off" ? null : afternoonSummary.count,
        afternoonTitle:
          afternoonSummary.mode === "off"
            ? `${tx("오후예배: 없음")}${afternoonSummary.offReason ? ` (${afternoonSummary.offReason})` : ""}`
            : afternoonSummary.label,
        morningVisitors,
        afternoonVisitors: secondaryOn ? afternoonSummary.visitorCount : 0,
      };
    });
  }, [
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    programs,
    eligibleIds,
    tx,
    secondaryOn,
  ]);

  const latestPoint = weeklyPoints[weeklyPoints.length - 1] ?? null;

  const avgWeeklyMorning = useMemo(() => {
    if (weeklyPoints.length === 0) return 0;
    return Math.round(
      weeklyPoints.reduce((s, p) => s + p.morningCount, 0) / weeklyPoints.length
    );
  }, [weeklyPoints]);

  // 오후예배 없음 주일은 분모에서 제외 (8주 모두 없음이면 null → "-")
  const avgWeeklyAfternoon = useMemo(() => {
    if (weeklyPoints.length === 0) return 0;
    const counts = weeklyPoints.flatMap((p) =>
      p.afternoonCount === null ? [] : [p.afternoonCount]
    );
    if (counts.length === 0) return null;
    return Math.round(counts.reduce((s, c) => s + c, 0) / counts.length);
  }, [weeklyPoints]);

  const maxBarValue = useMemo(() => {
    const rawMax = weeklyPoints.reduce(
      (acc, p) => Math.max(acc, p.morningCount, p.afternoonCount ?? 0),
      1
    );
    return Math.max(5, Math.ceil((rawMax + 3) / 5) * 5);
  }, [weeklyPoints]);

  // Left Tab 2: 목장별 출석 현황 (목장 컬러 반영)
  const latestMorning = useMemo(() => {
    return sundayMorningAttendance
      .filter((r) => r.memberIds.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
  }, [sundayMorningAttendance]);

  const latestPresentSet = useMemo(
    () => new Set(latestMorning?.memberIds ?? []),
    [latestMorning]
  );

  const cellGroupStats = useMemo(() => {
    return cellGroups.map((cg) => {
      const groupMembers = members.filter((m) =>
        isCellRosterMember(m, cg.id, settings)
      );
      const presentCount = groupMembers.filter((m) =>
        latestPresentSet.has(m.id)
      ).length;
      const total = groupMembers.length;
      const pct = total > 0 ? Math.round((presentCount / total) * 100) : 0;
      return {
        group: cg,
        presentCount,
        total,
        pct,
        style: getSafeCellGroupStyle(cg.color),
      };
    });
  }, [cellGroups, members, latestPresentSet, settings]);

  const weekBasis = getFinanceWeekBasis(settings);

  // Right Tab 1: 최근 8주 헌금 (헌금 vs 헌금 외 수입 구분)
  //  - 오늘 이하 가장 최근 주일부터 과거로 연속 8개 주일(7일 간격)을 고정 생성
  //  - 각 막대 = 그 주일의 주간(교회 설정의 재정 주간 기준, 연·월·일 비교) 사이 헌금 + 헌금 외 수입 → 과거 연도 날짜가 섞이지 않음
  const weeklyOfferings = useMemo<WeeklyOfferingPoint[]>(() => {
    const sundays = recentChurchSundays(getTodayISO(), 8);
    return sundays.map((d) => {
      const wk = getChurchWeek(d, weekBasis);
      const recs = offerings.filter((o) => isInChurchWeek(o.date, wk));
      let donationAmount = 0;
      let nonDonationAmount = 0;
      for (const r of recs) {
        const cat = settings.offeringCategories.find(
          (c) => c.id === r.categoryId || c.name === r.categoryName
        );
        const kind = getOfferingCategoryKind(
          cat ?? { id: r.categoryId, name: r.categoryName }
        );
        if (kind === "non_donation") {
          nonDonationAmount += r.amount;
        } else {
          donationAmount += r.amount;
        }
      }
      return {
        date: d,
        shortLabel: formatShortDate(d),
        rangeLabel: wk.shortRange,
        daysLabel: wk.daysLabel,
        donationAmount,
        nonDonationAmount,
        totalAmount: donationAmount + nonDonationAmount,
        count: recs.length,
      };
    });
  }, [offerings, settings.offeringCategories, weekBasis]);

  const latestOfferingWeek =
    weeklyOfferings[weeklyOfferings.length - 1] ?? null;

  // 8주 평균: 연속 8주 중 수입이 입력된 주만 평균 (아직 입력 전인 이번 주 0원 등으로 평균이 낮아지지 않게)
  const { avgOffering, avgOfferingWeeks } = useMemo(() => {
    const entered = weeklyOfferings.filter((p) => p.totalAmount > 0);
    if (entered.length === 0) return { avgOffering: 0, avgOfferingWeeks: 0 };
    return {
      avgOffering: Math.round(
        entered.reduce((s, p) => s + p.totalAmount, 0) / entered.length
      ),
      avgOfferingWeeks: entered.length,
    };
  }, [weeklyOfferings]);

  const maxOfferingAmount = useMemo(() => {
    const rawMax = weeklyOfferings.reduce(
      (acc, p) => Math.max(acc, p.totalAmount),
      100000
    );
    return Math.ceil((rawMax * 1.15) / 500000) * 500000;
  }, [weeklyOfferings]);

  // Right Tab 2: 교회 재정 요약 (주통장 단독 기준)
  const churchFinanceSummary = useMemo(() => {
    const buildingIds = new Set(
      settings.bankAccounts
        .filter((a) => isBuildingFundAccount(a))
        .map((a) => a.id)
    );
    const opOfferings = offerings.filter((o) => !buildingIds.has(o.accountId));
    const opExpenses = expenses.filter((e) => !buildingIds.has(e.accountId));

    // 주간 = 오늘 이하 가장 최근 주일의 주간 — 2026-12-18(금) → 12.07~12.13 (주일~토요일 교회는 12.13~12.19)
    const anchorSunday = defaultChurchSunday(getTodayISO());
    const wk = getChurchWeek(anchorSunday, weekBasis);
    const weekRange = { startISO: wk.startISO, endISO: wk.endISO, shortRange: wk.shortRange };

    const lastWeekIncome = opOfferings
      .filter(
        (o) => o.date >= weekRange.startISO && o.date <= weekRange.endISO
      )
      .reduce((s, o) => s + o.amount, 0);
    const lastWeekExpense = opExpenses
      .filter(
        (e) => e.date >= weekRange.startISO && e.date <= weekRange.endISO
      )
      .reduce((s, e) => s + e.amount, 0);
    const lastWeekNet = lastWeekIncome - lastWeekExpense;

    const currentYearMonth = anchorSunday.slice(0, 7); // YYYY-MM
    const currentYear = anchorSunday.slice(0, 4); // YYYY
    const monthLabel = `${Number(anchorSunday.slice(5, 7))}월`;

    const monthIncome = opOfferings
      .filter((o) => o.date.startsWith(currentYearMonth))
      .reduce((s, o) => s + o.amount, 0);
    const monthExpense = opExpenses
      .filter((e) => e.date.startsWith(currentYearMonth))
      .reduce((s, e) => s + e.amount, 0);

    const { primaryAccount, operatingBalance } = getOperatingBalanceInfo(
      settings.bankAccounts,
      offerings,
      expenses,
      settings.yearlyOpeningBalances
    );

    const annualExpenseBudget = settings.expenseCategories.reduce(
      (s, c) =>
        s + getYearBudget(settings, "expense", c, Number(currentYear)),
      0
    );
    const annualExpenseActual = opExpenses
      .filter((e) => e.date.startsWith(`${currentYear}-`))
      .reduce((s, e) => s + e.amount, 0);
    const budgetExecRate =
      annualExpenseBudget > 0
        ? Math.round((annualExpenseActual / annualExpenseBudget) * 1000) / 10
        : 0;

    return {
      weekRangeLabel: weekRange.shortRange,
      lastWeekIncome,
      lastWeekExpense,
      lastWeekNet,
      monthLabel,
      monthIncome,
      monthExpense,
      primaryAccountName: primaryAccount?.account.name ?? "주통장",
      operatingBalance,
      currentYear,
      annualExpenseBudget,
      annualExpenseActual,
      budgetExecRate,
    };
  }, [
    settings,
    settings.bankAccounts,
    settings.expenseCategories,
    offerings,
    expenses,
  ]);

  // SVG polyline points for afternoon line overlay (viewBox 0..1000 x 0..200)
  const afternoonSvgPoints = useMemo(() => {
    const n = weeklyPoints.length;
    if (n === 0) return "";
    return weeklyPoints
      .flatMap((pt, idx) => {
        if (pt.afternoonCount === null) return []; // 휴회 주일은 건너뛰고 앞뒤 주일을 이음
        const x = ((idx + 0.5) / n) * 1000;
        const yPct = Math.min(
          96,
          Math.max(4, (pt.afternoonCount / maxBarValue) * 100)
        );
        const y = 200 - (yPct / 100) * 200;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [weeklyPoints, maxBarValue]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
      {/* ===== 왼쪽 카드 (50%): 최근 주일 출석 추이 [주일 | 목장별] ===== */}
      <section className="h-full lg:h-[492px] bg-white rounded-2xl border border-slate-300 shadow-sm p-5 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300 shrink-0 min-h-[48px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-slate-900 truncate">
              최근 주일 출석 추이
            </h2>
          </div>

          {/* [주일 | 목장별] 전환 단추 */}
          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 shrink-0">
            {(
              [
                { id: "sunday", label: "주일" },
                { id: "groups", label: tx("목장별") },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeftTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  leftTab === tab.id
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {leftTab === "sunday" ? (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
            {/* 오른쪽 '최근 헌금' 파스텔 바의 쌍둥이: 연한 스카이/블루 1줄 파스텔 요약 바 */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50/80 border border-sky-200 px-3.5 py-2 shrink-0 min-h-[44px]">
              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-semibold">
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-3 h-3 rounded-xs bg-blue-500 inline-block shrink-0" />
                  주일 오전{" "}
                  <strong className="text-blue-700 font-extrabold tabular-nums">
                    {latestPoint?.morningCount ?? 0}명
                  </strong>
                </span>
                {secondaryOn && <span className="text-slate-300">·</span>}
                {secondaryOn && (
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <span className="relative inline-flex items-center w-5 h-3 shrink-0">
                      <span className="w-full h-0.5 bg-orange-500 block" />
                      <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-orange-500 absolute left-1/2 -translate-x-1/2" />
                    </span>
                    {tx("오후예배")}{" "}
                    <strong className="text-orange-600 font-extrabold tabular-nums">
                      {latestPoint?.afternoonCount === null
                        ? "없음"
                        : `${latestPoint?.afternoonCount ?? 0}명`}
                    </strong>
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-600 tabular-nums">
                8주 평균{" "}
                <strong className="font-bold text-sky-900">
                  오전 {avgWeeklyMorning}
                  {secondaryOn ? (
                    <>
                      {tx("명 · 오후")}{" "}
                      {avgWeeklyAfternoon === null ? "-" : `${avgWeeklyAfternoon}명`}
                    </>
                  ) : (
                    "명"
                  )}
                </strong>
              </div>
            </div>

            {/* 주일: 막대(오전) + 꺾은선(오후) 복합(Combo) 차트 (오른쪽 그래프와 동일한 h-40 시작선) */}
            <div className="relative pt-5 pb-0.5 flex-1 min-h-0 flex flex-col justify-end">
              <div className="relative h-40 flex items-end px-1 border-b border-slate-300">
              {/* 수평 가이드선 */}
              {[25, 50, 75, 100].map((pct) => (
                <div
                  key={pct}
                  className="absolute inset-x-0 border-t border-slate-200/80 pointer-events-none"
                  style={{ bottom: `${pct}%` }}
                />
              ))}

              {/* 오전 막대 레이어 */}
              <div className="relative z-10 w-full h-full flex items-end">
                {weeklyPoints.map((pt, idx) => {
                  const morningH = Math.max(
                    5,
                    Math.round((pt.morningCount / maxBarValue) * 100)
                  );
                  const afternoonPct = Math.min(
                    96,
                    Math.max(4, ((pt.afternoonCount ?? 0) / maxBarValue) * 100)
                  );
                  const isHovered = hoveredWeekIdx === idx;
                  const isLatest =
                    hoveredWeekIdx === null && idx === weeklyPoints.length - 1;

                  // Tooltip horizontal clamping near edges
                  const tooltipPosClass =
                    idx === 0
                      ? "left-1"
                      : idx >= weeklyPoints.length - 2
                      ? "right-1"
                      : "left-1/2 -translate-x-1/2";

                  return (
                    <div
                      key={pt.date}
                      onMouseEnter={() => setHoveredWeekIdx(idx)}
                      onMouseLeave={() => setHoveredWeekIdx(null)}
                      onClick={() =>
                        setHoveredWeekIdx((prev) => (prev === idx ? null : idx))
                      }
                      className="relative flex-1 h-full flex items-end justify-center cursor-pointer group"
                    >
                      {/* 흰색 플로팅 툴팁 박스 */}
                      {isHovered && (
                        <div
                          className={`absolute -top-24 ${tooltipPosClass} z-30 w-48 rounded-xl bg-white border border-slate-300 p-2.5 text-xs shadow-lg pointer-events-none text-left space-y-1`}
                        >
                          <p className="font-extrabold text-slate-900">
                            {pt.shortLabel} 주일
                          </p>
                          <div className="flex items-center justify-between font-semibold">
                            <span className="inline-flex items-center gap-1 text-blue-700">
                              <span className="w-2 h-2 rounded-full bg-blue-600" />
                              오전 {pt.morningCount}명
                            </span>
                            {pt.afternoonCount !== null && (
                              <span className="inline-flex items-center gap-1 text-orange-600">
                                <span className="w-2 h-2 rounded-full bg-orange-500" />
                                {tx("오후 ")}{pt.afternoonCount}명
                              </span>
                            )}
                          </div>
                          {pt.morningVisitors + pt.afternoonVisitors > 0 && (
                            <p className="text-[12px] text-slate-500">
                              방문자 포함: 오전 {pt.morningVisitors}명
                              {secondaryOn &&
                                pt.afternoonCount !== null &&
                                ` · ${tx("오후")} ${pt.afternoonVisitors}명`}
                            </p>
                          )}
                          {secondaryOn && (
                            <p className="text-[12px] text-slate-500 truncate pt-0.5 border-t border-slate-200">
                              {pt.afternoonTitle}
                            </p>
                          )}
                        </div>
                      )}

                      {/* 주일 오전 둥근 세로 막대 (연파랑 -> 호버/최신 진파랑) */}
                      <div
                        className={`bar-grow-y w-6 sm:w-8 rounded-t-xl transition-colors duration-200 ${
                          isHovered
                            ? "bg-blue-600 shadow-sm"
                            : isLatest
                            ? "bg-blue-500"
                            : "bg-blue-300/80 group-hover:bg-blue-500"
                        }`}
                        style={{ height: `${morningH}%`, ["--bar-i" as string]: idx }}
                      />

                      {/* 오후예배 원형 포인트 (흰 바탕 + 주황 테두리) · 휴회 주일은 없음 */}
                      {pt.afternoonCount !== null && (
                        <span
                          className={`absolute z-20 rounded-full bg-white border-2 border-orange-500 shadow-2xs transition-transform pointer-events-none ${
                            isHovered ? "w-3.5 h-3.5 scale-110" : "w-3 h-3"
                          }`}
                          style={{
                            bottom: `calc(${afternoonPct}% - 6px)`,
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 오후예배 주황색 꺾은선 SVG 오버레이 */}
              {secondaryOn && weeklyPoints.length > 1 && (
                <svg
                  viewBox="0 0 1000 200"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full z-15 pointer-events-none overflow-visible"
                >
                  <polyline
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    points={afternoonSvgPoints}
                  />
                </svg>
              )}
            </div>

            {/* 하단 주차 라벨 */}
            <div className="flex items-center px-1 mt-2">
              {weeklyPoints.map((pt, idx) => {
                const isFocused =
                  hoveredWeekIdx === idx ||
                  (hoveredWeekIdx === null && idx === weeklyPoints.length - 1);
                return (
                  <div
                    key={pt.date}
                    className={`flex-1 text-center text-xs tabular-nums truncate ${
                      isFocused
                        ? "font-bold text-blue-700"
                        : "font-medium text-slate-500"
                    }`}
                  >
                    {pt.shortLabel}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        ) : (
          /* 목장별: 목장 컬러 반영 가로 출석 현황 */
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-50/80 border border-sky-200 px-3.5 py-2 shrink-0 min-h-[44px] text-xs">
              <span className="font-bold text-sky-900">
                {latestMorning
                  ? `${formatShortDate(latestMorning.date)}${tx(" 주일 목장별 출석 현황")}`
                  : tx("목장별 출석 현황")}
              </span>
              <span className="font-semibold text-slate-600 tabular-nums">
                총 {cellGroupStats.length}{tx("개 목장")}
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 py-0.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
                {cellGroupStats.map(
                  ({ group, presentCount, total, pct, style }, gi) => (
                    <div
                      key={group.id}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/60 px-2.5 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1.5 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`}
                          />
                          <span className="font-bold text-slate-900 truncate">
                            {group.name}
                          </span>
                          {group.leaderName && (
                            <span className="text-[11px] text-slate-400 truncate">
                              {group.leaderName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0 font-semibold tabular-nums text-[11.5px]">
                          <span className="text-slate-800">
                            {presentCount}/{total}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              pct >= 80
                                ? "text-emerald-700 font-bold"
                                : pct >= 50
                                ? "text-slate-700"
                                : "text-amber-700 font-bold"
                            }
                          >
                            {pct}%
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`bar-grow-x h-full rounded-full ${style.bar}`}
                          style={{ width: `${pct}%`, ["--bar-i" as string]: gi }}
                        />
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ===== 오른쪽 카드 (50%): [교회 재정 | 최근 헌금] ===== */}
      <section className="h-full lg:h-[492px] bg-white rounded-2xl border border-slate-300 shadow-sm p-5 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300 shrink-0 min-h-[48px]">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-300">
            <button
              type="button"
              onClick={() => setRightTab("finance")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                rightTab === "finance"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Landmark className="w-3.5 h-3.5 text-emerald-600" />
              교회 재정
            </button>
            <button
              type="button"
              onClick={() => setRightTab("offerings")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                rightTab === "offerings"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Wallet className="w-3.5 h-3.5 text-teal-600" />
              최근 헌금
            </button>
          </div>

          {rightTab === "offerings" && (
            <button
              type="button"
              onClick={() => setShowOfferingTable((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                showOfferingTable
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              {showOfferingTable ? "그래프 보기" : "표로 보기"}
            </button>
          )}
        </div>

        {rightTab === "offerings" ? (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
            {/* 상단: 이번 주 합계 & 8주 평균 나란히 (왼쪽 파스텔 요약 바와 동일한 높이) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50/60 border border-teal-200/80 px-3.5 py-2 shrink-0 min-h-[44px]">
              <div>
                <span className="text-xs font-semibold text-teal-800 mr-1.5">
                  {latestOfferingWeek ? `${latestOfferingWeek.shortLabel} 주간` : "최근 주간"}
                </span>
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatKRW(latestOfferingWeek?.totalAmount ?? 0)}
                </span>
              </div>
              <div className="text-xs text-slate-600">
                <span
                  title={`최근 연속 8주(${WEEK_BASIS_LABELS[weekBasis]}) 중 수입이 입력된 ${avgOfferingWeeks}주 평균`}
                >
                  8주 평균
                  {avgOfferingWeeks > 0 && avgOfferingWeeks < 8
                    ? ` (입력 ${avgOfferingWeeks}주)`
                    : ""}{" "}
                </span>
                <strong className="font-bold text-teal-800 tabular-nums">
                  {formatKRW(avgOffering)}
                </strong>
              </div>
            </div>

            {showOfferingTable ? (
              /* 표로 보기 */
              <div className="flex-1 min-h-0 overflow-y-auto border border-slate-300 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="py-2 px-3">주일</th>
                      <th className="py-2 px-2 text-right">헌금</th>
                      <th className="py-2 px-2 text-right">헌금 외</th>
                      <th className="py-2 px-3 text-right">합계</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 tabular-nums">
                    {[...weeklyOfferings].reverse().map((pt) => (
                      <tr key={pt.date} title={`${pt.rangeLabel} (${pt.daysLabel})`}>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {pt.shortLabel}{" "}
                          <span className="text-slate-400 font-normal">
                            ({pt.count}건)
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700">
                          {formatKRW(pt.donationAmount)}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-500">
                          {pt.nonDonationAmount > 0
                            ? formatKRW(pt.nonDonationAmount)
                            : "-"}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-teal-800">
                          {formatKRW(pt.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              /* 막대그래프 + 상단 약식 금액 + 흰색 플로팅 툴팁 */
              <div className="relative pt-5 pb-0.5 flex-1 min-h-0 flex flex-col justify-end">
                <div className="relative h-40 flex items-end gap-1.5 px-1 border-b border-slate-300">
                  {[33, 66, 100].map((pct) => (
                    <div
                      key={pct}
                      className="absolute inset-x-0 border-t border-slate-200/80 pointer-events-none"
                      style={{ bottom: `${pct}%` }}
                    />
                  ))}

                  {weeklyOfferings.map((pt, idx) => {
                    const barH =
                      pt.totalAmount > 0
                        ? Math.max(
                            8,
                            Math.min(
                              94,
                              Math.round(
                                (pt.totalAmount / maxOfferingAmount) * 100
                              )
                            )
                          )
                        : 3;
                    const isHovered = hoveredOfferingIdx === idx;
                    const isLatest =
                      hoveredOfferingIdx === null &&
                      idx === weeklyOfferings.length - 1;
                    const tooltipPosClass =
                      idx <= 1
                        ? "left-0"
                        : idx >= weeklyOfferings.length - 2
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2";

                    return (
                      <div
                        key={pt.date}
                        onMouseEnter={() => setHoveredOfferingIdx(idx)}
                        onMouseLeave={() => setHoveredOfferingIdx(null)}
                        onClick={() =>
                          setHoveredOfferingIdx((prev) =>
                            prev === idx ? null : idx
                          )
                        }
                        className="relative flex-1 h-full flex flex-col items-center justify-end cursor-pointer group"
                      >
                        {/* 흰색 플로팅 툴팁 */}
                        {isHovered && (
                          <div
                            className={`absolute -top-32 ${tooltipPosClass} z-30 w-52 rounded-xl bg-white border border-slate-300 p-3 text-xs shadow-lg pointer-events-none text-left space-y-1`}
                          >
                            <p className="font-extrabold text-slate-900">
                              {pt.shortLabel} 주일 · {pt.count}건
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              기간 {pt.rangeLabel} ({pt.daysLabel})
                            </p>
                            <div className="flex items-center justify-between text-slate-600 tabular-nums">
                              <span>헌금</span>
                              <span className="font-semibold text-slate-800">
                                {formatKRW(pt.donationAmount)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-slate-500 tabular-nums">
                              <span>헌금 외 수입</span>
                              <span>{formatKRW(pt.nonDonationAmount)}</span>
                            </div>
                            <div className="pt-1 border-t border-slate-200 flex items-center justify-between font-extrabold text-teal-800 tabular-nums">
                              <span>합계</span>
                              <span>{formatKRW(pt.totalAmount)}</span>
                            </div>
                          </div>
                        )}

                        {/* 막대 위 약식 금액 (예: 4만, 125만) */}
                        <span
                          className={`text-[11px] tabular-nums mb-1 leading-none ${
                            isHovered || isLatest
                              ? "font-extrabold text-teal-800"
                              : "font-semibold text-slate-500"
                          }`}
                        >
                          {formatCompactMan(pt.totalAmount)}
                        </span>

                        <div
                          className={`bar-grow-y w-4 sm:w-5 rounded-t-lg transition-colors duration-200 ${
                            pt.totalAmount === 0
                              ? "bg-slate-200"
                              : isHovered
                              ? "bg-teal-700 shadow-sm"
                              : isLatest
                              ? "bg-teal-600"
                              : "bg-teal-400/85 group-hover:bg-teal-600"
                          }`}
                          style={{ height: `${barH}%`, ["--bar-i" as string]: idx }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 px-1 mt-2">
                  {weeklyOfferings.map((pt, idx) => {
                    const isFocused =
                      hoveredOfferingIdx === idx ||
                      (hoveredOfferingIdx === null &&
                        idx === weeklyOfferings.length - 1);
                    return (
                      <div
                        key={pt.date}
                        className={`flex-1 text-center text-[12px] tabular-nums truncate ${
                          isFocused
                            ? "font-bold text-teal-800"
                            : "font-medium text-slate-500"
                        }`}
                      >
                        {pt.shortLabel}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* 교회 재정 요약 (주통장 단독 기준) — 커진 카드 높이를 세 구역이 고르게 채움 */
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* 상단 2x2 지표 (남는 높이는 이 그리드가 가져감) */}
            <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2.5 text-xs">
              {/* 1) 주간 수입 */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 px-3 sm:px-4 py-3 flex flex-col justify-center gap-1.5 min-w-0">
                <span className="text-slate-500 font-semibold truncate shrink-0 leading-4">
                  주간 수입 ({churchFinanceSummary.weekRangeLabel})
                </span>
                <span className="text-lg xl:text-xl font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                  {formatKRW(churchFinanceSummary.lastWeekIncome)}
                </span>
              </div>

              {/* 2) 주간 지출 */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 px-3 sm:px-4 py-3 flex flex-col justify-center gap-1.5 min-w-0">
                <span className="text-slate-500 font-semibold truncate shrink-0 leading-4">주간 지출</span>
                <span className="text-lg xl:text-xl font-bold text-rose-700 tabular-nums whitespace-nowrap">
                  {formatKRW(churchFinanceSummary.lastWeekExpense)}
                </span>
              </div>

              {/* 3) 주간 수지 증감 */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 px-3 sm:px-4 py-3 flex flex-col justify-center gap-1.5 min-w-0">
                <span className="text-slate-500 font-semibold truncate shrink-0 leading-4">주간 수지 증감</span>
                <div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-base xl:text-lg font-bold tabular-nums border whitespace-nowrap ${
                      churchFinanceSummary.lastWeekNet >= 0
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-rose-50 text-rose-800 border-rose-200"
                    }`}
                  >
                    {churchFinanceSummary.lastWeekNet > 0 ? "+" : ""}
                    {formatKRW(churchFinanceSummary.lastWeekNet)}
                  </span>
                </div>
              </div>

              {/* 4) 이번 달 누적 수입 · 지출 */}
              <div className="rounded-xl border border-slate-300 bg-slate-50/60 px-3 sm:px-4 py-3 flex flex-col justify-center gap-1.5 min-w-0">
                <span className="text-slate-500 font-semibold truncate shrink-0 leading-4">
                  {churchFinanceSummary.monthLabel} 누적 (수입 · 지출)
                </span>
                <div className="space-y-1 text-[12px] sm:text-[13px] font-bold tabular-nums leading-tight">
                  <div className="flex items-center justify-between gap-2 text-emerald-800">
                    <span className="whitespace-nowrap shrink-0">수입</span>
                    <span className="whitespace-nowrap">{formatKRW(churchFinanceSummary.monthIncome)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-rose-700">
                    <span className="whitespace-nowrap shrink-0">지출</span>
                    <span className="whitespace-nowrap">{formatKRW(churchFinanceSummary.monthExpense)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5) 총계 (주통장 현재 잔액 강조, 건축기금 미합산) */}
            <div className="shrink-0 rounded-xl bg-emerald-50/50 border border-emerald-300/80 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <p className="text-sm font-bold text-emerald-950 truncate">
                  총계 · 주통장 현재 잔액
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {settings.bankAccounts.some((a) => isBuildingFundAccount(a))
                    ? "건축기금 통장 제외 운영 잔액"
                    : "운영 잔액"}
                </p>
              </div>
              <span className="text-xl xl:text-2xl font-bold text-emerald-800 tabular-nums shrink-0 whitespace-nowrap ml-auto">
                {formatKRW(churchFinanceSummary.operatingBalance)}
              </span>
            </div>

            {/* 6) 올해 지출 예산 집행률 (라운드 박스 + 누적 지출 / 연간 예산) */}
            <div className="shrink-0 rounded-xl bg-slate-50/80 border border-slate-200/80 px-4 py-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">
                  {churchFinanceSummary.currentYear}년 지출 예산 집행률
                </span>
                <span className="font-extrabold text-teal-800 tabular-nums">
                  {churchFinanceSummary.budgetExecRate}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    churchFinanceSummary.budgetExecRate >= 90
                      ? "bg-amber-500"
                      : "bg-teal-600"
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      churchFinanceSummary.budgetExecRate
                    )}%`,
                  }}
                />
              </div>
              <p className="text-xs text-slate-500 tabular-nums sm:truncate">
                올해 누적 지출 {formatKRW(churchFinanceSummary.annualExpenseActual)} / 연간 예산{" "}
                {churchFinanceSummary.annualExpenseBudget > 0
                  ? formatKRW(churchFinanceSummary.annualExpenseBudget)
                  : "미설정"}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
