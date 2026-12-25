"use client";

import { EXEC_BADGE, EXEC_BAR, EXEC_TEXT, formatExecRate, getExecStatus } from "../budget-exec";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRememberedState } from "@/lib/view-memory";
import {
  churchSundaysFromDates,
  defaultChurchSunday,
  getFinanceWeekBasis,
} from "@/lib/church-week";
import {
  Printer,
  Download,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  Landmark,
  FileText,
  Sparkles,
  Info,
  X,
} from "lucide-react";
import {
  formatDotDate,
  formatKRW,
  formatShortDate,
  getOfferingCategoryKind,
  getOperatingBalanceInfo,
  getTodayISO,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import {
  UI_DATE_SHORTCUT_BTN,
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_DATE_SELECT,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import { REPORT_PERIOD_OPTIONS, type ReportPeriodKind } from "../types";
import { NextYearBudgetModal } from "./NextYearBudgetModal";
import { MajorExpenseCheckCard } from "./MajorExpenseCheckCard";
import {
  computeOperatingBalance,
  getConfirmedOpeningYears,
  todayISOForBalance,
} from "@/modules/finance/opening-balance";
import {
  getWeeklyAccountingRangeA,
  WeeklyFinanceReportSheet,
  type WeeklyFinanceReportHandle,
} from "./WeeklyFinanceReportSheet";
import { DailyFinanceReportSheet } from "./DailyFinanceReportSheet";
import { datesWithEntries } from "../daily-ledger";
import {
  collectBudgetYears,
  getBudgetSource,
  getBudgetSourceLabel,
  getYearBudget,
  sumYearBudget,
} from "@/modules/settings/year-budgets";
import { getOfferingDonorLabel } from "@/modules/offerings/donor-label";
import { getExpenseSubItem } from "@/modules/expenses/memo";

type ReportGranularity = "daily" | "weekly" | "monthly" | "quarterly" | "half" | "annual";

interface BucketColumn {
  key: string;
  label: string;
  months: number[]; // 1~12
}

function getMonthFromDate(dateStr: string): number {
  const parts = dateStr.split("-");
  return Number(parts[1] || 0);
}

/** 예산 잔액 표시: 예산이 없으면 "-", 초과 집행은 다른 금액처럼 마이너스 */
function formatRemaining(budget: number, remaining: number): string {
  if (budget <= 0) return "-";
  return remaining.toLocaleString("ko-KR");
}

function getYearFromDate(dateStr: string): number {
  return Number(dateStr.slice(0, 4) || 0);
}

function formatNum(amount: number): string {
  return amount.toLocaleString("ko-KR");
}

function calcPct(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export function SettlementReportTab() {
  const { settings, offerings, expenses, sundayMorningAttendance } =
    useChurchStore();

  // 기준 주일 목록 (기록이 있는 주간의 주일, 최신순) — 맨 앞 = 오늘 이하 가장 최근 주일(기본 선택)
  //  다가오는 주(이번 주)는 날짜 선택으로 고를 수 있음
  const weekBasis = getFinanceWeekBasis(settings);
  const availableSundays = useMemo(() => {
    const today = getTodayISO();
    const base = defaultChurchSunday(today);
    const dates: string[] = [];
    for (const s of sundayMorningAttendance) dates.push(s.date);
    for (const o of offerings) dates.push(o.date);
    for (const e of expenses) dates.push(e.date);
    return churchSundaysFromDates(dates, weekBasis, today).filter((d) => d <= base);
  }, [sundayMorningAttendance, offerings, expenses, weekBasis]);

  const [granularity, setGranularity] = useRememberedState<ReportGranularity>(
    "settlement:granularity",
    "weekly"
  );
  const [weeklySundayDate, setWeeklySundayDate] = useRememberedState<string>(
    "settlement:weeklySunday",
    () => availableSundays[0] || defaultChurchSunday()
  );
  // 일계표 날짜: 처음에는 수입이나 지출이 적힌 가장 최근 날
  const entryDates = useMemo(
    () => datesWithEntries(offerings, expenses, getTodayISO()),
    [offerings, expenses]
  );
  const [pickedDailyDate, setPickedDailyDate] = useRememberedState<string>(
    "settlement:dailyDate",
    ""
  );
  const dailyDate = pickedDailyDate || entryDates[0] || getTodayISO();
  const [selectedYear, setSelectedYear] = useRememberedState<number>(
    "settlement:year",
    2026
  );
  // 연도 선택: 헌금·지출 기록이 있는 연도 + 연도별 예산 보관 연도 + 올해 앞뒤 1년
  const yearOptions = useMemo(() => {
    const dates: string[] = [];
    for (const o of offerings) dates.push(o.date);
    for (const e of expenses) dates.push(e.date);
    return collectBudgetYears(settings, dates);
  }, [offerings, expenses, settings]);
  const budgetSourceLabel = getBudgetSourceLabel(settings, selectedYear);
  const budgetSource = getBudgetSource(settings, selectedYear);
  const [selectedMonth, setSelectedMonth] = useRememberedState<number>(
    "settlement:month",
    12
  );
  const [periodKind, setPeriodKind] = useRememberedState<ReportPeriodKind>(
    "settlement:periodKind",
    "Q4"
  );
  // 재정 관리 메인 주간 요약 모달의 `주간 주계표 보기` 연동: ?period=weekly&date=YYYY-MM-DD
  const searchParams = useSearchParams();
  const periodParam = searchParams.get("period");
  const dateParam = searchParams.get("date");
  useEffect(() => {
    if (periodParam !== "weekly") return;
    setGranularity("weekly");
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      setWeeklySundayDate(dateParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodParam, dateParam]);
  const [highlightScope, setHighlightScope] = useState<"period" | "annual">(
    "period"
  );
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const weeklyFinanceRef = useRef<WeeklyFinanceReportHandle>(null);
  const weeklyRange = useMemo(
    () => getWeeklyAccountingRangeA(weeklySundayDate, weekBasis),
    [weeklySundayDate, weekBasis]
  );
  const [drilldownModal, setDrilldownModal] = useState<{
    title: string;
    subtitle: string;
    kind: "수입" | "지출";
    rows: {
      id: string;
      date: string;
      label: string;
      memo: string;
      amount: number;
    }[];
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const activePeriod = useMemo(() => {
    if (granularity === "monthly") {
      return {
        id: "Q4" as ReportPeriodKind,
        label: `${selectedMonth}월 월간 결산`,
        shortLabel: `${selectedMonth}월`,
        startMonth: selectedMonth,
        endMonth: selectedMonth,
      };
    }
    return (
      REPORT_PERIOD_OPTIONS.find((p) => p.id === periodKind) ??
      REPORT_PERIOD_OPTIONS[3]
    );
  }, [granularity, selectedMonth, periodKind]);

  // 기간 시작월이 1월(1월 월간, 1분기, 상반기 1~6월, 연간 1~12월)인 경우 기간 합계 === 연초 누계이므로 중복 열 자동 숨김
  const showYtdColumn = activePeriod.startMonth > 1;
  // 월간 선택 시 당월 열(예: 12월)과 동일한 중복 '기간 합계' 열 자동 숨김
  const showPeriodSumColumn = granularity !== "monthly";

  // Dynamic columns: 월간 -> 1개월(당월) / 분기 -> 3개월 / 반기 -> 6개월 / 연간 -> 1~4분기
  const columns = useMemo<BucketColumn[]>(() => {
    if (granularity === "annual") {
      return [
        { key: "q1", label: "1분기", months: [1, 2, 3] },
        { key: "q2", label: "2분기", months: [4, 5, 6] },
        { key: "q3", label: "3분기", months: [7, 8, 9] },
        { key: "q4", label: "4분기", months: [10, 11, 12] },
      ];
    }
    if (granularity === "monthly") {
      return [
        {
          key: `m${activePeriod.startMonth}`,
          label: `${activePeriod.startMonth}월 (당월)`,
          months: [activePeriod.startMonth],
        },
      ];
    }
    const cols: BucketColumn[] = [];
    for (let m = activePeriod.startMonth; m <= activePeriod.endMonth; m += 1) {
      cols.push({ key: `m${m}`, label: `${m}월`, months: [m] });
    }
    return cols;
  }, [granularity, activePeriod]);

  const isCompactCols = columns.length >= 6;
  const thNumPx = isCompactCols
    ? "py-2.5 print:py-1 px-1.5 sm:px-2 print:px-1"
    : "py-3 print:py-1.5 px-2.5 print:px-1.5";
  const tdNumPx = isCompactCols
    ? "py-2 print:py-1 px-1.5 sm:px-2 print:px-1"
    : "py-2.5 print:py-1 px-2.5 print:px-1.5";
  const sumNumPx = isCompactCols
    ? "px-2 print:px-1"
    : "px-2.5 sm:px-3 print:px-1.5";
  const endNumPx = isCompactCols
    ? "px-2 sm:px-2.5 print:px-1"
    : "px-3 print:px-1.5";

  // All offerings/expenses are already strictly excluding trash (deletedOfferings/deletedExpenses)
  const yearOfferings = useMemo(
    () => offerings.filter((o) => getYearFromDate(o.date) === selectedYear),
    [offerings, selectedYear]
  );

  const yearExpenses = useMemo(
    () => expenses.filter((e) => getYearFromDate(e.date) === selectedYear),
    [expenses, selectedYear]
  );

  const inPeriod = (dateStr: string) => {
    const y = getYearFromDate(dateStr);
    const m = getMonthFromDate(dateStr);
    return (
      y === selectedYear &&
      m >= activePeriod.startMonth &&
      m <= activePeriod.endMonth
    );
  };

  const inYtd = (dateStr: string) => {
    const y = getYearFromDate(dateStr);
    const m = getMonthFromDate(dateStr);
    return y === selectedYear && m >= 1 && m <= activePeriod.endMonth;
  };

  const isAfterPeriodEnd = (dateStr: string) => {
    const y = getYearFromDate(dateStr);
    const m = getMonthFromDate(dateStr);
    return y > selectedYear || (y === selectedYear && m > activePeriod.endMonth);
  };


  const handleSelectGranularity = (next: ReportGranularity) => {
    setGranularity(next);
    if (next === "quarterly" && !["Q1", "Q2", "Q3", "Q4"].includes(periodKind)) {
      setPeriodKind("Q4");
    } else if (next === "half" && !["H1", "H2"].includes(periodKind)) {
      setPeriodKind("H2");
    } else if (next === "annual") {
      setPeriodKind("ANNUAL");
    }
  };

  const { primaryAccount, buildingFundAccount, operatingBalance, buildingFundBalance } =
    useMemo(
      () =>
        getOperatingBalanceInfo(
          settings.bankAccounts,
          offerings,
          expenses,
          settings.yearlyOpeningBalances
        ),
      [settings.bankAccounts, settings.yearlyOpeningBalances, offerings, expenses]
    );

  // 반기·연간 결산의 별도 적립금(건축기금) 칸 — 별도 적립 통장이 없으면 자동 숨김
  // (교회 설정 > 통장 관리에서 `+ 통장 추가`로 다시 만들면 자동 표시)
  const showBuildingFundBox =
    (granularity === "half" || granularity === "annual") &&
    Boolean(buildingFundAccount);

  // 전기 이월금 / 당기 수입 / 당기 지출 / 차기 이월금(주통장 기준) + 통장 대조
  const financeSummary = useMemo(() => {
    const operatingInitial = primaryAccount?.account.initialBalance ?? 0;
    const operatingOfferings = offerings.filter(
      (o) =>
        !buildingFundAccount || o.accountId !== buildingFundAccount.account.id
    );
    const operatingExpenses = expenses.filter(
      (e) =>
        !buildingFundAccount || e.accountId !== buildingFundAccount.account.id
    );

    // 전기 이월금: 기간 시작 시점까지 시작된 '연초 확정 이월금'이 있으면 그 금액 + 그해 1/1 ~ 기간 시작 전 수입·지출,
    // 없으면 기초잔액 + 기간 시작 전 전체 수입·지출 (자동 이월)
    const includeOperating = (accountId: string) =>
      !buildingFundAccount || accountId !== buildingFundAccount.account.id;
    const periodStartISO = `${selectedYear}-${String(activePeriod.startMonth).padStart(2, "0")}-01`;
    const opening = computeOperatingBalance({
      initialBalance: operatingInitial,
      yearlyOpeningBalances: settings.yearlyOpeningBalances,
      offerings,
      expenses,
      include: includeOperating,
      incomeBefore: periodStartISO,
      anchorLimit: periodStartISO,
    });
    const openingCarryover = opening.balance;
    const openingAnchorYear = opening.anchorYear;

    const periodIncome = yearOfferings
      .filter(
        (o) =>
          inPeriod(o.date) &&
          (!buildingFundAccount ||
            o.accountId !== buildingFundAccount.account.id)
      )
      .reduce((s, o) => s + o.amount, 0);
    const periodExpense = yearExpenses
      .filter(
        (e) =>
          inPeriod(e.date) &&
          (!buildingFundAccount ||
            e.accountId !== buildingFundAccount.account.id)
      )
      .reduce((s, e) => s + e.amount, 0);

    const closingCarryover = openingCarryover + periodIncome - periodExpense;

    const afterOfferings = operatingOfferings
      .filter((o) => isAfterPeriodEnd(o.date))
      .reduce((s, o) => s + o.amount, 0);
    const afterExpenses = operatingExpenses
      .filter((e) => isAfterPeriodEnd(e.date))
      .reduce((s, e) => s + e.amount, 0);
    const hasPostPeriodTx = afterOfferings > 0 || afterExpenses > 0;

    const bankTotalNow = operatingBalance;

    // 이 기간 이후 연도에 확정 이월금이 있으면, 현재 잔액은 그 확정값부터 계산되므로
    // (확정 이월금 − 이 기간 말 장부에서 이어진 잔액) 만큼을 '확정 이월금 조정'으로 따로 표시
    const today = todayISOForBalance();
    const laterYear = getConfirmedOpeningYears(settings.yearlyOpeningBalances)
      .filter((y) => y > selectedYear && `${y}-01-01` <= today)
      .pop();
    let laterAnchor: { year: number; gap: number } | null = null;
    if (laterYear !== undefined) {
      const laterStart = `${laterYear}-01-01`;
      const chained =
        closingCarryover +
        operatingOfferings
          .filter((o) => isAfterPeriodEnd(o.date) && o.date < laterStart)
          .reduce((s, o) => s + o.amount, 0) -
        operatingExpenses
          .filter((e) => isAfterPeriodEnd(e.date) && e.date < laterStart)
          .reduce((s, e) => s + e.amount, 0);
      laterAnchor = {
        year: laterYear,
        gap: (settings.yearlyOpeningBalances?.[String(laterYear)] ?? 0) - chained,
      };
    }

    const allTimeLedgerBalance =
      closingCarryover + afterOfferings - afterExpenses + (laterAnchor?.gap ?? 0);

    const exactMatchNow = closingCarryover === bankTotalNow;
    const ledgerMatchesBanks = allTimeLedgerBalance === bankTotalNow;

    return {
      openingCarryover,
      periodIncome,
      periodExpense,
      periodNet: periodIncome - periodExpense,
      closingCarryover,
      accountBalances: settings.bankAccounts
        .filter((a) => !isBuildingFundAccount(a))
        .map((acc) => ({
          ...acc,
          balance: operatingBalance,
        })),
      bankTotalNow,
      exactMatchNow,
      ledgerMatchesBanks,
      hasPostPeriodTx,
      postPeriodNet: afterOfferings - afterExpenses,
      openingAnchorYear,
      laterAnchor,
    };
  }, [
    primaryAccount,
    buildingFundAccount,
    operatingBalance,
    settings.bankAccounts,
    offerings,
    expenses,
    yearOfferings,
    yearExpenses,
    selectedYear,
    activePeriod.startMonth,
    activePeriod.endMonth,
    settings.yearlyOpeningBalances,
  ]);

  // 1. 수입 표 계산
  const incomeTableData = useMemo(() => {
    const sumByFilter = (
      predicate: (o: (typeof yearOfferings)[number]) => boolean
    ) => {
      const matched = yearOfferings.filter(predicate);
      const colSums = columns.map((col) =>
        matched
          .filter((o) => col.months.includes(getMonthFromDate(o.date)))
          .reduce((s, o) => s + o.amount, 0)
      );
      const periodTotal = matched
        .filter((o) => inPeriod(o.date))
        .reduce((s, o) => s + o.amount, 0);
      const ytdTotal = matched
        .filter((o) => inYtd(o.date))
        .reduce((s, o) => s + o.amount, 0);
      return { colSums, periodTotal, ytdTotal };
    };

    const catById = new Map(settings.offeringCategories.map((c) => [c.id, c]));
    const catByName = new Map(
      settings.offeringCategories.map((c) => [c.name, c])
    );
    const isMiscOffering = (o: (typeof yearOfferings)[number]) => {
      const matchedCat =
        catById.get(o.categoryId) ?? catByName.get(o.categoryName);
      return (
        getOfferingCategoryKind(
          matchedCat ?? { id: o.categoryId, name: o.categoryName }
        ) === "non_donation"
      );
    };

    const total = sumByFilter(() => true);
    // 무명 헌금은 예배 현장 내부 교인 헌금이므로 내부 헌금으로 귀속
    const internal = sumByFilter(
      (o) =>
        !isMiscOffering(o) &&
        (o.donorType === "member" || o.donorType === "anonymous")
    );
    // 외부 헌금은 순수 외부인(방문·후원) 헌금만 집계
    const external = sumByFilter(
      (o) => !isMiscOffering(o) && o.donorType === "external"
    );
    // 기타 수입(이자·회비 등 영수증 제외 항목)
    const misc = sumByFilter((o) => isMiscOffering(o));

    const totalBudget = sumYearBudget(
      settings,
      "offering",
      settings.offeringCategories,
      selectedYear
    );

    // 숨김 항목은 해당 기간 실제 금액이나 그해 예산이 있을 때만 원래 이름 그대로 표시
    const visibleOfferingCats = settings.offeringCategories.filter((cat) => {
      if (!cat.isHidden) return true;
      if (getYearBudget(settings, "offering", cat, selectedYear) !== 0)
        return true;
      const stats = sumByFilter(
        (o) => o.categoryId === cat.id || o.categoryName === cat.name
      );
      return (
        stats.periodTotal !== 0 ||
        stats.ytdTotal !== 0 ||
        stats.colSums.some((v) => v !== 0)
      );
    });

    const rows = visibleOfferingCats.map((cat) => {
      const stats = sumByFilter(
        (o) => o.categoryId === cat.id || o.categoryName === cat.name
      );
      const budget = getYearBudget(settings, "offering", cat, selectedYear);
      const isMisc = getOfferingCategoryKind(cat) === "non_donation";
      return {
        id: cat.id,
        name: cat.name,
        isMisc,
        ...stats,
        budget,
        budgetRate: calcPct(stats.ytdTotal, budget),
        shareRate: calcPct(stats.periodTotal, total.periodTotal),
      };
    });

    // Any offerings whose category was deleted from settings
    const knownCatIds = new Set(settings.offeringCategories.map((c) => c.id));
    const knownCatNames = new Set(
      settings.offeringCategories.map((c) => c.name)
    );
    const otherStats = sumByFilter(
      (o) => !knownCatIds.has(o.categoryId) && !knownCatNames.has(o.categoryName)
    );
    if (otherStats.ytdTotal > 0 || otherStats.periodTotal > 0) {
      rows.push({
        id: "off-other",
        name: "기타 헌금",
        isMisc: false,
        ...otherStats,
        budget: 0,
        budgetRate: 0,
        shareRate: calcPct(otherStats.periodTotal, total.periodTotal),
      });
    }

    return {
      total: {
        ...total,
        budget: totalBudget,
        budgetRate: calcPct(total.ytdTotal, totalBudget),
      },
      internal: {
        ...internal,
        shareRate: calcPct(internal.periodTotal, total.periodTotal),
      },
      external: {
        ...external,
        shareRate: calcPct(external.periodTotal, total.periodTotal),
      },
      misc: {
        ...misc,
        shareRate: calcPct(misc.periodTotal, total.periodTotal),
      },
      rows,
    };
  }, [
    yearOfferings,
    columns,
    settings,
    settings.offeringCategories,
    selectedYear,
    activePeriod.startMonth,
    activePeriod.endMonth,
  ]);

  // 2. 지출 표 계산 (대분류 > 중분류 계층형)
  const expenseTableData = useMemo(() => {
    const sumByFilter = (
      predicate: (e: (typeof yearExpenses)[number]) => boolean
    ) => {
      const matched = yearExpenses.filter(predicate);
      const colSums = columns.map((col) =>
        matched
          .filter((e) => col.months.includes(getMonthFromDate(e.date)))
          .reduce((s, e) => s + e.amount, 0)
      );
      const periodTotal = matched
        .filter((e) => inPeriod(e.date))
        .reduce((s, e) => s + e.amount, 0);
      const ytdTotal = matched
        .filter((e) => inYtd(e.date))
        .reduce((s, e) => s + e.amount, 0);
      return { colSums, periodTotal, ytdTotal };
    };

    const total = sumByFilter(() => true);
    const totalBudget = sumYearBudget(
      settings,
      "expense",
      settings.expenseCategories,
      selectedYear
    );

    // 숨김 중분류는 실제 지출 금액이나 그해 예산이 있는 경우에만 원래 이름 그대로 집계·표시
    const reportExpenseCats = settings.expenseCategories.filter((cat) => {
      if (!cat.isHidden) return true;
      if (getYearBudget(settings, "expense", cat, selectedYear) !== 0)
        return true;
      const stats = sumByFilter((e) => e.categoryId === cat.id);
      return (
        stats.periodTotal !== 0 ||
        stats.ytdTotal !== 0 ||
        stats.colSums.some((v) => v !== 0)
      );
    });

    const groupNames: string[] = [];
    for (const cat of reportExpenseCats) {
      if (!groupNames.includes(cat.groupName)) {
        groupNames.push(cat.groupName);
      }
    }

    const groups = groupNames.map((gName) => {
      const groupCats = reportExpenseCats.filter(
        (c) => c.groupName === gName
      );
      const children = groupCats.map((cat) => {
        const stats = sumByFilter((e) => e.categoryId === cat.id);
        const budget = getYearBudget(settings, "expense", cat, selectedYear);
        return {
          id: cat.id,
          name: cat.name,
          taxType: cat.taxType,
          ...stats,
          budget,
          remaining: budget - stats.ytdTotal,
          budgetRate: calcPct(stats.ytdTotal, budget),
          shareRate: calcPct(stats.periodTotal, total.periodTotal),
        };
      });

      const colSums = columns.map((_, idx) =>
        children.reduce((s, c) => s + c.colSums[idx], 0)
      );
      const periodTotal = children.reduce((s, c) => s + c.periodTotal, 0);
      const ytdTotal = children.reduce((s, c) => s + c.ytdTotal, 0);
      const budget = children.reduce((s, c) => s + c.budget, 0);

      return {
        groupName: gName,
        colSums,
        periodTotal,
        ytdTotal,
        budget,
        remaining: budget - ytdTotal,
        budgetRate: calcPct(ytdTotal, budget),
        shareRate: calcPct(periodTotal, total.periodTotal),
        children,
      };
    });

    return {
      total: {
        ...total,
        budget: totalBudget,
        remaining: totalBudget - total.ytdTotal,
        budgetRate: calcPct(total.ytdTotal, totalBudget),
      },
      groups,
    };
  }, [
    yearExpenses,
    columns,
    settings,
    settings.expenseCategories,
    selectedYear,
    activePeriod.startMonth,
    activePeriod.endMonth,
  ]);

  // 3. 결산 특이사항 자동 해설 목록
  const highlightItems = useMemo(() => {
    const scopeCheck = (dateStr: string) =>
      highlightScope === "annual"
        ? getYearFromDate(dateStr) === selectedYear
        : inPeriod(dateStr);

    const list: {
      id: string;
      kind: "수입" | "지출";
      date: string;
      title: string;
      amount: number;
      memo: string;
    }[] = [];

    for (const o of yearOfferings) {
      if (o.reportHighlight && scopeCheck(o.date)) {
        list.push({
          id: `hl-o-${o.id}`,
          kind: "수입",
          date: o.date,
          title: `${o.categoryName} (${o.bulletinName || o.donorName})`,
          amount: o.amount,
          memo: o.memo || "특이사항 표시 헌금",
        });
      }
    }
    for (const e of yearExpenses) {
      if (e.reportHighlight && scopeCheck(e.date)) {
        list.push({
          id: `hl-e-${e.id}`,
          kind: "지출",
          date: e.date,
          title: `${e.groupName} > ${e.categoryName}`,
          amount: e.amount,
          memo: getExpenseSubItem(e) || "특이사항 표시 지출",
        });
      }
    }

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [
    yearOfferings,
    yearExpenses,
    highlightScope,
    selectedYear,
    activePeriod.startMonth,
    activePeriod.endMonth,
  ]);

  // CSV 내보내기
  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const colHeaders = columns.map((c) => c.label);
    const lines: string[] = [];

    lines.push(
      [
        `${settings.officialName} ${selectedYear}년 ${activePeriod.label} 결산·예산 보고서`,
        `예산 기준: ${budgetSourceLabel}`,
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "전기이월금",
        financeSummary.openingCarryover,
        "당기총수입",
        financeSummary.periodIncome,
        "당기총지출",
        financeSummary.periodExpense,
        "최종잔액(주통장)",
        financeSummary.closingCarryover,
        ...(showBuildingFundBox
          ? ["건축기금 적립금(별도)", buildingFundBalance]
          : []),
      ]
        .map(esc)
        .join(",")
    );
    lines.push("");

    const withPeriodHeader = showPeriodSumColumn ? ["기간합계"] : [];
    const withPeriodVal = (val: string | number) =>
      showPeriodSumColumn ? [val] : [];
    const withYtdHeader = showYtdColumn ? ["연초누계"] : [];
    const withYtdVal = (val: string | number) => (showYtdColumn ? [val] : []);

    // 1. 수입 표
    lines.push(
      [
        "[1. 수입 결산]",
        "연간예산",
        ...colHeaders,
        ...withPeriodHeader,
        ...withYtdHeader,
        "예산대비(%)",
        "구성비(%)",
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "수입 합계",
        incomeTableData.total.budget,
        ...incomeTableData.total.colSums,
        ...withPeriodVal(incomeTableData.total.periodTotal),
        ...withYtdVal(incomeTableData.total.ytdTotal),
        `${incomeTableData.total.budgetRate}%`,
        "100%",
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "ㄴ 내부 헌금",
        "-",
        ...incomeTableData.internal.colSums,
        ...withPeriodVal(incomeTableData.internal.periodTotal),
        ...withYtdVal(incomeTableData.internal.ytdTotal),
        "-",
        `${incomeTableData.internal.shareRate}%`,
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "ㄴ 외부 헌금",
        "-",
        ...incomeTableData.external.colSums,
        ...withPeriodVal(incomeTableData.external.periodTotal),
        ...withYtdVal(incomeTableData.external.ytdTotal),
        "-",
        `${incomeTableData.external.shareRate}%`,
      ]
        .map(esc)
        .join(",")
    );
    if (
      incomeTableData.misc.periodTotal > 0 ||
      incomeTableData.misc.ytdTotal > 0
    ) {
      lines.push(
        [
          "ㄴ 기타 수입",
          "-",
          ...incomeTableData.misc.colSums,
          ...withPeriodVal(incomeTableData.misc.periodTotal),
          ...withYtdVal(incomeTableData.misc.ytdTotal),
          "-",
          `${incomeTableData.misc.shareRate}%`,
        ]
          .map(esc)
          .join(",")
      );
    }
    for (const r of incomeTableData.rows) {
      lines.push(
        [
          r.name,
          r.budget,
          ...r.colSums,
          ...withPeriodVal(r.periodTotal),
          ...withYtdVal(r.ytdTotal),
          `${r.budgetRate}%`,
          `${r.shareRate}%`,
        ]
          .map(esc)
          .join(",")
      );
    }

    lines.push("");

    // 2. 지출 표
    lines.push(
      [
        "[2. 지출 결산]",
        "연간예산",
        ...colHeaders,
        ...withPeriodHeader,
        ...withYtdHeader,
        "예산잔액",
        "예산대비(%)",
        "구성비(%)",
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "지출 합계",
        expenseTableData.total.budget,
        ...expenseTableData.total.colSums,
        ...withPeriodVal(expenseTableData.total.periodTotal),
        ...withYtdVal(expenseTableData.total.ytdTotal),
        expenseTableData.total.budget > 0 ? expenseTableData.total.remaining : "",
        `${expenseTableData.total.budgetRate}%`,
        "100%",
      ]
        .map(esc)
        .join(",")
    );
    for (const g of expenseTableData.groups) {
      lines.push(
        [
          `[${g.groupName}] 소계`,
          g.budget,
          ...g.colSums,
          ...withPeriodVal(g.periodTotal),
          ...withYtdVal(g.ytdTotal),
          g.budget > 0 ? g.remaining : "",
          `${g.budgetRate}%`,
          `${g.shareRate}%`,
        ]
          .map(esc)
          .join(",")
      );
      for (const c of g.children) {
        lines.push(
          [
            `  - ${c.name}`,
            c.budget,
            ...c.colSums,
            ...withPeriodVal(c.periodTotal),
            ...withYtdVal(c.ytdTotal),
            c.budget > 0 ? c.remaining : "",
            `${c.budgetRate}%`,
            `${c.shareRate}%`,
          ]
            .map(esc)
            .join(",")
        );
      }
    }

    if (highlightItems.length > 0) {
      lines.push("");
      lines.push(["[3. 결산 특이사항 해설]", "날짜", "구분", "항목", "금액", "내용"].map(esc).join(","));
      for (const h of highlightItems) {
        lines.push(
          ["", h.date, h.kind, h.title, h.amount, h.memo].map(esc).join(",")
        );
      }
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_결산보고서_${selectedYear}_${activePeriod.shortLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderExecutionBadge = (spent: number, budget: number) => {
    const st = getExecStatus(spent, budget);
    if (!st) return null;
    return (
      <span
        className={`exec-badge-${st} shrink-0 whitespace-nowrap text-[11px] font-bold px-1.5 py-0.5 rounded border ${EXEC_BADGE[st].cls}`}
      >
        {EXEC_BADGE[st].label}
      </span>
    );
  };
  const execTextClass = (spent: number, budget: number, fallback: string) => {
    const st = getExecStatus(spent, budget);
    return st ? EXEC_TEXT[st] : fallback;
  };

  // 일계표·주계표는 날짜로 고르고 전용 인쇄 서식을 씀
  const isDateSheet = granularity === "daily" || granularity === "weekly";

  return (
    <div className="space-y-5 print-report-root">
      {toast && (
        <div className="no-print rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {toast}
        </div>
      )}

      {/* 반기 보고서(12열)는 A4 가로(landscape) 자동 인쇄 · 월간/분기/연간은 A4 세로 인쇄 */}
      {!isDateSheet && (
        <style>{`@media print { @page { size: A4 ${
          granularity === "half" ? "landscape" : "portrait"
        }; margin: ${granularity === "half" ? "8mm" : "10mm"}; } }`}</style>
      )}

      {/* A4 인쇄 전용 공식 보고서 헤더 (월간·분기·반기·연간 전용) */}
      {!isDateSheet && (
        <div className="hidden print:block border-b-2 border-slate-900 pb-2.5 mb-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-600">
                {settings.officialName} 재정부
              </p>
              <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
                {selectedYear}년 {activePeriod.label} 재정 결산 · 예산 보고서
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                출력일: {formatDotDate(getTodayISO())} · 기준 기간: {selectedYear}.
                {String(activePeriod.startMonth).padStart(2, "0")}.01 ~{" "}
                {selectedYear}.{String(activePeriod.endMonth).padStart(2, "0")}월 말
                {budgetSource !== "current" && <> · 예산 기준: {budgetSourceLabel}</>}
              </p>
            </div>
            <table className="border-collapse border border-slate-500 text-[11px] text-center shrink-0">
              <tbody>
                <tr className="bg-slate-100">
                  <td className="border border-slate-500 px-3 py-1 font-bold whitespace-nowrap min-w-[70px]">
                    담당
                  </td>
                  <td className="border border-slate-500 px-3 py-1 font-bold whitespace-nowrap min-w-[70px]">
                    재정부장
                  </td>
                  <td className="border border-slate-500 px-3 py-1 font-bold whitespace-nowrap min-w-[70px]">
                    담임목사
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-500 h-9 min-w-[70px]" />
                  <td className="border border-slate-500 h-9 min-w-[70px]" />
                  <td className="border border-slate-500 h-9 min-w-[70px]" />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 상단 6종 기간 보고서 통합 카드 — 1행: 기간 탭 + 출력 버튼 / 2행: 세부 기간 선택 + 안내 */}
      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* 6종 기간 구분 버튼 (44px) */}
            <div className={UI_SEGMENT_GROUP}>
              {(
                [
                  { id: "daily", label: "일일" },
                  { id: "weekly", label: "주간" },
                  { id: "monthly", label: "월간" },
                  { id: "quarterly", label: "분기" },
                  { id: "half", label: "반기" },
                  { id: "annual", label: "연간" },
                ] as { id: ReportGranularity; label: string }[]
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleSelectGranularity(g.id)}
                  className={`${UI_SEGMENT_ITEM} ${
                    granularity === g.id
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

          {/* 우측 출력 · 도구 버튼 (공통 44px · 1줄 유지) */}
          {granularity === "daily" ? (
            <button
              type="button"
              onClick={() => window.print()}
              title="A4 세로 1장 일계표 인쇄"
              className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              일계표 인쇄
            </button>
          ) : granularity === "weekly" ? (
            <div className="flex flex-wrap md:flex-nowrap items-center gap-2 min-w-0 max-w-full md:shrink-0 whitespace-nowrap">
              <button
                type="button"
                onClick={() => weeklyFinanceRef.current?.printLedger()}
                title="A4 가로 1장 주계표 인쇄"
                className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white`}
              >
                <Printer className={UI_TOOLBAR_ICON} />
                주계표 인쇄
              </button>
              <button
                type="button"
                onClick={() => weeklyFinanceRef.current?.printDetail()}
                title="A4 세로 1장 주간 상세 인쇄"
                className={`${UI_TOOLBAR_BTN} border border-slate-300 bg-white hover:bg-slate-50 text-slate-800`}
              >
                <Printer className={`${UI_TOOLBAR_ICON} text-slate-600`} />
                상세 인쇄
              </button>
              <button
                type="button"
                onClick={() => weeklyFinanceRef.current?.exportCsv()}
                className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white`}
              >
                <Download className={UI_TOOLBAR_ICON} />
                CSV
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap md:flex-nowrap items-center gap-2 min-w-0 max-w-full md:shrink-0 whitespace-nowrap">
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(true)}
                className={`${UI_TOOLBAR_BTN} bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800`}
              >
                <SlidersHorizontal className={UI_TOOLBAR_ICON} />
                차기 예산안 편성
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className={`${UI_TOOLBAR_BTN} border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
              >
                <Printer className={UI_TOOLBAR_ICON} />
                인쇄 / PDF 저장
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white`}
              >
                <Download className={UI_TOOLBAR_ICON} />
                엑셀(CSV) 내보내기
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2.5 border-t border-slate-200">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* 주간 선택 시: 날짜 배지 피커(44px) + 최근 주일 단축 버튼(44px) */}
            {granularity === "daily" ? (
              <>
                <DateBadgePicker
                  value={dailyDate}
                  onChange={setPickedDailyDate}
                  ariaLabel="일계표 날짜"
                  tone="teal"
                  fixedWidth
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {entryDates.slice(0, 4).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPickedDailyDate(d)}
                      className={`${UI_DATE_SHORTCUT_BTN} ${
                        dailyDate === d
                          ? "bg-teal-700 text-white"
                          : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {formatShortDate(d)}
                    </button>
                  ))}
                </div>
              </>
            ) : granularity === "weekly" ? (
              <>
                <DateBadgePicker
                  value={weeklyRange.sundayISO}
                  onChange={setWeeklySundayDate}
                  ariaLabel="주간 재정 보고서 기준 주일"
                  badgeText={
                    availableSundays[0] === weeklyRange.sundayISO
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
                        weeklyRange.sundayISO === d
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
              /* 월간 / 분기 / 반기 / 연간 세부 선택기 (44px) */
              <>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className={`${UI_TOOLBAR_DATE_SELECT} bg-slate-50`}
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}년 회계
                    </option>
                  ))}
                </select>

                {granularity === "monthly" && (
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className={`${UI_TOOLBAR_DATE_SELECT} text-teal-800`}
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                      <option key={m} value={m}>
                        {m}월 결산
                      </option>
                    ))}
                  </select>
                )}

                {granularity === "quarterly" && (
                  <div className={UI_SEGMENT_GROUP}>
                    {REPORT_PERIOD_OPTIONS.filter((o) =>
                      ["Q1", "Q2", "Q3", "Q4"].includes(o.id)
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPeriodKind(opt.id)}
                        className={`${UI_SEGMENT_ITEM} ${
                          periodKind === opt.id
                            ? "bg-white text-teal-800 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                )}

                {granularity === "half" && (
                  <div className={UI_SEGMENT_GROUP}>
                    {REPORT_PERIOD_OPTIONS.filter((o) =>
                      ["H1", "H2"].includes(o.id)
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPeriodKind(opt.id)}
                        className={`${UI_SEGMENT_ITEM} ${
                          periodKind === opt.id
                            ? "bg-white text-teal-800 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {opt.id === "H1" ? "상반기(1~6월)" : "하반기(7~12월)"}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
            {/* 기준 주일 / 선택 기간 안내 (2행 우측) */}
          {granularity === "daily" ? (
            <p className="text-xs text-slate-600 flex items-center gap-1.5 min-w-0 lg:ml-auto lg:text-right">
              <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              고른 날짜로 입력된 수입·지출만 모읍니다.
            </p>
          ) : granularity === "weekly" ? (
            <p className="text-xs text-slate-600 flex items-center gap-1.5 tabular-nums min-w-0 lg:ml-auto lg:text-right">
              <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>
                기준 주일:{" "}
                <strong className="text-slate-900">
                  {formatDotDate(weeklyRange.sundayISO)}
                </strong>{" "}
                · 기간 {weeklyRange.weekShortRange}
              </span>
            </p>
          ) : (
            <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 lg:ml-auto lg:justify-end lg:text-right">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              선택 기간: <strong>{selectedYear}년 {activePeriod.label}</strong> ·
              예산 기준:{" "}
              <strong
                className={
                  budgetSource === "carryover" || budgetSource === "none"
                    ? "text-amber-700"
                    : ""
                }
              >
                {budgetSourceLabel}
              </strong>{" "}
              <span
                className="text-slate-400"
                title="삭제 기록(휴지통)에 보관된 내역은 모든 결산 집계에서 자동 제외됩니다"
              >
                · 휴지통 내역 제외
              </span>
            </p>
          )}
        </div>
      </div>

      {/* 일일·주간 선택 시 전용 화면 + A4 인쇄 서식 */}
      {granularity === "daily" ? (
        <DailyFinanceReportSheet date={dailyDate} />
      ) : granularity === "weekly" ? (
        <WeeklyFinanceReportSheet
          ref={weeklyFinanceRef}
          sundayDate={weeklySundayDate}
          onChangeSundayDate={setWeeklySundayDate}
          availableSundays={availableSundays}
          hideTopBar
        />
      ) : (
        <>

      {/* 1. 통합 재정 요약 & 통장 잔액 대조 박스 (인쇄 시 1줄 강제 압축) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 print:p-3 space-y-4 print:space-y-2 break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 print:pb-1.5 border-b border-slate-300">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center no-print">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base print:text-xs font-bold text-slate-900">
                통합 재정 요약 &amp; 통장 잔액 대조
              </h2>
              <p className="text-[13px] print:text-[10px] text-slate-500">
                전기 이월금 + 당기 총 수입 - 당기 총 지출 = 차기 이월금(장부
                잔액)
              </p>
            </div>
          </div>

          {financeSummary.exactMatchNow ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 print:px-2 print:py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs print:text-[10px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              통장 실시간 잔액과 100% 일치
            </span>
          ) : financeSummary.ledgerMatchesBanks &&
            financeSummary.hasPostPeriodTx ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 print:px-2 print:py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs print:text-[10px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
              전체 장부·통장 일치 (기간 이후 거래 {financeSummary.postPeriodNet >= 0 ? "+" : ""}
              {formatKRW(financeSummary.postPeriodNet)}
              {financeSummary.laterAnchor && financeSummary.laterAnchor.gap !== 0
                ? ` · ${financeSummary.laterAnchor.year}년 확정 이월금 조정 ${
                    financeSummary.laterAnchor.gap > 0 ? "+" : ""
                  }${formatKRW(financeSummary.laterAnchor.gap)}`
                : ""}
              )
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 print:px-2 print:py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs print:text-[10px] font-bold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              통장 잔액 확인 필요 (차액{" "}
              {formatKRW(
                financeSummary.bankTotalNow - financeSummary.closingCarryover
              )}
              )
            </span>
          )}
        </div>

        {/* 주통장 결산 흐름 (인쇄 시 4칸/5칸 무조건 1줄 정렬) */}
        <div
          className={`grid grid-cols-2 gap-3 print:gap-2 ${
            showBuildingFundBox
              ? "lg:grid-cols-5 print:grid-cols-5"
              : "lg:grid-cols-4 print:grid-cols-4"
          }`}
        >
          <div className="rounded-xl bg-slate-50 border border-slate-300 p-3 print:p-2 min-w-0">
            <p className="text-[13px] print:text-[10px] font-semibold text-slate-600 whitespace-nowrap">
              전기 이월금
            </p>
            <p
              className={`${
                showBuildingFundBox
                  ? "text-base 2xl:text-lg"
                  : "text-lg sm:text-xl"
              } print:text-xs font-extrabold text-slate-900 tabular-nums mt-1 print:mt-0.5 whitespace-nowrap`}
            >
              {formatKRW(financeSummary.openingCarryover)}
            </p>
            <p className="text-[12px] print:text-[9.5px] text-slate-500 mt-0.5 truncate print:whitespace-normal print:overflow-visible print:text-[8.5px] print:leading-snug">
              {activePeriod.startMonth === 1
                ? financeSummary.openingAnchorYear === selectedYear
                  ? `${selectedYear}년 연초 확정 이월금`
                  : "주통장 기초 이월"
                : financeSummary.openingAnchorYear === selectedYear
                ? `확정 이월금 기준 ${activePeriod.startMonth - 1}월 말`
                : `${activePeriod.startMonth - 1}월 말 기준 이월`}
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3 print:p-2 min-w-0">
            <p className="text-[13px] print:text-[10px] font-semibold text-emerald-800 whitespace-nowrap">
              + 당기 총 수입
            </p>
            <p
              className={`${
                showBuildingFundBox
                  ? "text-base 2xl:text-lg"
                  : "text-lg sm:text-xl"
              } print:text-xs font-extrabold text-emerald-900 tabular-nums mt-1 print:mt-0.5 whitespace-nowrap`}
            >
              +{formatKRW(financeSummary.periodIncome)}
            </p>
            <p className="text-[12px] print:text-[9.5px] text-emerald-700/80 mt-0.5 tabular-nums truncate print:whitespace-normal print:overflow-visible print:text-[8.5px] print:leading-snug">
              내부(무명포함) {formatNum(incomeTableData.internal.periodTotal)} · 외부{" "}
              {formatNum(incomeTableData.external.periodTotal)}
              {incomeTableData.misc.periodTotal > 0
                ? ` · 기타 ${formatNum(incomeTableData.misc.periodTotal)}`
                : ""}
            </p>
          </div>

          <div className="rounded-xl bg-rose-50/60 border border-rose-200 p-3 print:p-2 min-w-0">
            <p className="text-[13px] print:text-[10px] font-semibold text-rose-800 whitespace-nowrap">
              - 당기 총 지출
            </p>
            <p
              className={`${
                showBuildingFundBox
                  ? "text-base 2xl:text-lg"
                  : "text-lg sm:text-xl"
              } print:text-xs font-extrabold text-rose-900 tabular-nums mt-1 print:mt-0.5 whitespace-nowrap`}
            >
              -{formatKRW(financeSummary.periodExpense)}
            </p>
            <p className="text-[12px] print:text-[9.5px] text-slate-500 mt-0.5 truncate print:whitespace-normal print:overflow-visible print:text-[8.5px] print:leading-snug">
              당기 수지{" "}
              <span
                className={
                  financeSummary.periodNet >= 0
                    ? "text-emerald-700 font-semibold"
                    : "text-rose-700 font-semibold"
                }
              >
                {financeSummary.periodNet >= 0 ? "+" : ""}
                {formatKRW(financeSummary.periodNet)}
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-slate-900 text-white p-3 print:p-2 min-w-0">
            <p className="text-[13px] print:text-[10px] font-semibold text-slate-300 whitespace-nowrap">
              = 최종 잔액 (주통장)
            </p>
            <p
              className={`${
                showBuildingFundBox
                  ? "text-base 2xl:text-lg"
                  : "text-lg sm:text-xl"
              } print:text-xs font-extrabold tabular-nums mt-1 print:mt-0.5 whitespace-nowrap`}
            >
              {formatKRW(financeSummary.closingCarryover)}
            </p>
            <p className="text-[12px] print:text-[9.5px] text-slate-400 mt-0.5 truncate print:whitespace-normal print:overflow-visible print:text-[8.5px] print:leading-snug">
              {selectedYear}년 {activePeriod.endMonth}월 말 기준
            </p>
          </div>

          {/* 반기(상/하반기) · 연간 결산 시에만 별도 분리 표시되는 건축기금 적립금 칸 */}
          {showBuildingFundBox && (
            <div className="col-span-2 lg:col-span-1 print:col-span-1 rounded-xl bg-indigo-50/80 border-2 border-indigo-300 p-3 print:p-2 min-w-0">
              <p className="text-[13px] print:text-[10px] font-bold text-indigo-900 whitespace-nowrap">
                건축기금 적립금
              </p>
              <p className="text-base 2xl:text-lg print:text-xs font-extrabold text-indigo-950 tabular-nums mt-1 print:mt-0.5 whitespace-nowrap">
                {formatKRW(buildingFundBalance)}
              </p>
              <p className="text-[12px] print:text-[9.5px] text-indigo-700 mt-0.5 truncate print:whitespace-normal print:overflow-visible print:text-[8.5px] print:leading-snug">
                {buildingFundAccount?.account.name ?? "건축기금 통장"} (별도 보관)
              </p>
            </div>
          )}
        </div>

        {/* 주통장 실시간 잔액 대조 스트립 */}
        <div className="rounded-xl bg-slate-50 border border-slate-300 px-4 py-3 print:px-3 print:py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs print:text-[10.5px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700">
              주통장 대조 기준:
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800">
              <span className="font-semibold">
                {primaryAccount?.account.name ?? "주통장"}
              </span>
              <span className="tabular-nums font-extrabold text-slate-900">
                {formatKRW(financeSummary.bankTotalNow)}
              </span>
            </span>
          </div>
          <div className="tabular-nums font-extrabold text-emerald-800">
            운영 잔액 {formatKRW(financeSummary.bankTotalNow)}
          </div>
        </div>
      </section>

      {/* 2. 수입 결산 vs 예산 비교표 (1페이지 내 수납 + 인쇄 가로 잘림 방지) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden print:overflow-visible print:break-inside-auto print:rounded-none">
        <div className="px-5 py-3.5 print:px-3 print:py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 bg-teal-50/40">
          <div>
            <h2 className="text-sm sm:text-base print:text-xs font-bold text-slate-900">
              1. 수입 결산 · 예산 비교표
            </h2>
            <p className="text-[13px] print:text-[10px] text-slate-500">
              내부 헌금(성도·무명 포함) · 외부 헌금(방문·후원) · 기타 수입 구분이 함께 집계됩니다
              {!showYtdColumn && " · 연초부터의 기간이므로 중복되는 연초 누계 열은 자동 생략됨"}
            </p>
          </div>
          <span className="text-xs print:text-[10.5px] tabular-nums font-bold text-teal-800">
            연간 예산 대비 {incomeTableData.total.budgetRate}%
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table
            className={`m-scroll-table w-full text-left border-collapse ${
              isCompactCols
                ? "text-[12.5px] print:text-[9.5px]"
                : "text-xs print:text-[10.5px]"
            }`}
          >
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300 text-slate-600 font-semibold">
                <th className="py-3 print:py-1.5 px-3 sm:px-4 print:px-2 whitespace-nowrap">
                  수입 항목
                </th>
                <th
                  className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap`}
                >
                  연간 예산
                </th>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`${thNumPx} text-right whitespace-nowrap ${
                      !showPeriodSumColumn
                        ? "bg-teal-50/50 text-teal-900"
                        : ""
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
                {showPeriodSumColumn && (
                  <th
                    className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap bg-teal-50/50 text-teal-900`}
                  >
                    기간 합계
                  </th>
                )}
                {showYtdColumn && (
                  <th
                    className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap`}
                  >
                    연초 누계
                  </th>
                )}
                <th
                  className={`py-3 print:py-1.5 ${endNumPx} text-right whitespace-nowrap`}
                >
                  예산 대비
                </th>
                <th
                  className={`py-3 print:py-1.5 ${endNumPx} text-right whitespace-nowrap`}
                >
                  구성비
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {/* 수입 합계 */}
              <tr className="bg-teal-50/70 font-bold text-slate-900 border-b border-teal-200/70">
                <td className="py-2.5 print:py-1 px-3 sm:px-4 print:px-2 whitespace-nowrap">
                  수입 합계
                </td>
                <td
                  className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-600`}
                >
                  {formatNum(incomeTableData.total.budget)}
                </td>
                {incomeTableData.total.colSums.map((val, idx) => (
                  <td
                    key={idx}
                    className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                      !showPeriodSumColumn
                        ? "text-teal-900 bg-teal-100/50"
                        : ""
                    }`}
                  >
                    {val > 0 ? formatNum(val) : "-"}
                  </td>
                ))}
                {showPeriodSumColumn && (
                  <td
                    className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-teal-900 bg-teal-100/50`}
                  >
                    {formatNum(incomeTableData.total.periodTotal)}
                  </td>
                )}
                {showYtdColumn && (
                  <td
                    className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                  >
                    {formatNum(incomeTableData.total.ytdTotal)}
                  </td>
                )}
                <td
                  className={`py-2.5 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-teal-800`}
                >
                  {incomeTableData.total.budgetRate}%
                </td>
                <td
                  className={`py-2.5 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap`}
                >
                  100%
                </td>
              </tr>

              {/* ㄴ 내부 헌금 (성도·무명 포함) */}
              <tr className="bg-slate-50/70 text-slate-700">
                <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 pl-5 sm:pl-6 print:pl-4 font-semibold whitespace-nowrap">
                  <span className="text-slate-400 mr-1">ㄴ</span>내부 헌금
                </td>
                <td className={`py-2 print:py-1 ${sumNumPx} text-right text-slate-300`}>
                  -
                </td>
                {incomeTableData.internal.colSums.map((val, idx) => (
                  <td
                    key={idx}
                    className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                      !showPeriodSumColumn ? "font-semibold bg-teal-50/30" : ""
                    }`}
                  >
                    {val > 0 ? formatNum(val) : "-"}
                  </td>
                ))}
                {showPeriodSumColumn && (
                  <td
                    className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap font-semibold bg-teal-50/30`}
                  >
                    {formatNum(incomeTableData.internal.periodTotal)}
                  </td>
                )}
                {showYtdColumn && (
                  <td
                    className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                  >
                    {formatNum(incomeTableData.internal.ytdTotal)}
                  </td>
                )}
                <td className={`py-2 print:py-1 ${endNumPx} text-right text-slate-300`}>
                  -
                </td>
                <td
                  className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-teal-700 font-semibold`}
                >
                  {incomeTableData.internal.shareRate}%
                </td>
              </tr>

              {/* ㄴ 외부 헌금 (방문·후원) */}
              <tr
                className={`bg-slate-50/70 text-slate-700 ${
                  incomeTableData.misc.periodTotal > 0 ||
                  incomeTableData.misc.ytdTotal > 0
                    ? ""
                    : "border-b-2 border-slate-300"
                }`}
              >
                <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 pl-5 sm:pl-6 print:pl-4 font-semibold whitespace-nowrap">
                  <span className="text-slate-400 mr-1">ㄴ</span>외부 헌금
                </td>
                <td className={`py-2 print:py-1 ${sumNumPx} text-right text-slate-300`}>
                  -
                </td>
                {incomeTableData.external.colSums.map((val, idx) => (
                  <td
                    key={idx}
                    className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                      !showPeriodSumColumn ? "font-semibold bg-teal-50/30" : ""
                    }`}
                  >
                    {val > 0 ? formatNum(val) : "-"}
                  </td>
                ))}
                {showPeriodSumColumn && (
                  <td
                    className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap font-semibold bg-teal-50/30`}
                  >
                    {formatNum(incomeTableData.external.periodTotal)}
                  </td>
                )}
                {showYtdColumn && (
                  <td
                    className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                  >
                    {formatNum(incomeTableData.external.ytdTotal)}
                  </td>
                )}
                <td className={`py-2 print:py-1 ${endNumPx} text-right text-slate-300`}>
                  -
                </td>
                <td
                  className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-sky-700 font-semibold`}
                >
                  {incomeTableData.external.shareRate}%
                </td>
              </tr>

              {/* ㄴ 기타 수입 (이자·회비 등) */}
              {(incomeTableData.misc.periodTotal > 0 ||
                incomeTableData.misc.ytdTotal > 0) && (
                <tr className="bg-slate-50/70 text-slate-700 border-b-2 border-slate-300">
                  <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 pl-5 sm:pl-6 print:pl-4 font-semibold whitespace-nowrap">
                    <span className="text-slate-400 mr-1">ㄴ</span>기타 수입
                  </td>
                  <td className={`py-2 print:py-1 ${sumNumPx} text-right text-slate-300`}>
                    -
                  </td>
                  {incomeTableData.misc.colSums.map((val, idx) => (
                    <td
                      key={idx}
                      className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                        !showPeriodSumColumn ? "font-semibold bg-teal-50/30" : ""
                      }`}
                    >
                      {val > 0 ? formatNum(val) : "-"}
                    </td>
                  ))}
                  {showPeriodSumColumn && (
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap font-semibold bg-teal-50/30`}
                    >
                      {formatNum(incomeTableData.misc.periodTotal)}
                    </td>
                  )}
                  {showYtdColumn && (
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                    >
                      {formatNum(incomeTableData.misc.ytdTotal)}
                    </td>
                  )}
                  <td className={`py-2 print:py-1 ${endNumPx} text-right text-slate-300`}>
                    -
                  </td>
                  <td
                    className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-slate-700 font-semibold`}
                  >
                    {incomeTableData.misc.shareRate}%
                  </td>
                </tr>
              )}

              {/* 항목별 수입 행 (클릭 시 기간 내 상세 거래 내역 드릴다운) */}
              {incomeTableData.rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => {
                    const matched = yearOfferings
                      .filter((o) => inPeriod(o.date) && o.categoryId === row.id)
                      .sort((a, b) => b.date.localeCompare(a.date));
                    setDrilldownModal({
                      title: `${row.name} 상세 내역`,
                      subtitle: `${selectedYear}년 ${activePeriod.label} · ${matched.length}건`,
                      kind: "수입",
                      rows: matched.map((o) => ({
                        id: o.id,
                        date: o.date,
                        label: row.isMisc
                          ? o.memo || o.donorName || row.name
                          : getOfferingDonorLabel(o, settings.offeringCategories),
                        memo: `[${o.method}]${
                          !row.isMisc && o.memo ? ` ${o.memo}` : ""
                        }`,
                        amount: o.amount,
                      })),
                    });
                  }}
                  title="클릭하여 기간 내 상세 거래 내역 보기"
                  className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                >
                  <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 font-bold text-slate-800 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span>{row.name}</span>
                      {row.isMisc && (
                        <span className="shrink-0 whitespace-nowrap text-[11px] print:text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          기타수입
                        </span>
                      )}
                    </span>
                  </td>
                  <td
                    className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-500`}
                  >
                    {row.budget > 0 ? formatNum(row.budget) : "-"}
                  </td>
                  {row.colSums.map((val, idx) => (
                    <td
                      key={idx}
                      className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                        !showPeriodSumColumn
                          ? "font-bold text-slate-900 bg-teal-50/25"
                          : "text-slate-600"
                      }`}
                    >
                      {val > 0 ? formatNum(val) : "-"}
                    </td>
                  ))}
                  {showPeriodSumColumn && (
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap font-bold text-slate-900 bg-teal-50/25`}
                    >
                      {row.periodTotal > 0 ? formatNum(row.periodTotal) : "-"}
                    </td>
                  )}
                  {showYtdColumn && (
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-700`}
                    >
                      {row.ytdTotal > 0 ? formatNum(row.ytdTotal) : "-"}
                    </td>
                  )}
                  <td
                    className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap font-semibold text-teal-700`}
                  >
                    {row.budget > 0 ? `${row.budgetRate}%` : "-"}
                  </td>
                  <td
                    className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-slate-600`}
                  >
                    {row.shareRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. 지출 결산 vs 예산 비교표 (인쇄 시 빈 여백 없이 이어서 · 행 단위로만 넘김, 머리글 반복) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden print:overflow-visible print:break-inside-auto print:rounded-none">
        <div className="px-5 py-3.5 print:px-3 print:py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80">
          <div>
            <h2 className="text-sm sm:text-base print:text-xs font-bold text-slate-900">
              2. 지출 결산 · 예산 비교표 (대분류 &gt; 중분류)
            </h2>
            <p className="text-[13px] print:text-[10px] text-slate-500">
              연간 예산 기준 집행률 85% 이상은{" "}
              <span className="text-amber-700 font-semibold">주의</span>, 100%는{" "}
              <span className="text-emerald-700 font-semibold">완료</span>, 100%
              초과는 <span className="text-rose-700 font-semibold">초과</span>로
              강조 표시됩니다
            </p>
          </div>
          <span className="text-xs print:text-[10.5px] tabular-nums font-bold text-slate-800">
            총 집행률 {formatExecRate(expenseTableData.total.ytdTotal, expenseTableData.total.budget)}
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table
            className={`m-scroll-table w-full text-left border-collapse ${
              isCompactCols
                ? "text-[12.5px] print:text-[9.5px]"
                : "text-xs print:text-[10.5px]"
            }`}
          >
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300 text-slate-600 font-semibold">
                <th className="py-3 print:py-1.5 px-3 sm:px-4 print:px-2 whitespace-nowrap">
                  대분류 · 중분류 항목
                </th>
                <th
                  className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap`}
                >
                  연간 예산
                </th>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`${thNumPx} text-right whitespace-nowrap ${
                      !showPeriodSumColumn
                        ? "bg-slate-100/80 text-slate-900"
                        : ""
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
                {showPeriodSumColumn && (
                  <th
                    className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap bg-slate-100/80 text-slate-900`}
                  >
                    기간 합계
                  </th>
                )}
                {showYtdColumn && (
                  <th
                    className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap`}
                  >
                    연초 누계
                  </th>
                )}
                <th
                  className={`py-3 print:py-1.5 ${sumNumPx} text-right whitespace-nowrap`}
                  title="연간 예산 − 연초 누계 집행액 (초과 집행은 마이너스)"
                >
                  예산 잔액
                </th>
                <th
                  className={`py-3 print:py-1.5 ${endNumPx} text-right whitespace-nowrap`}
                >
                  예산 대비
                </th>
                <th
                  className={`py-3 print:py-1.5 ${endNumPx} text-right whitespace-nowrap`}
                >
                  구성비
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {/* 지출 합계 */}
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-2.5 print:py-1 px-3 sm:px-4 print:px-2 whitespace-nowrap">
                  지출 합계
                </td>
                <td
                  className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-300`}
                >
                  {formatNum(expenseTableData.total.budget)}
                </td>
                {expenseTableData.total.colSums.map((val, idx) => (
                  <td
                    key={idx}
                    className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                      !showPeriodSumColumn ? "bg-slate-800" : ""
                    }`}
                  >
                    {val > 0 ? formatNum(val) : "-"}
                  </td>
                ))}
                {showPeriodSumColumn && (
                  <td
                    className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap bg-slate-800`}
                  >
                    {formatNum(expenseTableData.total.periodTotal)}
                  </td>
                )}
                {showYtdColumn && (
                  <td
                    className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                  >
                    {formatNum(expenseTableData.total.ytdTotal)}
                  </td>
                )}
                <td
                  className={`py-2.5 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap ${
                    expenseTableData.total.remaining < 0
                      ? "text-rose-300"
                      : "text-slate-100"
                  }`}
                >
                  {formatRemaining(
                    expenseTableData.total.budget,
                    expenseTableData.total.remaining
                  )}
                </td>
                <td
                  className={`py-2.5 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-teal-300`}
                >
                  {formatExecRate(expenseTableData.total.ytdTotal, expenseTableData.total.budget)}
                </td>
                <td
                  className={`py-2.5 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap`}
                >
                  100%
                </td>
              </tr>

              {expenseTableData.groups.map((grp) => (
                <React.Fragment key={grp.groupName}>
                  {/* 대분류 소계 헤더 행 */}
                  <tr className="bg-slate-100/75 font-bold text-slate-900 border-t border-slate-300">
                    <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 whitespace-nowrap">
                      {grp.groupName}
                    </td>
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-600`}
                    >
                      {grp.budget > 0 ? formatNum(grp.budget) : "-"}
                    </td>
                    {grp.colSums.map((val, idx) => (
                      <td
                        key={idx}
                        className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                          !showPeriodSumColumn ? "bg-slate-200/40" : ""
                        }`}
                      >
                        {val > 0 ? formatNum(val) : "-"}
                      </td>
                    ))}
                    {showPeriodSumColumn && (
                      <td
                        className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap bg-slate-200/40`}
                      >
                        {grp.periodTotal > 0 ? formatNum(grp.periodTotal) : "-"}
                      </td>
                    )}
                    {showYtdColumn && (
                      <td
                        className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap`}
                      >
                        {grp.ytdTotal > 0 ? formatNum(grp.ytdTotal) : "-"}
                      </td>
                    )}
                    <td
                      className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap ${
                        grp.remaining < 0 ? "text-rose-700" : "text-slate-700"
                      }`}
                    >
                      {formatRemaining(grp.budget, grp.remaining)}
                    </td>
                    <td
                      className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap`}
                    >
                      <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
                        {renderExecutionBadge(grp.ytdTotal, grp.budget)}
                        <span
                          className={execTextClass(grp.ytdTotal, grp.budget, "text-slate-800")}
                        >
                          {formatExecRate(grp.ytdTotal, grp.budget)}
                        </span>
                      </div>
                    </td>
                    <td
                      className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-slate-700`}
                    >
                      {grp.shareRate}%
                    </td>
                  </tr>

                  {/* 중분류 행 (클릭 시 기간 내 상세 지출 내역 드릴다운) */}
                  {grp.children.map((row) => {
                    const barPct = Math.min(100, Math.max(0, row.budgetRate));
                    const execSt = getExecStatus(row.ytdTotal, row.budget);
                    const barColor = execSt ? EXEC_BAR[execSt] : "bg-teal-500";
                    return (
                      <tr
                        key={row.id}
                        onClick={() => {
                          const matched = yearExpenses
                            .filter(
                              (e) => inPeriod(e.date) && e.categoryId === row.id
                            )
                            .sort((a, b) => b.date.localeCompare(a.date));
                          setDrilldownModal({
                            title: `${grp.groupName} > ${row.name} 상세 내역`,
                            subtitle: `${selectedYear}년 ${activePeriod.label} · ${matched.length}건`,
                            kind: "지출",
                            rows: matched.map((e) => ({
                              id: e.id,
                              date: e.date,
                              label: getExpenseSubItem(e) || row.name,
                              memo: e.reportHighlight ? "특이사항" : "",
                              amount: e.amount,
                            })),
                          });
                        }}
                        title="클릭하여 기간 내 상세 지출 내역 보기"
                        className={`cursor-pointer transition-colors ${
                          execSt === "over"
                            ? "bg-rose-50/40 hover:bg-rose-50/80"
                            : "hover:bg-rose-50/30"
                        }`}
                      >
                        <td className="py-2 print:py-1 px-3 sm:px-4 print:px-2 pl-5 sm:pl-6 print:pl-4 text-slate-700 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span className="text-slate-300">└</span>
                            <span className="font-medium">{row.name}</span>
                            {row.taxType !== "일반" && (
                              <span
                                className={`shrink-0 whitespace-nowrap text-[11px] print:text-[8.5px] font-semibold px-1.5 py-0.5 rounded ${
                                  row.taxType === "과세"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {row.taxType}
                              </span>
                            )}
                          </span>
                        </td>
                        <td
                          className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-500`}
                        >
                          {row.budget > 0 ? formatNum(row.budget) : "-"}
                        </td>
                        {row.colSums.map((val, idx) => (
                          <td
                            key={idx}
                            className={`${tdNumPx} text-right tabular-nums whitespace-nowrap ${
                              !showPeriodSumColumn
                                ? "font-semibold text-slate-900 bg-slate-50/50"
                                : "text-slate-600"
                            }`}
                          >
                            {val > 0 ? formatNum(val) : "-"}
                          </td>
                        ))}
                        {showPeriodSumColumn && (
                          <td
                            className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap font-semibold text-slate-900 bg-slate-50/50`}
                          >
                            {row.periodTotal > 0
                              ? formatNum(row.periodTotal)
                              : "-"}
                          </td>
                        )}
                        {showYtdColumn && (
                          <td
                            className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap text-slate-700`}
                          >
                            {row.ytdTotal > 0 ? formatNum(row.ytdTotal) : "-"}
                          </td>
                        )}
                        <td
                          className={`py-2 print:py-1 ${sumNumPx} text-right tabular-nums whitespace-nowrap ${
                            row.remaining < 0
                              ? "text-rose-700 font-semibold"
                              : "text-slate-600"
                          }`}
                        >
                          {formatRemaining(row.budget, row.remaining)}
                        </td>
                        <td className={`py-2 print:py-1 ${endNumPx} whitespace-nowrap`}>
                          <div className="space-y-1">
                            <div className="flex items-center justify-end gap-1 tabular-nums font-semibold whitespace-nowrap">
                              {renderExecutionBadge(row.ytdTotal, row.budget)}
                              <span
                                className={execTextClass(row.ytdTotal, row.budget, "text-slate-700")}
                              >
                                {formatExecRate(row.ytdTotal, row.budget)}
                              </span>
                            </div>
                            {row.budget > 0 && (
                              <div className="w-full h-1 rounded-full bg-slate-100 overflow-hidden print:hidden">
                                <div
                                  className={`h-full rounded-full ${barColor}`}
                                  style={{ width: `${barPct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-2 print:py-1 ${endNumPx} text-right tabular-nums whitespace-nowrap text-slate-500`}
                        >
                          {row.shareRate}%
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3-1. 주요 고액 · 예산 초과 지출 체크 (한 줄 설명 · 인쇄 포함 선택) */}
      <MajorExpenseCheckCard
        selectedYear={selectedYear}
        startMonth={activePeriod.startMonth}
        endMonth={activePeriod.endMonth}
        periodLabel={activePeriod.label}
        yearExpenses={yearExpenses}
        defaultIncludeInPrint={granularity === "annual" || granularity === "half"}
      />

      {/* 4. 결산 특이사항 자동 해설 섹션 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-3.5 break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-300">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center no-print">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                결산 특이사항 자동 해설 ({highlightItems.length}건)
              </h2>
              <p className="text-[13px] text-slate-500">
                헌금·지출 입력 시 &apos;결산 보고서 특이사항으로 표시&apos;를
                체크한 주요 내역을 자동으로 정리합니다
              </p>
            </div>
          </div>

          <div className="no-print inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-300">
            <button
              type="button"
              onClick={() => setHighlightScope("period")}
              className={`px-2.5 py-1 rounded-md text-[13px] font-semibold ${
                highlightScope === "period"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500"
              }`}
            >
              선택 기간 ({activePeriod.shortLabel})
            </button>
            <button
              type="button"
              onClick={() => setHighlightScope("annual")}
              className={`px-2.5 py-1 rounded-md text-[13px] font-semibold ${
                highlightScope === "annual"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500"
              }`}
            >
              {selectedYear}년 전체
            </button>
          </div>
        </div>

        {highlightItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 space-y-1">
            <FileText className="w-6 h-6 text-slate-300 mx-auto" />
            <p>해당 기간에 특이사항으로 표시된 재정 내역이 없습니다.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {highlightItems.map((item) => (
              <li
                key={item.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`shrink-0 mt-0.5 text-[12px] font-bold px-2 py-0.5 rounded-md border ${
                      item.kind === "수입"
                        ? "bg-teal-50 text-teal-800 border-teal-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {item.kind}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="tabular-nums text-slate-400">
                        {item.date}
                      </span>
                      <span className="font-bold text-slate-900">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {item.memo}
                    </p>
                  </div>
                </div>
                <span
                  className={`tabular-nums text-sm font-extrabold shrink-0 ${
                    item.kind === "수입" ? "text-teal-800" : "text-slate-900"
                  }`}
                >
                  {item.kind === "수입" ? "+" : "-"}
                  {formatKRW(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 차기 예산안 시뮬레이터 모달 */}
      <NextYearBudgetModal
        isOpen={isSimulatorOpen}
        baseYear={selectedYear}
        onClose={() => setIsSimulatorOpen(false)}
        onApplied={(msg) => showToast(msg)}
      />

      {/* 항목 클릭 시 기간 내 상세 거래 내역 드릴다운 모달 */}
      {drilldownModal && (
        <div
          className="no-print fixed inset-0 lg:left-64 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDrilldownModal(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-300 shadow-xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {drilldownModal.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {drilldownModal.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldownModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              {drilldownModal.rows.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  해당 기간에 기록된 거래 내역이 없습니다.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
                      <th className="py-2 px-3">일자</th>
                      <th className="py-2 px-3">
                        {drilldownModal.kind === "수입"
                          ? "헌금자 / 내역"
                          : "지출 내용"}
                      </th>
                      <th className="py-2 px-3">비고</th>
                      <th className="py-2 px-3 text-right">금액</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 tabular-nums">
                    {drilldownModal.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {formatDotDate(r.date)}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {r.label}
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-500">
                          {r.memo || "-"}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold whitespace-nowrap ${
                            drilldownModal.kind === "수입"
                              ? "text-teal-800"
                              : "text-rose-800"
                          }`}
                        >
                          {formatKRW(r.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-300 font-extrabold text-slate-900 tabular-nums">
                      <td colSpan={3} className="py-2.5 px-3">
                        합계 ({drilldownModal.rows.length}건)
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {formatKRW(
                          drilldownModal.rows.reduce((s, r) => s + r.amount, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
