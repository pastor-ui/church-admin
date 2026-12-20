"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Landmark, ArrowRight, Plus } from "lucide-react";
import {
  formatKRW,
  getOperatingBalanceInfo,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { getYearBudget } from "@/modules/settings/year-budgets";

interface FinanceSummaryCardProps {
  showManageLink?: boolean;
  onJumpIncome?: () => void;
  onJumpExpense?: () => void;
}

/**
 * 통장 잔액(주통장 기준) 및 올해 통합 재정 요약 · 수지 차액 · 전체 예산 집행률 독립 컴포넌트
 */
export function FinanceSummaryCard({
  showManageLink = true,
  onJumpIncome,
  onJumpExpense,
}: FinanceSummaryCardProps) {
  const { offerings, expenses, settings } = useChurchStore();
  const hasSeparateAccount = settings.bankAccounts.some((a) => isBuildingFundAccount(a));

  const financeOverview = useMemo(() => {
    const year = new Date().getFullYear();
    const yearPrefix = `${year}-`;
    const buildingIds = new Set(
      settings.bankAccounts
        .filter((a) => isBuildingFundAccount(a))
        .map((a) => a.id)
    );

    const yearOfferings = offerings
      .filter((o) => o.date.startsWith(yearPrefix) && !buildingIds.has(o.accountId))
      .reduce((s, o) => s + o.amount, 0);
    const yearExpenses = expenses
      .filter((e) => e.date.startsWith(yearPrefix) && !buildingIds.has(e.accountId))
      .reduce((s, e) => s + e.amount, 0);
    const yearNet = yearOfferings - yearExpenses;

    const { primaryAccount, operatingBalance } = getOperatingBalanceInfo(
      settings.bankAccounts,
      offerings,
      expenses,
      settings.yearlyOpeningBalances
    );

    const totalIncomeBudget = settings.offeringCategories.reduce(
      (s, c) => s + getYearBudget(settings, "offering", c, year),
      0
    );
    const totalExpenseBudget = settings.expenseCategories.reduce(
      (s, c) => s + getYearBudget(settings, "expense", c, year),
      0
    );
    const incomeBudgetRate =
      totalIncomeBudget > 0
        ? Math.round((yearOfferings / totalIncomeBudget) * 1000) / 10
        : 0;
    const expenseBudgetRate =
      totalExpenseBudget > 0
        ? Math.round((yearExpenses / totalExpenseBudget) * 1000) / 10
        : 0;

    return {
      year,
      yearOfferings,
      yearExpenses,
      yearNet,
      primaryAccount,
      totalBalance: operatingBalance,
      totalIncomeBudget,
      totalExpenseBudget,
      incomeBudgetRate,
      expenseBudgetRate,
    };
  }, [
    offerings,
    expenses,
    settings,
    settings.bankAccounts,
    settings.offeringCategories,
    settings.expenseCategories,
  ]);

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200/80 flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              주통장 실시간 운영 잔액 및 {financeOverview.year}년 통합 재정 요약
            </h2>
            <p className="text-xs text-slate-500">
              월마감 없이 수입·지출 입력과 실시간으로 자동 합산됩니다
              {hasSeparateAccount ? " (별도 건축기금 통장 제외)" : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onJumpIncome && (
            <button
              type="button"
              onClick={onJumpIncome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              수입 입력 바로가기
            </button>
          )}
          {onJumpExpense && (
            <button
              type="button"
              onClick={onJumpExpense}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold transition-colors shadow-2xs"
            >
              <Plus className="w-4 h-4 text-rose-600" />
              지출 입력 바로가기
            </button>
          )}
          {showManageLink && (
            <Link
              href="/finance"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
            >
              재정 관리 바로가기
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* 4칸 핵심 KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">
              현재 운영 잔액 (주통장)
            </span>
            <span className="text-[11px] font-medium text-teal-300 truncate max-w-[120px]">
              {financeOverview.primaryAccount?.account.bankName || "운영계좌"}
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums mt-2">
            {formatKRW(financeOverview.totalBalance)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {financeOverview.primaryAccount?.account.name ?? "주통장"}
          </p>
        </div>

        <div className="rounded-xl bg-teal-50/55 border border-teal-200/80 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-900">
              {financeOverview.year}년 누적 수입
            </span>
            <span className="text-xs font-bold text-teal-700 tabular-nums">
              예산 대비 {financeOverview.incomeBudgetRate}%
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-2">
            {formatKRW(financeOverview.yearOfferings)}
          </p>
          <div className="mt-2 w-full h-1.5 rounded-full bg-white/90 border border-teal-200/70 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600"
              style={{
                width: `${Math.min(100, financeOverview.incomeBudgetRate)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-300 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              {financeOverview.year}년 누적 지출
            </span>
            <span
              className={`text-xs font-bold tabular-nums ${
                financeOverview.expenseBudgetRate >= 90
                  ? "text-amber-700"
                  : "text-slate-600"
              }`}
            >
              집행률 {financeOverview.expenseBudgetRate}%
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-2">
            {formatKRW(financeOverview.yearExpenses)}
          </p>
          <div className="mt-2 w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                financeOverview.expenseBudgetRate > 100
                  ? "bg-rose-500"
                  : financeOverview.expenseBudgetRate >= 85
                  ? "bg-amber-500"
                  : "bg-slate-700"
              }`}
              style={{
                width: `${Math.min(100, financeOverview.expenseBudgetRate)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-300 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">
              {financeOverview.year}년 누적 수지 차액
            </span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                financeOverview.yearNet >= 0
                  ? "bg-teal-50 text-teal-800 border-teal-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              {financeOverview.yearNet >= 0 ? "흑자 운영" : "지출 우위"}
            </span>
          </div>
          <p
            className={`text-xl font-extrabold tabular-nums mt-2 ${
              financeOverview.yearNet >= 0 ? "text-teal-800" : "text-rose-700"
            }`}
          >
            {financeOverview.yearNet > 0 ? "+" : ""}
            {formatKRW(financeOverview.yearNet)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            연간 지출 예산 {formatKRW(financeOverview.totalExpenseBudget)}
          </p>
        </div>
      </div>
    </section>
  );
}
