"use client";

import {
  addDaysISO,
  getChurchWeek,
  getFinanceWeekBasis,
  type WeekBasis,
} from "@/lib/church-week";
import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  Download,
  Printer,
  CheckCircle2,
  Flag,
  Landmark,
  Info,
  X,
} from "lucide-react";
import {
  formatDotDate,
  formatKoreanDate,
  formatKRW,
  formatShortDate,
  getOfferingCategoryKind,
  getOperatingBalanceInfo,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import { getYearBudget } from "@/modules/settings/year-budgets";
import {
  computeOperatingBalance,
  todayISOForBalance,
} from "@/modules/finance/opening-balance";
import { getOfferingDonorLabel } from "@/modules/offerings/donor-label";
import { getExpenseSubItem } from "@/modules/expenses/memo";

export interface WeeklyFinanceReportHandle {
  printLedger: () => void;
  printDetail: () => void;
  exportCsv: () => void;
}

interface WeeklyFinanceReportSheetProps {
  sundayDate: string;
  onChangeSundayDate: (next: string) => void;
  availableSundays: string[];
  hideTopBar?: boolean;
}

type WeeklyPrintMode = "ledger" | "detail";

/**
 * 기준 주간 계산 규칙 (교회 설정의 재정 주간 기준)
 * - 선택한 기준 주일 S (예: 2026-12-13) → 월요일~주일이면 12.07 ~ 12.13, 주일~토요일이면 12.13 ~ 12.19
 * - 금주 수입·지출 모두 그 주간의 시작일 ~ 끝날 사이 발생분
 * - 전주 이월금: 시작일 전날까지의 누적 주통장 잔액
 *   => 전주 이월금 + 금주 수입 - 금주 지출 === 금주 마감 잔액(차기 이월금)
 * - 예산 · 연초누계는 기준 주일 S의 해 1월 1일부터 주간 끝날까지. 주일~토요일 교회의 연말 주간(12.27 ~ 1.2)은
 *   끝날이 새해로 넘어가므로 12월 31일까지만 더함 (새해 1~2일 내역은 새해 누계에 들어감)
 * (함수 이름은 호환을 위해 유지, exp* 필드도 같은 주간 범위를 가리킵니다)
 */
export function getWeeklyAccountingRangeA(anchorISO: string, basis: WeekBasis) {
  const wk = getChurchWeek(anchorISO, basis);
  const sundayISO = wk.sundayISO;
  const year = Number(sundayISO.slice(0, 4));
  return {
    sundayISO,
    weekStartISO: wk.startISO,
    weekEndISO: wk.endISO,
    expStartISO: wk.startISO,
    expEndISO: wk.endISO,
    year,
    yearStartISO: `${year}-01-01`,
    /** 연초누계 마감일 — 주간 끝날과 그해 12월 31일 중 이른 날 */
    ytdEndISO: wk.endISO.slice(0, 4) === String(year) ? wk.endISO : `${year}-12-31`,
    /** 두 해에 걸친 주간 (12.28 ~ 1.3 또는 12.27 ~ 1.2) */
    crossesYear: wk.startISO.slice(0, 4) !== wk.endISO.slice(0, 4),
    periodSummaryLabel: `기준 주일: ${formatDotDate(sundayISO)} · 기간 ${wk.shortRange}`,
    /** 시작일 전날 (전주 이월금 마감일) */
    prevEndISO: addDaysISO(wk.startISO, -1),
    weekShortRange: wk.shortRange,
    expShortRange: wk.shortRange,
  };
}

function fmtNum(n: number) {
  return Math.round(n).toLocaleString("ko-KR");
}

function fmtSigned(n: number) {
  const r = Math.round(n);
  if (r > 0) return `+${r.toLocaleString("ko-KR")}`;
  return r.toLocaleString("ko-KR");
}

interface DrilldownModalState {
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
}

export const WeeklyFinanceReportSheet = forwardRef<
  WeeklyFinanceReportHandle,
  WeeklyFinanceReportSheetProps
>(function WeeklyFinanceReportSheet(
  { sundayDate, onChangeSundayDate, availableSundays, hideTopBar = false },
  ref
) {
  const { settings, offerings, expenses, verifiedOfferingDates } =
    useChurchStore();
  const [printMode, setPrintMode] = useState<WeeklyPrintMode>("ledger");
  const [weeklyNote, setWeeklyNote] = useState("");
  const [drilldown, setDrilldown] = useState<DrilldownModalState | null>(null);

  const weekBasis = getFinanceWeekBasis(settings);
  const range = useMemo(
    () => getWeeklyAccountingRangeA(sundayDate, weekBasis),
    [sundayDate, weekBasis]
  );

  const { primaryAccount, buildingFundAccount, operatingBalance } = useMemo(
    () =>
      getOperatingBalanceInfo(
        settings.bankAccounts,
        offerings,
        expenses,
        settings.yearlyOpeningBalances
      ),
    [settings.bankAccounts, settings.yearlyOpeningBalances, offerings, expenses]
  );

  const reportData = useMemo(() => {
    const operatingInitial = primaryAccount?.account.initialBalance ?? 0;
    const isOp = (accountId: string) =>
      !buildingFundAccount || accountId !== buildingFundAccount.account.id;

    const opOfferings = offerings.filter((o) => isOp(o.accountId));
    const opExpenses = expenses.filter((e) => isOp(e.accountId));

    // 전주 이월금 = 시작일 전날까지의 누적 잔액 (수입·지출 모두 < 시작일)
    //  - 연초 확정 이월금이 있는 연도는 그 금액 + 그해 1/1 이후 흐름으로 계산 (과거 연도 오차 미반영)
    //  - 확정 이월금 기준점은 주간 끝날까지 시작된 연도 → 차기 이월금(끝날 마감)이 현재 잔액 체계와 같은 기준이 됨
    const openingBalance = computeOperatingBalance({
      initialBalance: operatingInitial,
      yearlyOpeningBalances: settings.yearlyOpeningBalances,
      offerings: opOfferings,
      expenses: opExpenses,
      include: () => true,
      incomeBefore: range.weekStartISO,
      expenseBefore: range.expStartISO,
      anchorLimit: range.weekEndISO,
    }).balance;

    // 연초 이월금 (1월 1일 시작 주통장 잔액 — 확정값이 있으면 확정값)
    const yearOpeningBalance = computeOperatingBalance({
      initialBalance: operatingInitial,
      yearlyOpeningBalances: settings.yearlyOpeningBalances,
      offerings: opOfferings,
      expenses: opExpenses,
      include: () => true,
      incomeBefore: range.yearStartISO,
      expenseBefore: range.yearStartISO,
      anchorLimit: range.yearStartISO,
    }).balance;

    // 금주 수입·지출 (주간 시작일 ~ 끝날)
    const weekOfferings = opOfferings
      .filter((o) => o.date >= range.weekStartISO && o.date <= range.weekEndISO)
      .sort((a, b) => a.date.localeCompare(b.date));
    const weekExpenses = opExpenses
      .filter(
        (e) => e.date >= range.expStartISO && e.date <= range.expEndISO
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const reportYear = Number(range.sundayISO.slice(0, 4));

    // 연초 누계 (수입·지출: 1/1 ~ 주간 끝날, 그해 12/31까지)
    const ytdOfferings = opOfferings.filter(
      (o) => o.date >= range.yearStartISO && o.date <= range.ytdEndISO
    );
    const ytdExpenses = opExpenses.filter(
      (e) => e.date >= range.yearStartISO && e.date <= range.ytdEndISO
    );

    // 설정 항목 + 삭제된 구 항목 모두 보존
    const knownOffIds = new Set(settings.offeringCategories.map((c) => c.id));
    const legacyOffCats: {
      id: string;
      name: string;
      kind: ReturnType<typeof getOfferingCategoryKind>;
      annualBudget: number;
    }[] = [];
    for (const o of ytdOfferings) {
      if (
        !knownOffIds.has(o.categoryId) &&
        !legacyOffCats.some((c) => c.id === o.categoryId)
      ) {
        const name = o.categoryName?.trim() || "(구) 기타헌금";
        legacyOffCats.push({
          id: o.categoryId,
          name,
          kind: getOfferingCategoryKind({ id: o.categoryId, name }),
          annualBudget: 0,
        });
      }
    }

    const allOffCats = [
      ...settings.offeringCategories.map((c) => ({
        id: c.id,
        name: c.name,
        kind: getOfferingCategoryKind(c),
        annualBudget: getYearBudget(settings, "offering", c, reportYear),
      })),
      ...legacyOffCats,
    ];

    const buildIncomeRow = (cat: (typeof allOffCats)[number]) => {
      const wkMatched = weekOfferings.filter((o) => o.categoryId === cat.id);
      const ytdMatched = ytdOfferings.filter((o) => o.categoryId === cat.id);
      const sanctuary = wkMatched
        .filter((o) => o.method === "성전")
        .reduce((s, o) => s + o.amount, 0);
      const account = wkMatched
        .filter((o) => o.method === "계좌")
        .reduce((s, o) => s + o.amount, 0);
      const weekTotal = sanctuary + account;
      const ytdTotal = ytdMatched.reduce((s, o) => s + o.amount, 0);
      const budget = cat.annualBudget;
      return {
        id: cat.id,
        name: cat.name,
        kind: cat.kind,
        count: wkMatched.length,
        sanctuary,
        account,
        total: weekTotal,
        ytdTotal,
        budget,
        remaining: budget - ytdTotal,
        items: wkMatched,
      };
    };

    const allOfferingRows = allOffCats
      .filter((c) => c.kind !== "non_donation")
      .map(buildIncomeRow);
    const allMiscRows = allOffCats
      .filter((c) => c.kind === "non_donation")
      .map(buildIncomeRow);

    // 금주 미발생(0건·0원) 항목 자동 제외 — 실제 발생 항목만 표시
    const activeOfferingRows = allOfferingRows.filter(
      (r) => r.count > 0 || r.total > 0
    );
    const activeMiscRows = allMiscRows.filter(
      (r) => r.count > 0 || r.total > 0
    );

    // 대계정 소계는 연간 전체 항목 기준(미발생 항목의 예산·연초누계 포함) 정확히 유지
    const offeringSubTotal = {
      count: allOfferingRows.reduce((s, r) => s + r.count, 0),
      sanctuary: allOfferingRows.reduce((s, r) => s + r.sanctuary, 0),
      account: allOfferingRows.reduce((s, r) => s + r.account, 0),
      total: allOfferingRows.reduce((s, r) => s + r.total, 0),
      ytdTotal: allOfferingRows.reduce((s, r) => s + r.ytdTotal, 0),
      budget: allOfferingRows.reduce((s, r) => s + r.budget, 0),
    };

    const totalIncomeBudget = allOffCats.reduce((s, c) => s + c.annualBudget, 0);
    const weekIncome = weekOfferings.reduce((s, o) => s + o.amount, 0);
    const ytdIncome = ytdOfferings.reduce((s, o) => s + o.amount, 0);
    const weekSanctuaryTotal = weekOfferings
      .filter((o) => o.method === "성전")
      .reduce((s, o) => s + o.amount, 0);
    const weekAccountTotal = weekOfferings
      .filter((o) => o.method === "계좌")
      .reduce((s, o) => s + o.amount, 0);

    // 지출 대분류 > 중분류 (금주 미발생 0원 항목 제외, 소계/총계는 전체 기준 유지)
    const expGroupOrder: string[] = [];
    for (const c of settings.expenseCategories) {
      if (!expGroupOrder.includes(c.groupName)) expGroupOrder.push(c.groupName);
    }

    const allExpenseGroups = expGroupOrder.map((gName) => {
      const allChildren = settings.expenseCategories
        .filter((c) => c.groupName === gName)
        .map((c) => {
          const wkMatched = weekExpenses.filter((e) => e.categoryId === c.id);
          const wkSum = wkMatched.reduce((s, e) => s + e.amount, 0);
          const ytdSum = ytdExpenses
            .filter((e) => e.categoryId === c.id)
            .reduce((s, e) => s + e.amount, 0);
          const budget = getYearBudget(settings, "expense", c, reportYear);
          return {
            id: c.id,
            name: c.name,
            budget,
            weekCount: wkMatched.length,
            weekTotal: wkSum,
            ytdTotal: ytdSum,
            remaining: budget - ytdSum,
            items: wkMatched,
          };
        });
      const activeChildren = allChildren.filter(
        (c) => c.weekCount > 0 || c.weekTotal > 0
      );
      const budget = allChildren.reduce((s, c) => s + c.budget, 0);
      const weekTotal = allChildren.reduce((s, c) => s + c.weekTotal, 0);
      const ytdTotal = allChildren.reduce((s, c) => s + c.ytdTotal, 0);
      return {
        groupName: gName,
        budget,
        weekTotal,
        ytdTotal,
        remaining: budget - ytdTotal,
        children: activeChildren,
      };
    });

    // 삭제된 구 지출 항목 보존
    const knownExpIds = new Set(settings.expenseCategories.map((c) => c.id));
    const legacyExpMap = new Map<
      string,
      {
        id: string;
        name: string;
        weekCount: number;
        weekTotal: number;
        ytdTotal: number;
        items: typeof weekExpenses;
      }
    >();
    for (const e of ytdExpenses) {
      if (!knownExpIds.has(e.categoryId)) {
        const cur = legacyExpMap.get(e.categoryId) ?? {
          id: e.categoryId,
          name: e.categoryName || "(구) 기타지출",
          weekCount: 0,
          weekTotal: 0,
          ytdTotal: 0,
          items: [],
        };
        cur.ytdTotal += e.amount;
        if (e.date >= range.expStartISO && e.date <= range.expEndISO) {
          cur.weekCount += 1;
          cur.weekTotal += e.amount;
          cur.items.push(e);
        }
        legacyExpMap.set(e.categoryId, cur);
      }
    }
    if (legacyExpMap.size > 0) {
      const legacyAll = Array.from(legacyExpMap.values()).map((x) => ({
        id: x.id,
        name: x.name,
        budget: 0,
        weekCount: x.weekCount,
        weekTotal: x.weekTotal,
        ytdTotal: x.ytdTotal,
        remaining: -x.ytdTotal,
        items: x.items,
      }));
      const legacyActive = legacyAll.filter(
        (c) => c.weekCount > 0 || c.weekTotal > 0
      );
      allExpenseGroups.push({
        groupName: "기타(구 항목)",
        budget: 0,
        weekTotal: legacyAll.reduce((s, c) => s + c.weekTotal, 0),
        ytdTotal: legacyAll.reduce((s, c) => s + c.ytdTotal, 0),
        remaining: -legacyAll.reduce((s, c) => s + c.ytdTotal, 0),
        children: legacyActive,
      });
    }

    // 금주 실제 지출이 발생한 대분류·중분류만 표시
    const activeExpenseGroups = allExpenseGroups.filter(
      (g) => g.children.length > 0
    );

    const totalExpenseBudget = settings.expenseCategories.reduce(
      (s, c) => s + getYearBudget(settings, "expense", c, reportYear),
      0
    );
    const weekExpense = weekExpenses.reduce((s, e) => s + e.amount, 0);
    const ytdExpense = ytdExpenses.reduce((s, e) => s + e.amount, 0);
    const weekNet = weekIncome - weekExpense;
    const closingBalance = openingBalance + weekIncome - weekExpense;
    // 연초누계 칸의 차기 이월금: 주간이 새해로 넘어가면 그해 12월 31일 잔액 (좌우 합계가 맞도록)
    const ytdClosingBalance =
      range.ytdEndISO === range.weekEndISO
        ? closingBalance
        : yearOpeningBalance + ytdIncome - ytdExpense;

    // 현재 시점 주통장 실시간 잔액과 비교
    const currentOperatingBalance = operatingBalance;
    const postPeriodNet =
      opOfferings
        .filter((o) => o.date > range.weekEndISO)
        .reduce((s, o) => s + o.amount, 0) -
      opExpenses
        .filter((e) => e.date > range.expEndISO)
        .reduce((s, e) => s + e.amount, 0);
    // 이 주 이후 연도에 연초 확정 이월금이 있으면 그 차이(확정 이월금 조정)를 따로 반영
    const chainedNow = computeOperatingBalance({
      initialBalance: operatingInitial,
      yearlyOpeningBalances: settings.yearlyOpeningBalances,
      offerings: opOfferings,
      expenses: opExpenses,
      include: () => true,
      anchorLimit: range.weekEndISO,
    }).balance;
    const nowWithAnchors = computeOperatingBalance({
      initialBalance: operatingInitial,
      yearlyOpeningBalances: settings.yearlyOpeningBalances,
      offerings: opOfferings,
      expenses: opExpenses,
      include: () => true,
      anchorLimit: todayISOForBalance(),
    }).balance;
    const laterOpeningGap = nowWithAnchors - chainedNow;
    const exactMatchNow = closingBalance === currentOperatingBalance;
    const ledgerMatchesBanks =
      closingBalance + postPeriodNet + laterOpeningGap === currentOperatingBalance;

    const highlights: string[] = [];
    for (const o of weekOfferings) {
      if (o.reportHighlight) {
        highlights.push(
          `[수입] ${o.categoryName} ${formatKRW(o.amount)} (${
            o.memo || o.bulletinName || o.donorName
          })`
        );
      }
    }
    for (const e of weekExpenses) {
      if (e.reportHighlight) {
        highlights.push(
          `[지출] ${e.categoryName}${
            getExpenseSubItem(e) ? ` · ${getExpenseSubItem(e)}` : ""
          } ${formatKRW(e.amount)}`
        );
      }
    }

    return {
      openingBalance,
      yearOpeningBalance,
      activeOfferingRows,
      activeMiscRows,
      offeringSubTotal,
      totalIncomeBudget,
      weekIncome,
      ytdIncome,
      weekIncomeCount: weekOfferings.length,
      weekSanctuaryTotal,
      weekAccountTotal,
      activeExpenseGroups,
      totalExpenseBudget,
      weekExpenses,
      weekExpense,
      ytdExpense,
      weekNet,
      closingBalance,
      ytdClosingBalance,
      currentOperatingBalance,
      postPeriodNet,
      exactMatchNow,
      ledgerMatchesBanks,
      laterOpeningGap,
      highlights,
    };
  }, [
    primaryAccount,
    buildingFundAccount,
    operatingBalance,
    offerings,
    expenses,
    range.sundayISO,
    range.expStartISO,
    range.expEndISO,
    range.weekStartISO,
    range.weekEndISO,
    range.yearStartISO,
    range.ytdEndISO,
    settings,
    settings.offeringCategories,
    settings.expenseCategories,
  ]);

  const isVerified = Boolean(verifiedOfferingDates[range.sundayISO]);

  const handlePrint = (mode: WeeklyPrintMode) => {
    flushSync(() => {
      setPrintMode(mode);
    });
    window.setTimeout(() => {
      window.print();
    }, 40);
  };

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [
      [
        `${settings.officialName} 주계표 (${formatKoreanDate(
          range.sundayISO
        )} · ${range.periodSummaryLabel})`,
      ]
        .map(esc)
        .join(","),
      [
        "전주이월금",
        reportData.openingBalance,
        "금주수입합계",
        reportData.weekIncome,
        "금주지출합계",
        reportData.weekExpense,
        "금주수지",
        reportData.weekNet,
        "차기이월금(주통장)",
        reportData.closingBalance,
      ]
        .map(esc)
        .join(","),
      "",
      ["[수입지부]", "예산액", "주계(금주)", "연초누계", "예산-누계"]
        .map(esc)
        .join(","),
    ];

    lines.push(
      [
        "헌금 수입 (대계정)",
        reportData.offeringSubTotal.budget,
        reportData.offeringSubTotal.total,
        reportData.offeringSubTotal.ytdTotal,
        reportData.offeringSubTotal.budget -
          reportData.offeringSubTotal.ytdTotal,
      ]
        .map(esc)
        .join(",")
    );
    for (const r of reportData.activeOfferingRows) {
      lines.push(
        [`  ${r.name}`, r.budget, r.total, r.ytdTotal, r.remaining]
          .map(esc)
          .join(",")
      );
    }
    for (const r of reportData.activeMiscRows) {
      lines.push(
        [`${r.name} (기타수입)`, r.budget, r.total, r.ytdTotal, r.remaining]
          .map(esc)
          .join(",")
      );
    }
    lines.push(
      [
        "수입 소계 (연간 전체 기준)",
        reportData.totalIncomeBudget,
        reportData.weekIncome,
        reportData.ytdIncome,
        reportData.totalIncomeBudget - reportData.ytdIncome,
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "전주 이월금",
        "",
        reportData.openingBalance,
        reportData.yearOpeningBalance,
        "",
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "수입 합계 (소계+이월금)",
        "",
        reportData.weekIncome + reportData.openingBalance,
        reportData.ytdIncome + reportData.yearOpeningBalance,
        "",
      ]
        .map(esc)
        .join(",")
    );

    lines.push("");
    lines.push(
      ["[지출지부]", "예산액", "주계(금주)", "연초누계", "예산-누계"]
        .map(esc)
        .join(",")
    );
    for (const g of reportData.activeExpenseGroups) {
      lines.push(
        [g.groupName, g.budget, g.weekTotal, g.ytdTotal, g.remaining]
          .map(esc)
          .join(",")
      );
      for (const c of g.children) {
        lines.push(
          [`  ${c.name}`, c.budget, c.weekTotal, c.ytdTotal, c.remaining]
            .map(esc)
            .join(",")
        );
      }
    }
    lines.push(
      [
        "지출 소계 (연간 전체 기준)",
        reportData.totalExpenseBudget,
        reportData.weekExpense,
        reportData.ytdExpense,
        reportData.totalExpenseBudget - reportData.ytdExpense,
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "차기 이월금(주통장 잔액)",
        "",
        reportData.closingBalance,
        reportData.ytdClosingBalance,
        "",
      ]
        .map(esc)
        .join(",")
    );
    lines.push(
      [
        "지출 합계 (소계+차기이월금)",
        "",
        reportData.weekExpense + reportData.closingBalance,
        reportData.ytdExpense + reportData.ytdClosingBalance,
        "",
      ]
        .map(esc)
        .join(",")
    );

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_주계표_${range.sundayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useImperativeHandle(ref, () => ({
    printLedger: () => handlePrint("ledger"),
    printDetail: () => handlePrint("detail"),
    exportCsv: () => handleExportCsv(),
  }));

  return (
    <div className="space-y-5">
      {/* 출력 양식별 자동 용지 방향(@page) 주입 */}
      <style>{`
        @media print {
          @page {
            size: ${printMode === "ledger" ? "A4 landscape" : "A4 portrait"};
            margin: ${printMode === "ledger" ? "8mm" : "10mm"};
          }
        }
      `}</style>

      {/* 상단 기준 주일 선택 & 출력 버튼 바 (단독 사용 시에만 표시; SettlementReportTab 내부에서는 상단 1칸 카드에 통합) */}
      {!hideTopBar && (
        <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm px-4 py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <DateBadgePicker
                value={range.sundayISO}
                onChange={onChangeSundayDate}
                ariaLabel="주간 재정 보고서 기준 주일"
                badgeText={
                  availableSundays[0] === range.sundayISO
                    ? "최근 주일"
                    : undefined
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
                      range.sundayISO === d
                        ? "bg-teal-700 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {formatShortDate(d)}
                  </button>
                ))}
              </div>
              {isVerified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  검산 완료
                </span>
              )}
            </div>

            <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5 min-w-0 max-w-full md:shrink-0 whitespace-nowrap">
              <button
                type="button"
                onClick={() => handlePrint("ledger")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                주계표 인쇄
              </button>
              <button
                type="button"
                onClick={() => handlePrint("detail")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                상세 인쇄
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-600 flex items-center gap-1.5 tabular-nums">
            <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>
              기준 주일: <strong className="text-slate-900">{formatDotDate(range.sundayISO)}</strong> · 기간 {range.weekShortRange}
            </span>
          </p>
        </div>
      )}

      {/* ===================================================================== */}
      {/* [모니터뷰 전용 — print:hidden] 월간·분기·반기·연간과 통일된 웹 카드/표 폼 */}
      {/* ===================================================================== */}
      <div className="print:hidden space-y-5">
        {/* 1. 통합 재정 요약 & 통장 잔액 대조 */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-300">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  주간 재정 요약 &amp; 통장 잔액 대조 (주계표)
                </h2>
                <p className="text-[13px] text-slate-500 tabular-nums">
                  {range.periodSummaryLabel}
                </p>
                {range.crossesYear && (
                  <p className="text-[13px] font-semibold text-amber-800 break-keep">
                    해가 바뀌는 주입니다. 예산과 연초누계는 {range.year}년 내역만 더합니다.
                  </p>
                )}
              </div>
            </div>

            {reportData.exactMatchNow ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                주통장 실시간 잔액과 100% 일치
              </span>
            ) : reportData.ledgerMatchesBanks ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
                장부·주통장 일치 (이후 거래 {fmtSigned(reportData.postPeriodNet)}원
                {reportData.laterOpeningGap !== 0
                  ? ` · 확정 이월금 조정 ${fmtSigned(reportData.laterOpeningGap)}원`
                  : ""}
                )
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-300 p-3.5">
              <p className="text-[13px] font-semibold text-slate-600">
                전주 이월금
              </p>
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-1">
                {formatKRW(reportData.openingBalance)}
              </p>
              <p className="text-[12px] text-slate-500 mt-0.5 tabular-nums">
                {formatShortDate(range.prevEndISO)} 마감 주통장 잔액
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3.5">
              <p className="text-[13px] font-semibold text-emerald-800">
                + 금주 총 수입 ({range.weekShortRange})
              </p>
              <p className="text-lg sm:text-xl font-extrabold text-emerald-900 tabular-nums mt-1">
                +{formatKRW(reportData.weekIncome)}
              </p>
              <p className="text-[12px] text-emerald-700/90 mt-0.5 tabular-nums">
                성전 {fmtNum(reportData.weekSanctuaryTotal)} · 계좌{" "}
                {fmtNum(reportData.weekAccountTotal)} ({reportData.weekIncomeCount}건)
              </p>
            </div>

            <div className="rounded-xl bg-rose-50/60 border border-rose-200 p-3.5">
              <p className="text-[13px] font-semibold text-rose-800">
                - 금주 총 지출 ({range.expShortRange})
              </p>
              <p className="text-lg sm:text-xl font-extrabold text-rose-900 tabular-nums mt-1">
                -{formatKRW(reportData.weekExpense)}
              </p>
              <p className="text-[12px] text-slate-600 mt-0.5 tabular-nums">
                금주 수지{" "}
                <span
                  className={
                    reportData.weekNet >= 0
                      ? "text-emerald-700 font-bold"
                      : "text-rose-700 font-bold"
                  }
                >
                  {fmtSigned(reportData.weekNet)}원
                </span>{" "}
                ({reportData.weekExpenses.length}건)
              </p>
            </div>

            <div className="rounded-xl bg-slate-900 text-white p-3.5">
              <p className="text-[13px] font-semibold text-slate-300">
                = 차기 이월금 (주통장)
              </p>
              <p className="text-lg sm:text-xl font-extrabold tabular-nums mt-1">
                {formatKRW(reportData.closingBalance)}
              </p>
              <p className="text-[12px] text-slate-400 mt-0.5 truncate">
                {primaryAccount?.account.name ?? "주통장"} 기준
              </p>
            </div>
          </div>
        </section>

        {/* 2. 금주 수입 내역 (발생 항목만 + 예산·누계·잔액) */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-300 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                1. 금주 수입 내역 (주계표 · 수입지부)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {range.weekShortRange} 기간 발생한 수입 항목만 표시됩니다. 항목 행을 클릭하면 상세 내역을 확인할 수 있습니다.
              </p>
            </div>
            <span className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full tabular-nums">
              금주 {reportData.weekIncomeCount}건 · {formatKRW(reportData.weekIncome)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="m-scroll-table w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 text-xs">
                  <th className="py-2.5 px-4 font-bold">수입 계정명</th>
                  <th className="py-2.5 px-3 text-right font-bold">연간 예산</th>
                  <th className="py-2.5 px-3 text-right font-bold bg-teal-50/70 text-teal-900">
                    주계(금주)
                  </th>
                  <th className="py-2.5 px-3 text-right font-bold">연초 누계</th>
                  <th className="py-2.5 px-3 text-right font-bold">예산-누계</th>
                  <th className="py-2.5 px-4 text-right font-bold">성전 / 계좌</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {reportData.activeOfferingRows.length === 0 &&
                reportData.activeMiscRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-sm text-slate-400"
                    >
                      {range.weekShortRange} 기간에 입력된 수입 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  <>
                    {reportData.activeOfferingRows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() =>
                          setDrilldown({
                            title: `${r.name} 상세 내역`,
                            subtitle: `${range.weekShortRange} 수입 · ${r.count}건`,
                            kind: "수입",
                            rows: r.items.map((o) => ({
                              id: o.id,
                              date: o.date,
                              label: getOfferingDonorLabel(o, settings.offeringCategories),
                              memo: `[${o.method}]${o.memo ? ` ${o.memo}` : ""}`,
                              amount: o.amount,
                            })),
                          })
                        }
                        className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {r.name}
                          <span className="ml-1.5 text-xs font-normal text-slate-500">
                            ({r.count}건)
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600">
                          {r.budget > 0 ? formatKRW(r.budget) : "-"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-teal-900 bg-teal-50/30">
                          {formatKRW(r.total)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-800 font-semibold">
                          {formatKRW(r.ytdTotal)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            r.budget > 0 && r.remaining < 0
                              ? "text-emerald-700"
                              : "text-slate-600"
                          }`}
                        >
                          {r.budget > 0 ? formatKRW(r.remaining) : "-"}
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs text-slate-600">
                          성전 {fmtNum(r.sanctuary)} / 계좌 {fmtNum(r.account)}
                        </td>
                      </tr>
                    ))}

                    {reportData.activeMiscRows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() =>
                          setDrilldown({
                            title: `${r.name} (기타수입) 상세 내역`,
                            subtitle: `${range.weekShortRange} · ${r.count}건`,
                            kind: "수입",
                            rows: r.items.map((o) => ({
                              id: o.id,
                              date: o.date,
                              label: o.memo || o.donorName || r.name,
                              memo: `[${o.method}]`,
                              amount: o.amount,
                            })),
                          })
                        }
                        className="bg-slate-50/60 hover:bg-teal-50/40 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-800">
                          {r.name}
                          <span className="ml-1.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            기타수입
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600">
                          {r.budget > 0 ? formatKRW(r.budget) : "-"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900 bg-teal-50/20">
                          {formatKRW(r.total)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-800 font-semibold">
                          {formatKRW(r.ytdTotal)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600">
                          {r.budget > 0 ? formatKRW(r.remaining) : "-"}
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs text-slate-600">
                          성전 {fmtNum(r.sanctuary)} / 계좌 {fmtNum(r.account)}
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-teal-50/70 border-t-2 border-slate-300 font-extrabold text-slate-900 tabular-nums">
                  <td className="py-3 px-4">
                    수입 총계
                    <span className="hidden md:inline text-xs font-normal text-slate-500">
                      {" "}(연초 누계·예산은 전체 항목 기준)
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatKRW(reportData.totalIncomeBudget)}
                  </td>
                  <td className="py-3 px-3 text-right text-teal-900">
                    {formatKRW(reportData.weekIncome)}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatKRW(reportData.ytdIncome)}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatKRW(
                      reportData.totalIncomeBudget - reportData.ytdIncome
                    )}
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-teal-900">
                    성전 {fmtNum(reportData.weekSanctuaryTotal)} / 계좌{" "}
                    {fmtNum(reportData.weekAccountTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="md:hidden px-4 py-2 border-t border-slate-200 text-[11px] text-slate-500 truncate">
            ※ 수입 총계의 연초 누계·예산은 전체 항목 기준
          </p>
        </section>

        {/* 3. 금주 지출 내역 (발생 항목별 예산·누계 + 상세 내역) */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-300 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                2. 금주 지출 내역 (주계표 · 지출지부)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {range.expShortRange} 기간 발생한 지출 항목만 표시됩니다. 항목 행을 클릭하면 상세 내역을 확인할 수 있습니다.
              </p>
            </div>
            <span className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full tabular-nums">
              금주 {reportData.weekExpenses.length}건 ·{" "}
              {formatKRW(reportData.weekExpense)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="m-scroll-table w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 text-xs">
                  <th className="py-2.5 px-4 font-bold">지출 계정명 (대분류 · 중분류)</th>
                  <th className="py-2.5 px-3 text-right font-bold">연간 예산</th>
                  <th className="py-2.5 px-3 text-right font-bold bg-rose-50/70 text-rose-900">
                    주계(금주)
                  </th>
                  <th className="py-2.5 px-3 text-right font-bold">연초 누계</th>
                  <th className="py-2.5 px-4 text-right font-bold">예산-누계 (잔액)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {reportData.activeExpenseGroups.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-sm text-slate-400"
                    >
                      {range.expShortRange} 기간에 입력된 지출 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  reportData.activeExpenseGroups.map((g) => (
                    <React.Fragment key={g.groupName}>
                      <tr className="bg-slate-100/80 font-extrabold text-slate-900">
                        <td className="py-2 px-4">{g.groupName}</td>
                        <td className="py-2 px-3 text-right text-slate-700">
                          {g.budget > 0 ? formatKRW(g.budget) : "-"}
                        </td>
                        <td className="py-2 px-3 text-right text-rose-900 bg-rose-50/40">
                          {formatKRW(g.weekTotal)}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-800">
                          {formatKRW(g.ytdTotal)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right ${
                            g.remaining < 0 ? "text-rose-700" : "text-slate-700"
                          }`}
                        >
                          {g.budget > 0 ? formatKRW(g.remaining) : "-"}
                        </td>
                      </tr>
                      {g.children.map((c) => (
                        <tr
                          key={c.id}
                          onClick={() =>
                            setDrilldown({
                              title: `${g.groupName} > ${c.name} 상세 내역`,
                              subtitle: `${range.expShortRange} 지출 · ${c.weekCount}건`,
                              kind: "지출",
                              rows: c.items.map((e) => ({
                                id: e.id,
                                date: e.date,
                                label: getExpenseSubItem(e) || c.name,
                                memo: g.groupName,
                                amount: e.amount,
                              })),
                            })
                          }
                          className="hover:bg-rose-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 pl-8 pr-4 text-slate-800 font-medium">
                            ㄴ {c.name}
                            <span className="ml-1.5 text-xs text-slate-500">
                              ({c.weekCount}건)
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600">
                            {c.budget > 0 ? formatKRW(c.budget) : "-"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-rose-800 bg-rose-50/20">
                            {formatKRW(c.weekTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700">
                            {formatKRW(c.ytdTotal)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-semibold ${
                              c.remaining < 0
                                ? "text-rose-700"
                                : "text-slate-600"
                            }`}
                          >
                            {c.budget > 0 ? formatKRW(c.remaining) : "-"}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-rose-50/70 border-t-2 border-slate-300 font-extrabold text-slate-900 tabular-nums">
                  <td className="py-3 px-4">
                    지출 총계
                    <span className="hidden md:inline text-xs font-normal text-slate-500">
                      {" "}(연초 누계·예산은 전체 항목 기준)
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatKRW(reportData.totalExpenseBudget)}
                  </td>
                  <td className="py-3 px-3 text-right text-rose-900">
                    {formatKRW(reportData.weekExpense)}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatKRW(reportData.ytdExpense)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right ${
                      reportData.totalExpenseBudget - reportData.ytdExpense < 0
                        ? "text-rose-700"
                        : "text-slate-900"
                    }`}
                  >
                    {formatKRW(
                      reportData.totalExpenseBudget - reportData.ytdExpense
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="md:hidden px-4 py-2 border-t border-slate-200 text-[11px] text-slate-500 truncate">
            ※ 지출 총계의 연초 누계·예산은 전체 항목 기준
          </p>

          {/* 금주 지출 개별 거래 리스트 */}
          {reportData.weekExpenses.length > 0 && (
            <div className="border-t border-slate-300 bg-slate-50/50 px-5 py-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-700">
                금주 개별 지출 내역 ({range.expShortRange} ·{" "}
                {reportData.weekExpenses.length}건)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {reportData.weekExpenses.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-500 tabular-nums mr-1.5">
                        {formatShortDate(e.date)}
                      </span>
                      <span className="font-bold text-slate-800 mr-1.5">
                        [{e.categoryName}]
                      </span>
                      {getExpenseSubItem(e) && (
                        <span className="text-slate-600 truncate">{getExpenseSubItem(e)}</span>
                      )}
                    </div>
                    <span className="font-extrabold text-rose-800 tabular-nums shrink-0">
                      {formatKRW(e.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 4. 결산 특이사항 및 주간 비고 */}
        <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-3">
          <div className="flex items-center gap-1.5">
            <Flag className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              3. 결산 특이사항 및 주간 비고
            </h2>
          </div>

          {reportData.highlights.length > 0 && (
            <ul className="space-y-1 text-sm text-slate-700 bg-amber-50/60 border border-amber-200 rounded-xl p-3">
              {reportData.highlights.map((h, i) => (
                <li key={i} className="tabular-nums">
                  • {h}
                </li>
              ))}
            </ul>
          )}

          <textarea
            value={weeklyNote}
            onChange={(e) => setWeeklyNote(e.target.value)}
            rows={2}
            placeholder="주계표·주간 상세 보고서 인쇄 시 하단에 함께 남길 참고 메모가 있으면 입력하세요. (예: 계좌이체 1건 차주 정산 예정)"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-500 resize-none"
          />
        </section>
      </div>

      {/* ===================================================================== */}
      {/* [인쇄 전용 — hidden print:block] 출력 맞춤형 A4 1페이지 서식           */}
      {/* ===================================================================== */}
      {printMode === "ledger" ? (
        <article className="hidden print:block bg-white text-slate-900 space-y-2.5">
          {/* 상단 헤더: 좌 교회명 | 중앙 주계표 제목 | 우 3칸 결재란 */}
          <div className="border-b-2 border-slate-900 pb-2 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-700">
                {settings.officialName || settings.shortName}
              </p>
              <p className="text-[10px] text-slate-600 mt-0.5 tabular-nums">
                {range.periodSummaryLabel}
              </p>
            </div>

            <div className="text-center">
              <h1 className="text-lg font-extrabold text-slate-950 tracking-tight whitespace-nowrap">
                주계표 ({formatKoreanDate(range.sundayISO)})
              </h1>
              <p className="text-[9.5px] text-slate-500 tabular-nums">
                {range.year}년 회계 · 작성일 {formatDotDate(getTodayISO())} (단위: 원 · 금주 발생 항목만 표시)
              </p>
            </div>

            <div className="flex justify-end">
              <table className="border-collapse border border-slate-600 text-[10px] text-center shrink-0">
                <tbody>
                  <tr className="bg-slate-100">
                    <td className="border border-slate-600 px-2.5 py-1 font-bold whitespace-nowrap min-w-[70px]">
                      담당
                    </td>
                    <td className="border border-slate-600 px-2.5 py-1 font-bold whitespace-nowrap min-w-[70px]">
                      재정부장
                    </td>
                    <td className="border border-slate-600 px-2.5 py-1 font-bold whitespace-nowrap min-w-[70px]">
                      담임목사
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-600 h-8 min-w-[70px]" />
                    <td className="border border-slate-600 h-8 min-w-[70px]" />
                    <td className="border border-slate-600 h-8 min-w-[70px]" />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 좌·우 2단 대칭 회계표: 수 입 지 부 | 지 출 지 부 */}
          <div className="grid grid-cols-2 gap-3 items-start">
            {/* 좌측: 수 입 지 부 */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[11px] font-extrabold text-teal-950 tracking-widest">
                  수 입 지 부 ({range.weekShortRange})
                </h2>
                <span className="text-[9.5px] text-slate-600 tabular-nums">
                  금주 {reportData.weekIncomeCount}건 · 연초누계{" "}
                  {formatKRW(reportData.ytdIncome)}
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-500 text-[9.5px]">
                <thead>
                  <tr className="bg-teal-50 text-slate-900">
                    <th className="border border-slate-400 py-1 px-1.5 text-left whitespace-nowrap">
                      수입 계정명
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      예산액
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap bg-teal-100/70">
                      주계(금주)
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      연초 누계
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      예산-누계
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  <tr className="bg-slate-100 font-extrabold text-slate-900">
                    <td className="border border-slate-300 py-0.5 px-1.5 whitespace-nowrap">
                      헌금 수입
                    </td>
                    <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap">
                      {reportData.offeringSubTotal.budget > 0
                        ? fmtNum(reportData.offeringSubTotal.budget)
                        : "-"}
                    </td>
                    <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap bg-teal-50/50">
                      {reportData.offeringSubTotal.total > 0
                        ? fmtNum(reportData.offeringSubTotal.total)
                        : "-"}
                    </td>
                    <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.offeringSubTotal.ytdTotal)}
                    </td>
                    <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap">
                      {reportData.offeringSubTotal.budget > 0
                        ? fmtNum(
                            reportData.offeringSubTotal.budget -
                              reportData.offeringSubTotal.ytdTotal
                          )
                        : "-"}
                    </td>
                  </tr>

                  {reportData.activeOfferingRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border border-slate-300 py-2 text-center text-slate-400"
                      >
                        금주 발생 헌금 항목 없음
                      </td>
                    </tr>
                  ) : (
                    reportData.activeOfferingRows.map((r) => (
                      <tr key={r.id}>
                        <td className="border border-slate-300 py-0.5 pl-3 pr-1.5 text-slate-800 whitespace-nowrap">
                          {r.name}
                        </td>
                        <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-600 whitespace-nowrap">
                          {r.budget > 0 ? fmtNum(r.budget) : "-"}
                        </td>
                        <td className="border border-slate-300 py-0.5 px-1.5 text-right font-bold text-teal-900 bg-teal-50/20 whitespace-nowrap">
                          {fmtNum(r.total)}
                        </td>
                        <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-700 whitespace-nowrap">
                          {fmtNum(r.ytdTotal)}
                        </td>
                        <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-600 whitespace-nowrap">
                          {r.budget > 0 ? fmtNum(r.remaining) : "-"}
                        </td>
                      </tr>
                    ))
                  )}

                  {reportData.activeMiscRows.map((r) => (
                    <tr key={r.id} className="bg-slate-50/70">
                      <td className="border border-slate-300 py-0.5 px-1.5 font-semibold text-slate-800 whitespace-nowrap">
                        {r.name} (기타)
                      </td>
                      <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-600 whitespace-nowrap">
                        {r.budget > 0 ? fmtNum(r.budget) : "-"}
                      </td>
                      <td className="border border-slate-300 py-0.5 px-1.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {fmtNum(r.total)}
                      </td>
                      <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-700 whitespace-nowrap">
                        {fmtNum(r.ytdTotal)}
                      </td>
                      <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-600 whitespace-nowrap">
                        {r.budget > 0 ? fmtNum(r.remaining) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="tabular-nums">
                  <tr className="bg-teal-50 font-extrabold text-slate-900">
                    <td className="border border-slate-400 py-1 px-1.5 whitespace-nowrap">
                      소 계 (전체 기준)
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.totalIncomeBudget)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-teal-950 whitespace-nowrap">
                      {fmtNum(reportData.weekIncome)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.ytdIncome)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.totalIncomeBudget - reportData.ytdIncome)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-slate-800">
                    <td className="border border-slate-400 py-1 px-1.5 whitespace-nowrap">
                      전주 이월금
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-slate-400">
                      -
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.openingBalance)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.yearOpeningBalance)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-slate-400">
                      -
                    </td>
                  </tr>
                  <tr className="bg-slate-200 font-extrabold text-slate-950">
                    <td className="border border-slate-500 py-1 px-1.5 whitespace-nowrap">
                      합 계 (소계+이월금)
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.totalIncomeBudget)}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.weekIncome + reportData.openingBalance)}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(
                        reportData.ytdIncome + reportData.yearOpeningBalance
                      )}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right text-slate-500">
                      -
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* 우측: 지 출 지 부 */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[11px] font-extrabold text-rose-950 tracking-widest">
                  지 출 지 부 ({range.expShortRange})
                </h2>
                <span className="text-[9.5px] text-slate-600 tabular-nums">
                  금주 {reportData.weekExpenses.length}건 · 연초누계{" "}
                  {formatKRW(reportData.ytdExpense)}
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-500 text-[9.5px]">
                <thead>
                  <tr className="bg-rose-50 text-slate-900">
                    <th className="border border-slate-400 py-1 px-1.5 text-left whitespace-nowrap">
                      지출 계정명
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      예산액
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap bg-rose-100/70">
                      주계(금주)
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      연초 누계
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      예산-누계
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {reportData.activeExpenseGroups.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border border-slate-300 py-4 text-center text-slate-400"
                      >
                        금주({range.expShortRange}) 발생 지출 항목 없음
                      </td>
                    </tr>
                  ) : (
                    reportData.activeExpenseGroups.map((g) => (
                      <React.Fragment key={g.groupName}>
                        <tr className="bg-slate-100 font-extrabold text-slate-900">
                          <td className="border border-slate-300 py-0.5 px-1.5 whitespace-nowrap">
                            {g.groupName}
                          </td>
                          <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap">
                            {g.budget > 0 ? fmtNum(g.budget) : "-"}
                          </td>
                          <td className="border border-slate-300 py-0.5 px-1.5 text-right text-rose-900 bg-rose-50/40 whitespace-nowrap">
                            {fmtNum(g.weekTotal)}
                          </td>
                          <td className="border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap">
                            {fmtNum(g.ytdTotal)}
                          </td>
                          <td
                            className={`border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap ${
                              g.remaining < 0 ? "text-rose-700" : ""
                            }`}
                          >
                            {g.budget > 0 ? fmtNum(g.remaining) : "-"}
                          </td>
                        </tr>
                        {g.children.map((c) => (
                          <tr key={c.id}>
                            <td className="border border-slate-300 py-0.5 pl-3 pr-1.5 text-slate-800 whitespace-nowrap">
                              {c.name}
                            </td>
                            <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-600 whitespace-nowrap">
                              {c.budget > 0 ? fmtNum(c.budget) : "-"}
                            </td>
                            <td className="border border-slate-300 py-0.5 px-1.5 text-right font-bold text-rose-800 bg-rose-50/20 whitespace-nowrap">
                              {fmtNum(c.weekTotal)}
                            </td>
                            <td className="border border-slate-300 py-0.5 px-1.5 text-right text-slate-700 whitespace-nowrap">
                              {fmtNum(c.ytdTotal)}
                            </td>
                            <td
                              className={`border border-slate-300 py-0.5 px-1.5 text-right whitespace-nowrap ${
                                c.remaining < 0
                                  ? "text-rose-700 font-bold"
                                  : "text-slate-600"
                              }`}
                            >
                              {c.budget > 0 ? fmtNum(c.remaining) : "-"}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
                <tfoot className="tabular-nums">
                  <tr className="bg-rose-50 font-extrabold text-slate-900">
                    <td className="border border-slate-400 py-1 px-1.5 whitespace-nowrap">
                      소 계 (전체 기준)
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.totalExpenseBudget)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-rose-950 whitespace-nowrap">
                      {fmtNum(reportData.weekExpense)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.ytdExpense)}
                    </td>
                    <td
                      className={`border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap ${
                        reportData.totalExpenseBudget - reportData.ytdExpense <
                        0
                          ? "text-rose-700"
                          : ""
                      }`}
                    >
                      {fmtNum(
                        reportData.totalExpenseBudget - reportData.ytdExpense
                      )}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-slate-800">
                    <td className="border border-slate-400 py-1 px-1.5 whitespace-nowrap">
                      차기 이월금(주통장)
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-slate-400">
                      -
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.closingBalance)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.ytdClosingBalance)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right text-slate-400">
                      -
                    </td>
                  </tr>
                  <tr className="bg-slate-200 font-extrabold text-slate-950">
                    <td className="border border-slate-500 py-1 px-1.5 whitespace-nowrap">
                      합 계 (소계+차기이월)
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(reportData.totalExpenseBudget)}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(
                        reportData.weekExpense + reportData.closingBalance
                      )}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right whitespace-nowrap">
                      {fmtNum(
                        reportData.ytdExpense + reportData.ytdClosingBalance
                      )}
                    </td>
                    <td className="border border-slate-500 py-1 px-1.5 text-right text-slate-500">
                      -
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 맨 아래 1줄 총괄 요약 바 */}
          <div className="grid grid-cols-5 gap-1.5 pt-2 border-t-2 border-slate-800 break-inside-avoid">
            <div className="rounded border border-slate-400 bg-slate-50 px-2.5 py-1.5">
              <p className="text-[9.5px] font-bold text-slate-600">전주 이월금</p>
              <p className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                {formatKRW(reportData.openingBalance)}
              </p>
            </div>
            <div className="rounded border border-teal-300 bg-teal-50 px-2.5 py-1.5">
              <p className="text-[9.5px] font-bold text-teal-800">
                금주 수입합계 ({range.weekShortRange})
              </p>
              <p className="text-xs font-extrabold text-teal-950 tabular-nums mt-0.5">
                +{formatKRW(reportData.weekIncome)}
              </p>
            </div>
            <div className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5">
              <p className="text-[9.5px] font-bold text-rose-800">
                금주 지출합계 ({range.expShortRange})
              </p>
              <p className="text-xs font-extrabold text-rose-950 tabular-nums mt-0.5">
                -{formatKRW(reportData.weekExpense)}
              </p>
            </div>
            <div className="rounded border border-slate-400 bg-white px-2.5 py-1.5">
              <p className="text-[9.5px] font-bold text-slate-600">
                금주 수지 (수입-지출)
              </p>
              <p
                className={`text-xs font-extrabold tabular-nums mt-0.5 ${
                  reportData.weekNet >= 0
                    ? "text-emerald-800"
                    : "text-rose-800"
                }`}
              >
                {fmtSigned(reportData.weekNet)}원
              </p>
            </div>
            <div className="rounded border-2 border-slate-900 bg-slate-900 text-white px-2.5 py-1.5">
              <p className="text-[9.5px] font-bold text-slate-300">
                차기 이월금 (주통장)
              </p>
              <p className="text-xs font-extrabold tabular-nums mt-0.5">
                {formatKRW(reportData.closingBalance)}
              </p>
            </div>
          </div>

          {(reportData.highlights.length > 0 || weeklyNote.trim()) && (
            <div className="pt-1 text-[9.5px] text-slate-700 border-t border-slate-300">
              <strong>비고:</strong>{" "}
              {[...reportData.highlights, weeklyNote.trim()]
                .filter(Boolean)
                .join(" / ")}
            </div>
          )}
        </article>
      ) : (
        <article className="hidden print:block bg-white text-slate-900 space-y-3">
          {/* A4 세로 1페이지: 주간 상세 (성전·계좌·지출) */}
          <div className="border-b-2 border-slate-900 pb-2.5 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                {settings.officialName} 재정부
              </p>
              <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
                {settings.shortName} 주간 상세 재정 보고서
              </h1>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums font-semibold">
                {range.periodSummaryLabel} · 작성일: {formatDotDate(getTodayISO())}
              </p>
            </div>

            <table className="border-collapse border border-slate-600 text-[10.5px] text-center shrink-0">
              <tbody>
                <tr className="bg-slate-100">
                  <td className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[72px]">
                    담당
                  </td>
                  <td className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[72px]">
                    재정부장
                  </td>
                  <td className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[72px]">
                    담임목사
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-600 h-9 min-w-[72px]" />
                  <td className="border border-slate-600 h-9 min-w-[72px]" />
                  <td className="border border-slate-600 h-9 min-w-[72px]" />
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="rounded border border-slate-400 bg-slate-50 p-2">
              <p className="text-[10px] font-bold text-slate-600">전주 이월금</p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                {formatKRW(reportData.openingBalance)}
              </p>
            </div>
            <div className="rounded border border-teal-300 bg-teal-50 p-2">
              <p className="text-[10px] font-bold text-teal-800">
                + 금주 총 수입 ({range.weekShortRange})
              </p>
              <p className="text-sm font-extrabold text-teal-950 tabular-nums mt-0.5">
                +{formatKRW(reportData.weekIncome)}
              </p>
            </div>
            <div className="rounded border border-rose-300 bg-rose-50 p-2">
              <p className="text-[10px] font-bold text-rose-800">
                - 금주 총 지출 ({range.expShortRange})
              </p>
              <p className="text-sm font-extrabold text-rose-950 tabular-nums mt-0.5">
                -{formatKRW(reportData.weekExpense)}
              </p>
            </div>
            <div className="rounded bg-slate-900 text-white p-2">
              <p className="text-[10px] font-bold text-slate-300">
                = 차기 이월금 (주통장)
              </p>
              <p className="text-sm font-extrabold tabular-nums mt-0.5">
                {formatKRW(reportData.closingBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-start">
            <div className="space-y-1">
              <h2 className="text-xs font-extrabold text-slate-900">
                1. 금주 수입 내역 (성전·계좌)
              </h2>
              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 py-1 px-1.5 text-left">
                      항목
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right">
                      성전
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right">
                      계좌
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right">
                      합계
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {reportData.activeOfferingRows.map((r) => (
                    <tr key={r.id}>
                      <td className="border border-slate-300 py-1 px-1.5 font-semibold">
                        {r.name} ({r.count})
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">
                        {r.sanctuary > 0 ? fmtNum(r.sanctuary) : "-"}
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">
                        {r.account > 0 ? fmtNum(r.account) : "-"}
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right font-bold">
                        {fmtNum(r.total)}
                      </td>
                    </tr>
                  ))}
                  {reportData.activeMiscRows.map((r) => (
                    <tr key={r.id} className="bg-slate-50">
                      <td className="border border-slate-300 py-1 px-1.5 font-semibold">
                        {r.name} (기타)
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">
                        {r.sanctuary > 0 ? fmtNum(r.sanctuary) : "-"}
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right">
                        {r.account > 0 ? fmtNum(r.account) : "-"}
                      </td>
                      <td className="border border-slate-300 py-1 px-1.5 text-right font-bold">
                        {fmtNum(r.total)}
                      </td>
                    </tr>
                  ))}
                  {reportData.activeOfferingRows.length === 0 &&
                    reportData.activeMiscRows.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="border border-slate-300 py-4 text-center text-slate-400"
                        >
                          금주 수입 없음
                        </td>
                      </tr>
                    )}
                </tbody>
                <tfoot className="tabular-nums">
                  <tr className="bg-teal-50 font-extrabold">
                    <td className="border border-slate-400 py-1 px-1.5">
                      수입 총계
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right">
                      {fmtNum(reportData.weekSanctuaryTotal)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right">
                      {fmtNum(reportData.weekAccountTotal)}
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right">
                      {fmtNum(reportData.weekIncome)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="space-y-1">
              <h2 className="text-xs font-extrabold text-slate-900">
                2. 금주 지출 상세 ({range.expShortRange})
              </h2>
              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 py-1 px-1.5 text-left w-12">
                      일자
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-left">
                      분류 · 내용
                    </th>
                    <th className="border border-slate-400 py-1 px-1.5 text-right w-20">
                      금액
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {reportData.weekExpenses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="border border-slate-300 py-4 text-center text-slate-400"
                      >
                        금주 지출 없음
                      </td>
                    </tr>
                  ) : (
                    reportData.weekExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="border border-slate-300 py-1 px-1.5 whitespace-nowrap">
                          {formatShortDate(e.date)}
                        </td>
                        <td className="border border-slate-300 py-1 px-1.5">
                          <strong>{e.categoryName}</strong>
                          {getExpenseSubItem(e) ? ` · ${getExpenseSubItem(e)}` : ""}
                        </td>
                        <td className="border border-slate-300 py-1 px-1.5 text-right font-bold">
                          {fmtNum(e.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="tabular-nums">
                  <tr className="bg-rose-50 font-extrabold">
                    <td
                      colSpan={2}
                      className="border border-slate-400 py-1 px-1.5"
                    >
                      지출 총계 ({reportData.weekExpenses.length}건)
                    </td>
                    <td className="border border-slate-400 py-1 px-1.5 text-right">
                      {fmtNum(reportData.weekExpense)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="border-t border-slate-400 pt-2 text-[10.5px] text-slate-700 space-y-1">
            <p className="font-bold text-slate-900">3. 결산 특이사항 및 비고</p>
            {reportData.highlights.length > 0 && (
              <ul className="space-y-0.5">
                {reportData.highlights.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
            )}
            <p>{weeklyNote.trim() || "특이사항 없음"}</p>
          </div>
        </article>
      )}

      {/* 항목 클릭 시 상세 거래 드릴다운 모달 */}
      {drilldown && (
        <div
          className="no-print fixed inset-0 lg:left-64 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-300 shadow-xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {drilldown.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {drilldown.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
                    <th className="py-2 px-3">일자</th>
                    <th className="py-2 px-3">
                      {drilldown.kind === "수입" ? "헌금자 / 내역" : "지출 내용"}
                    </th>
                    <th className="py-2 px-3">구분 · 비고</th>
                    <th className="py-2 px-3 text-right">금액</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {drilldown.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {formatDotDate(r.date)}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {r.label}
                      </td>
                      <td className="py-2 px-3 text-slate-600 text-xs">
                        {r.memo || "-"}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold whitespace-nowrap ${
                          drilldown.kind === "수입"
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
                      합계 ({drilldown.rows.length}건)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatKRW(
                        drilldown.rows.reduce((s, r) => s + r.amount, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
