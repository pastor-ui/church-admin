"use client";

import {
  getChurchWeek,
  getFinanceWeekBasis,
  isInChurchWeek,
  recentChurchSundays,
} from "@/lib/church-week";
import { EXEC_BADGE, EXEC_TEXT, formatExecRate, getExecStatus } from "@/modules/reports/budget-exec";
import React, { useMemo, useState } from "react";
import {
  BarChart3,
  PieChart,
  Table2,
  CalendarRange,
  ArrowRight,
  ChevronRight,
} from "lucide-react";
import {
  formatKRW,
  formatShortDate,
  getOfferingCategoryKind,
  getTodayISO,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { FinanceSummaryCard } from "./FinanceSummaryCard";
import { getYearBudget } from "@/modules/settings/year-budgets";
import {
  ExpenseGroupDetailModal,
  IncomeCategoryDetailModal,
  WeeklyFlowDetailModal,
} from "./FinanceOverviewDetailModals";

type OverviewDetail =
  | { type: "expenseGroup"; groupName: string }
  | { type: "income"; categoryId: string }
  | { type: "week"; sundayISO: string };

/** 클릭해 상세를 여는 카드 행 공통 효과 */
const CLICK_ROW = "cursor-pointer hover:bg-slate-50/90 transition-colors";

interface FinanceOverviewTabProps {
  onNavigateTab: (tab: "income" | "expenses") => void;
}

function calcPct(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

function formatCompactMan(amount: number): string {
  if (amount <= 0) return "0";
  if (amount >= 100000000) {
    return `${Math.round((amount / 100000000) * 10) / 10}억`;
  }
  if (amount >= 10000) {
    return `${Math.round(amount / 10000).toLocaleString("ko-KR")}만`;
  }
  return `${Math.round(amount / 1000)}천`;
}

const EXPENSE_GROUP_COLORS = [
  { bar: "bg-teal-600", dot: "bg-teal-600" },
  { bar: "bg-sky-500", dot: "bg-sky-500" },
  { bar: "bg-indigo-500", dot: "bg-indigo-500" },
  { bar: "bg-amber-500", dot: "bg-amber-500" },
  { bar: "bg-rose-500", dot: "bg-rose-500" },
  { bar: "bg-violet-500", dot: "bg-violet-500" },
  { bar: "bg-emerald-500", dot: "bg-emerald-500" },
  { bar: "bg-slate-600", dot: "bg-slate-600" },
];

export function FinanceOverviewTab({ onNavigateTab }: FinanceOverviewTabProps) {
  const { offerings, expenses, settings } =
    useChurchStore();

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    for (const o of offerings) {
      const y = Number(o.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) yrs.add(y);
    }
    for (const e of expenses) {
      const y = Number(e.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [offerings, expenses]);

  const [selectedYear, setSelectedYear] = useState<number>(
    () => availableYears[0] ?? new Date().getFullYear()
  );
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [budgetTableMode, setBudgetTableMode] = useState<"income" | "expense">(
    "income"
  );
  const [detail, setDetail] = useState<OverviewDetail | null>(null);
  const openBudgetRow = (id: string) =>
    setDetail(
      budgetTableMode === "income"
        ? { type: "income", categoryId: id }
        : { type: "expenseGroup", groupName: id }
    );

  const buildingIds = useMemo(
    () =>
      new Set(
        settings.bankAccounts
          .filter((a) => isBuildingFundAccount(a))
          .map((a) => a.id)
      ),
    [settings.bankAccounts]
  );

  const yearOfferings = useMemo(
    () =>
      offerings.filter(
        (o) =>
          o.date.startsWith(`${selectedYear}-`) && !buildingIds.has(o.accountId)
      ),
    [offerings, selectedYear, buildingIds]
  );

  const yearExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          e.date.startsWith(`${selectedYear}-`) && !buildingIds.has(e.accountId)
      ),
    [expenses, selectedYear, buildingIds]
  );

  // 기준 월 (해당 연도의 가장 최근 거래 월 또는 현재 월)
  const latestMonthInYear = useMemo(() => {
    let maxM = 0;
    for (const o of yearOfferings) {
      const m = Number(o.date.slice(5, 7));
      if (m > maxM) maxM = m;
    }
    for (const e of yearExpenses) {
      const m = Number(e.date.slice(5, 7));
      if (m > maxM) maxM = m;
    }
    return maxM || new Date().getMonth() + 1;
  }, [yearOfferings, yearExpenses]);

  // 1) 월별 수입 · 지출 추이 (1~12월)
  const monthlySeries = useMemo(() => {
    const rows: {
      month: number;
      income: number;
      expense: number;
      net: number;
    }[] = [];
    for (let m = 1; m <= 12; m += 1) {
      const prefix = `${selectedYear}-${String(m).padStart(2, "0")}`;
      const inc = yearOfferings
        .filter((o) => o.date.startsWith(prefix))
        .reduce((s, o) => s + o.amount, 0);
      const exp = yearExpenses
        .filter((e) => e.date.startsWith(prefix))
        .reduce((s, e) => s + e.amount, 0);
      rows.push({
        month: m,
        income: inc,
        expense: exp,
        net: inc - exp,
      });
    }
    return rows;
  }, [selectedYear, yearOfferings, yearExpenses]);

  const maxMonthlyAmount = useMemo(() => {
    const peak = Math.max(
      500000,
      ...monthlySeries.map((r) => Math.max(r.income, r.expense))
    );
    return Math.ceil((peak * 1.15) / 500000) * 500000;
  }, [monthlySeries]);

  // 2) 지출 대분류별 집행 비중 (금액 · 비중 · 예산 대비 집행률) — 설정의 대분류 순서 그대로
  const expenseComposition = useMemo(() => {
    const expGroupMap: Record<string, number> = {};
    const expBudgetMap: Record<string, number> = {};
    for (const cat of settings.expenseCategories) {
      if (!(cat.groupName in expGroupMap)) expGroupMap[cat.groupName] = 0;
      expBudgetMap[cat.groupName] =
        (expBudgetMap[cat.groupName] ?? 0) +
        getYearBudget(settings, "expense", cat, selectedYear);
    }
    for (const e of yearExpenses) {
      expGroupMap[e.groupName] = (expGroupMap[e.groupName] ?? 0) + e.amount;
    }
    const totalExpense = Object.values(expGroupMap).reduce((s, v) => s + v, 0);
    const totalBudget = Object.values(expBudgetMap).reduce((s, v) => s + v, 0);
    const expenseShares = Object.entries(expGroupMap)
      .map(([groupName, amount]) => {
        const budget = expBudgetMap[groupName] ?? 0;
        return {
          groupName,
          amount,
          budget,
          pct: calcPct(amount, totalExpense),
          budgetRate: calcPct(amount, budget),
        };
      })
      .filter((item) => item.amount > 0 || item.budget > 0);

    return {
      totalExpense,
      totalBudget,
      totalBudgetRate: calcPct(totalExpense, totalBudget),
      expenseShares,
    };
  }, [yearExpenses, settings, selectedYear]);

  // 3) 하단 예산 대비 실적 요약표 (수입 항목별 & 지출 대분류별 · 예산·실적 모두 0원인 빈 항목 자동 숨김)
  const monthPrefix = `${selectedYear}-${String(latestMonthInYear).padStart(
    2,
    "0"
  )}`;

  const incomeBudgetRows = useMemo(() => {
    return settings.offeringCategories
      .map((cat) => {
        const matched = yearOfferings.filter(
          (o) => o.categoryId === cat.id || o.categoryName === cat.name
        );
        const monthActual = matched
          .filter((o) => o.date.startsWith(monthPrefix))
          .reduce((s, o) => s + o.amount, 0);
        const ytdActual = matched.reduce((s, o) => s + o.amount, 0);
        const budget = getYearBudget(settings, "offering", cat, selectedYear);
        const kind = getOfferingCategoryKind(cat);
        return {
          id: cat.id,
          label: cat.name,
          isMisc: kind === "non_donation",
          budget,
          monthActual,
          ytdActual,
          rate: calcPct(ytdActual, budget),
        };
      })
      .filter((r) => r.budget > 0 || r.monthActual > 0 || r.ytdActual > 0);
  }, [settings, selectedYear, yearOfferings, monthPrefix]);

  const expenseGroupBudgetRows = useMemo(() => {
    const order: string[] = [];
    const budgetMap: Record<string, number> = {};
    for (const cat of settings.expenseCategories) {
      if (!order.includes(cat.groupName)) order.push(cat.groupName);
      budgetMap[cat.groupName] =
        (budgetMap[cat.groupName] ?? 0) +
        getYearBudget(settings, "expense", cat, selectedYear);
    }
    return order
      .map((groupName) => {
        const matched = yearExpenses.filter((e) => e.groupName === groupName);
        const monthActual = matched
          .filter((e) => e.date.startsWith(monthPrefix))
          .reduce((s, e) => s + e.amount, 0);
        const ytdActual = matched.reduce((s, e) => s + e.amount, 0);
        const budget = budgetMap[groupName] ?? 0;
        return {
          id: groupName,
          label: groupName,
          budget,
          monthActual,
          ytdActual,
          rate: calcPct(ytdActual, budget),
        };
      })
      .filter((r) => r.budget > 0 || r.monthActual > 0 || r.ytdActual > 0);
  }, [settings, selectedYear, yearExpenses, monthPrefix]);

  // 4) 최근 8주 주간 수입 · 지출 요약 — 교회 설정의 재정 주간 기준
  //    오늘 이하 가장 최근 주일부터 과거로 연속 8개 주일, 각 행 = 그 주일의 주간 시작일 <= date <= 끝날 (수입·지출 모두)
  const weekBasis = getFinanceWeekBasis(settings);
  const recentWeeklyFlow = useMemo(() => {
    const sundays = recentChurchSundays(getTodayISO(), 8).reverse(); // 최신순
    return sundays.map((sunISO) => {
      const wk = getChurchWeek(sunISO, weekBasis);
      const wkInc = offerings
        .filter((o) => !buildingIds.has(o.accountId) && isInChurchWeek(o.date, wk))
        .reduce((s, o) => s + o.amount, 0);
      const wkExp = expenses
        .filter((e) => !buildingIds.has(e.accountId) && isInChurchWeek(e.date, wk))
        .reduce((s, e) => s + e.amount, 0);
      return {
        sundayISO: sunISO,
        sundayLabel: `${formatShortDate(sunISO)} (주일)`,
        expRangeTooltip: `${wk.shortRange} (${wk.daysLabel}) 수입·지출`,
        income: wkInc,
        expense: wkExp,
        net: wkInc - wkExp,
      };
    });
  }, [offerings, expenses, buildingIds, weekBasis]);

  const activeBudgetRows =
    budgetTableMode === "income" ? incomeBudgetRows : expenseGroupBudgetRows;

  return (
    <div className="space-y-5">
      {/* 1. 상단 FinanceSummaryCard (입력 바로가기는 재정 관리 헤더 우측 버튼으로 이동) */}
      <FinanceSummaryCard showManageLink={false} />

      {/* 2. 중단 시각화 분석 (2열 균형 배치) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* 왼쪽: 월별 수입 · 지출 추이 비교 그래프 */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {selectedYear}년 월별 수입 · 지출 추이
                </h3>
                <p className="text-xs text-slate-500">
                  1~12월 주통장 운영 수입과 지출 흐름 비교
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                  수입
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-400 inline-block" />
                  지출
                </span>
              </div>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800 tabular-nums"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}년
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative pt-6 pb-0.5 flex-1 flex flex-col justify-end">
            <div className="relative h-52 grid grid-cols-12 gap-1.5 items-end px-1 border-b border-slate-300">
              {[33, 66, 100].map((pct) => (
                <div
                  key={pct}
                  className="absolute inset-x-0 border-t border-dashed border-slate-200 pointer-events-none"
                  style={{ bottom: `${pct}%` }}
                />
              ))}

              {monthlySeries.map((row, idx) => {
                const incPct =
                  row.income > 0
                    ? Math.max(
                        5,
                        Math.min(
                          86,
                          Math.round((row.income / maxMonthlyAmount) * 86)
                        )
                      )
                    : 0;
                const expPct =
                  row.expense > 0
                    ? Math.max(
                        5,
                        Math.min(
                          86,
                          Math.round((row.expense / maxMonthlyAmount) * 86)
                        )
                      )
                    : 0;
                const peakPct = Math.max(incPct, expPct);
                const isHovered = hoveredMonth === row.month;
                const hasData = row.income > 0 || row.expense > 0;
                const tooltipPos =
                  idx <= 1
                    ? "left-0"
                    : idx >= 9
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2";

                return (
                  <div
                    key={row.month}
                    onMouseEnter={() => setHoveredMonth(row.month)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="relative h-full flex items-end justify-center cursor-pointer"
                  >
                    {isHovered && hasData && (
                      <div
                        className={`absolute -top-24 ${tooltipPos} z-20 w-48 rounded-xl bg-white border border-slate-300 shadow-lg p-2.5 text-xs pointer-events-none space-y-1`}
                      >
                        <p className="font-extrabold text-slate-900 border-b border-slate-200 pb-1">
                          {selectedYear}년 {row.month}월
                        </p>
                        <div className="flex justify-between tabular-nums">
                          <span className="text-teal-700 font-semibold">
                            수입
                          </span>
                          <strong className="text-slate-900">
                            {formatKRW(row.income)}
                          </strong>
                        </div>
                        <div className="flex justify-between tabular-nums">
                          <span className="text-rose-600 font-semibold">
                            지출
                          </span>
                          <strong className="text-slate-900">
                            {formatKRW(row.expense)}
                          </strong>
                        </div>
                        <div className="flex justify-between tabular-nums pt-0.5 border-t border-slate-100 font-bold">
                          <span className="text-slate-600">수지</span>
                          <span
                            className={
                              row.net >= 0 ? "text-teal-700" : "text-rose-600"
                            }
                          >
                            {row.net > 0 ? "+" : ""}
                            {formatKRW(row.net)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* 각 월 실제 최대 막대 꼭대기 바로 위(5px 간격)에 자연스럽게 배치 */}
                    {hasData && (
                      <span
                        style={{ bottom: `calc(${peakPct}% + 5px)` }}
                        className={`absolute left-1/2 -translate-x-1/2 text-[10px] font-bold tabular-nums leading-none whitespace-nowrap pointer-events-none transition-colors ${
                          isHovered ? "text-slate-900" : "text-slate-500"
                        }`}
                      >
                        {formatCompactMan(Math.max(row.income, row.expense))}
                      </span>
                    )}

                    <div className="w-full h-full flex items-end justify-center gap-0.5">
                      <div
                        key={`inc-${selectedYear}`}
                        style={{ height: `${incPct}%`, ["--bar-i" as string]: idx }}
                        className={`bar-grow-y w-2.5 sm:w-3 rounded-t transition-colors ${
                          incPct === 0
                            ? "h-0.5 bg-slate-200"
                            : isHovered
                            ? "bg-teal-700"
                            : "bg-teal-500/85"
                        }`}
                      />
                      <div
                        key={`exp-${selectedYear}`}
                        style={{ height: `${expPct}%`, ["--bar-i" as string]: idx }}
                        className={`bar-grow-y w-2.5 sm:w-3 rounded-t transition-colors ${
                          expPct === 0
                            ? "h-0.5 bg-slate-200"
                            : isHovered
                            ? "bg-rose-600"
                            : "bg-rose-400/85"
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-12 gap-1.5 pt-2 text-center">
              {monthlySeries.map((r) => (
                <span
                  key={`m-${r.month}`}
                  className={`text-xs font-semibold tabular-nums ${
                    r.income > 0 || r.expense > 0
                      ? "text-slate-700"
                      : "text-slate-400"
                  }`}
                >
                  {r.month}월
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 오른쪽: 지출 대분류별 집행 비중 단독 표시 */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <PieChart className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {selectedYear}년 지출 대분류별 집행 비중
                </h3>
                <p className="text-xs text-slate-500">
                  주통장 운영 지출 항목별 구성 및 연간 예산 대비 집행률
                </p>
              </div>
            </div>

            <div className="text-right tabular-nums">
              <p className="text-sm font-extrabold text-slate-900">
                총 {formatKRW(expenseComposition.totalExpense)}
              </p>
              {expenseComposition.totalBudget > 0 && (
                <p className="text-[11.5px] font-semibold text-slate-500">
                  연간 예산 대비 {expenseComposition.totalBudgetRate}%
                </p>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center space-y-0.5">
            {expenseComposition.expenseShares.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">
                {selectedYear}년 등록된 지출 내역이 없습니다.
              </p>
            ) : (
              expenseComposition.expenseShares.map((sh, idx) => {
                const palette =
                  EXPENSE_GROUP_COLORS[idx % EXPENSE_GROUP_COLORS.length];
                return (
                  <button
                    type="button"
                    key={sh.groupName}
                    onClick={() =>
                      setDetail({ type: "expenseGroup", groupName: sh.groupName })
                    }
                    title={`${sh.groupName} 상세 보기`}
                    className={`group/row block w-[calc(100%+1rem)] text-left space-y-1 -mx-2 px-2 py-1 rounded-lg ${CLICK_ROW}`}
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs leading-5 tabular-nums">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-800 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`}
                        />
                        <span className="truncate">{sh.groupName}</span>
                      </span>
                      <div className="flex items-baseline gap-2 shrink-0 whitespace-nowrap">
                        <span className="font-extrabold text-slate-900">
                          {formatKRW(sh.amount)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-800">
                          {sh.pct}%
                        </span>
                        {sh.budget > 0 && (
                          <span
                            className={`text-[11px] font-semibold ${
                              getExecStatus(sh.amount, sh.budget)
                                ? EXEC_TEXT[getExecStatus(sh.amount, sh.budget)!]
                                : "text-slate-400"
                            }`}
                          >
                            (예산 대비 {formatExecRate(sh.amount, sh.budget)}
                            {getExecStatus(sh.amount, sh.budget) === "done" ? " 완료" : ""})
                          </span>
                        )}
                        <ChevronRight className="w-3.5 h-3.5 self-center text-slate-300 group-hover/row:text-slate-500 transition-colors" />
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        key={`share-${selectedYear}`}
                        className={`bar-grow-x h-full rounded-full ${palette.bar}`}
                        style={{ width: `${Math.min(100, sh.pct)}%`, ["--bar-i" as string]: idx }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* 3. 하단 한눈에 보는 재정 현황 표 & 최근 주간 흐름 (좌 54% : 우 46%, 바닥선 높이 통일 · 4-2.35) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,54fr)_minmax(0,46fr)] gap-5 items-stretch">
        {/* 왼쪽 (54%): 수입 항목별 / 지출 대분류별 예산 대비 실적 요약표 */}
        <section className="h-full flex flex-col bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-2">
              <Table2 className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                예산 대비 실적 요약 ({selectedYear}년 · {latestMonthInYear}월
                기준)
              </h3>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-200/70 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBudgetTableMode("income")}
                className={`px-3 py-1 rounded-lg transition-all ${
                  budgetTableMode === "income"
                    ? "bg-white text-teal-800 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                수입 항목별
              </button>
              <button
                type="button"
                onClick={() => setBudgetTableMode("expense")}
                className={`px-3 py-1 rounded-lg transition-all ${
                  budgetTableMode === "expense"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                지출 대분류별
              </button>
            </div>
          </div>

          {/* 모바일(md 미만): 항목별 요약 카드 (제목 줄 항목명 + 집행률 / 예산 / 누적 … 잔액 우측 끝) */}
          <ul className="md:hidden flex-1 divide-y divide-slate-200 tabular-nums">
            {activeBudgetRows.map((row) => {
              const remain = row.budget - row.ytdActual;
              return (
                <li
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openBudgetRow(row.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openBudgetRow(row.id);
                    }
                  }}
                  className={`relative pl-4 pr-8 py-2.5 space-y-1 ${CLICK_ROW}`}
                >
                  <ChevronRight className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {row.label}
                      </span>
                      {Boolean("isMisc" in row && row.isMisc) && (
                        <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          기타수입
                        </span>
                      )}
                    </span>
                    {row.budget > 0 ? (
                      <span
                        className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full border text-xs font-extrabold ${
                          budgetTableMode === "expense" && getExecStatus(row.ytdActual, row.budget)
                            ? EXEC_BADGE[getExecStatus(row.ytdActual, row.budget)!].cls
                            : "bg-teal-50 text-teal-700 border-teal-200"
                        }`}
                      >
                        집행률{" "}
                        {budgetTableMode === "expense"
                          ? formatExecRate(row.ytdActual, row.budget)
                          : `${row.rate}%`}
                        {budgetTableMode === "expense" &&
                        getExecStatus(row.ytdActual, row.budget) === "done"
                          ? " · 완료"
                          : ""}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-slate-300">-</span>
                    )}
                  </div>
                  {/* 금액 1줄: 예산 / 금액 2줄: 누적 (같은 라벨 폭) … 잔액은 오른쪽 끝 정렬 */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="w-8 shrink-0 text-slate-400">예산</span>
                    <span className="whitespace-nowrap font-medium text-slate-700">
                      {row.budget > 0 ? formatKRW(row.budget) : "-"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-8 shrink-0 text-slate-400">누적</span>
                      <span className="whitespace-nowrap font-semibold text-slate-900">
                        {row.ytdActual > 0 ? formatKRW(row.ytdActual) : "-"}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-slate-500">
                      잔액{" "}
                      <span
                        className={`font-semibold ${
                          row.budget > 0 && remain < 0
                            ? "text-rose-600"
                            : "text-slate-700"
                        }`}
                      >
                        {row.budget > 0 ? formatKRW(remain) : "-"}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden md:block overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs sm:text-[13px] 2xl:text-sm">
              <thead>
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    {budgetTableMode === "income" ? "수입 항목" : "지출 대분류"}
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    연간 예산
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    {latestMonthInYear}월 실적
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    연간 누적 실적
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    집행률
                  </th>
                  <th className="hidden 2xl:table-cell w-6 pr-2" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {activeBudgetRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => openBudgetRow(row.id)}
                    title={`${row.label} 상세 보기`}
                    className={`group/row ${CLICK_ROW}`}
                  >
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      {row.label}
                      {Boolean("isMisc" in row && row.isMisc) && (
                        <span className="ml-1.5 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          기타수입
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-500 whitespace-nowrap">
                      {row.budget > 0 ? formatKRW(row.budget) : "-"}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-700 whitespace-nowrap">
                      {row.monthActual > 0 ? formatKRW(row.monthActual) : "-"}
                    </td>
                    <td className="py-2.5 px-2 text-right font-extrabold text-slate-900 whitespace-nowrap">
                      {row.ytdActual > 0 ? formatKRW(row.ytdActual) : "-"}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold whitespace-nowrap">
                      {row.budget > 0 ? (
                        <span
                          className={
                            budgetTableMode === "expense" &&
                            getExecStatus(row.ytdActual, row.budget)
                              ? EXEC_TEXT[getExecStatus(row.ytdActual, row.budget)!]
                              : "text-teal-700"
                          }
                        >
                          {budgetTableMode === "expense"
                            ? formatExecRate(row.ytdActual, row.budget)
                            : `${row.rate}%`}
                          {budgetTableMode === "expense" &&
                            getExecStatus(row.ytdActual, row.budget) === "done" && (
                              <span className="ml-1 text-[11px] font-bold px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                                완료
                              </span>
                            )}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="hidden 2xl:table-cell py-2.5 pr-3 text-right">
                      <ChevronRight className="inline w-4 h-4 text-slate-300 group-hover/row:text-slate-500 transition-colors" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 오른쪽 (46%): 최근 8주 주간 수입 · 지출 요약 (교회 설정의 재정 주간 기준) */}
        <section className="h-full flex flex-col bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-slate-300 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                최근 주간 수입 · 지출 요약
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("income")}
              className="text-xs font-bold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              상세 입력
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 모바일(md 미만): 주간별 2줄 요약 카드 (1줄 날짜 + 수지 증감 / 2줄 수입 · 지출) */}
          <ul className="md:hidden flex-1 divide-y divide-slate-200 tabular-nums">
            {recentWeeklyFlow.map((wk) => (
              <li
                key={wk.sundayISO}
                title={wk.expRangeTooltip}
                role="button"
                tabIndex={0}
                onClick={() => setDetail({ type: "week", sundayISO: wk.sundayISO })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetail({ type: "week", sundayISO: wk.sundayISO });
                  }
                }}
                className={`relative pl-4 pr-8 py-2.5 space-y-1 ${CLICK_ROW}`}
              >
                <ChevronRight className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                <div className="flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap text-sm font-bold text-slate-800">
                    {wk.sundayLabel}
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full border text-xs font-extrabold ${
                      wk.net >= 0
                        ? "bg-teal-50 text-teal-700 border-teal-200"
                        : "bg-rose-50 text-rose-600 border-rose-200"
                    }`}
                  >
                    {wk.net > 0 ? "+" : ""}
                    {formatKRW(wk.net)}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
                  <span className="whitespace-nowrap text-slate-500">
                    수입{" "}
                    <span className="font-bold text-teal-800">
                      {wk.income > 0 ? formatKRW(wk.income) : "-"}
                    </span>
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="whitespace-nowrap text-slate-500">
                    지출{" "}
                    <span className="font-semibold text-slate-700">
                      {wk.expense > 0 ? formatKRW(wk.expense) : "-"}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden md:block overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs sm:text-[13px] 2xl:text-sm">
              <thead>
                <tr>
                  <th className="py-2.5 pl-3 pr-2 whitespace-nowrap">기준 주일</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    수입
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    지출
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap">
                    수지 증감
                  </th>
                  <th className="w-5 pr-2" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {recentWeeklyFlow.map((wk) => (
                  <tr
                    key={wk.sundayISO}
                    title={wk.expRangeTooltip}
                    onClick={() => setDetail({ type: "week", sundayISO: wk.sundayISO })}
                    className={`group/row ${CLICK_ROW}`}
                  >
                    <td className="py-2.5 pl-3 pr-2 font-semibold text-slate-800 whitespace-nowrap">
                      {wk.sundayLabel}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-teal-800 whitespace-nowrap tabular-nums">
                      {wk.income > 0 ? formatKRW(wk.income) : "-"}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                      {wk.expense > 0 ? formatKRW(wk.expense) : "-"}
                    </td>
                    <td className="py-2.5 px-2 text-right font-extrabold whitespace-nowrap tabular-nums">
                      <span
                        className={
                          wk.net >= 0 ? "text-teal-700" : "text-rose-600"
                        }
                      >
                        {wk.net > 0 ? "+" : ""}
                        {formatKRW(wk.net)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2 text-right">
                      <ChevronRight className="inline w-4 h-4 text-slate-300 group-hover/row:text-slate-500 transition-colors" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {detail?.type === "expenseGroup" && (
        <ExpenseGroupDetailModal
          year={selectedYear}
          groupName={detail.groupName}
          onClose={() => setDetail(null)}
        />
      )}
      {detail?.type === "income" && (
        <IncomeCategoryDetailModal
          year={selectedYear}
          categoryId={detail.categoryId}
          month={latestMonthInYear}
          onClose={() => setDetail(null)}
        />
      )}
      {detail?.type === "week" && (
        <WeeklyFlowDetailModal
          sundayISO={detail.sundayISO}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
