"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  SlidersHorizontal,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { formatKRW, useChurchStore } from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import { HiddenBadge } from "@/modules/settings/components/FinanceItemControls";
import { isBudgetYearLocked } from "@/modules/settings/budget-protection";
import {
  getBudgetSource,
  getYearBudget,
} from "@/modules/settings/year-budgets";

interface NextYearBudgetModalProps {
  isOpen: boolean;
  baseYear: number;
  onClose: () => void;
  onApplied: (message: string) => void;
}

export function NextYearBudgetModal({
  isOpen,
  baseYear,
  onClose,
  onApplied,
}: NextYearBudgetModalProps) {
  const { settings, offerings, expenses, applySimulatedBudgets } =
    useChurchStore();

  const [simOfferings, setSimOfferings] = useState<Record<string, number>>({});
  const [simExpenses, setSimExpenses] = useState<Record<string, number>>({});

  const actualOfferingsByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of offerings) {
      if (!o.date.startsWith(`${baseYear}-`)) continue;
      map[o.categoryId] = (map[o.categoryId] ?? 0) + o.amount;
    }
    return map;
  }, [offerings, baseYear]);

  const actualExpensesByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      if (!e.date.startsWith(`${baseYear}-`)) continue;
      map[e.categoryId] = (map[e.categoryId] ?? 0) + e.amount;
    }
    return map;
  }, [expenses, baseYear]);

  // 차기 연도 예산이 이미 있으면(보관본·현재 예산) 그 값으로, 없으면 기준 연도 예산으로 시작
  const nextYear = baseYear + 1;
  const nextSource = getBudgetSource(settings, nextYear);
  const nextPlanned = nextSource === "current" || nextSource === "saved";

  useEffect(() => {
    if (!isOpen) return;
    const startYear = nextPlanned ? nextYear : baseYear;
    const initOff: Record<string, number> = {};
    for (const cat of settings.offeringCategories) {
      // 숨김 항목은 새해 예산을 0원에서 시작 (이미 편성해 둔 금액은 그대로)
      initOff[cat.id] = cat.isHidden && !nextPlanned
        ? 0
        : getYearBudget(settings, "offering", cat, startYear);
    }
    const initExp: Record<string, number> = {};
    for (const cat of settings.expenseCategories) {
      initExp[cat.id] = cat.isHidden && !nextPlanned
        ? 0
        : getYearBudget(settings, "expense", cat, startYear);
    }
    setSimOfferings(initOff);
    setSimExpenses(initExp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, baseYear, settings.offeringCategories, settings.expenseCategories]);

  if (!isOpen) return null;

  // 숨김 항목도 기준 연도 예산·결산이나 차기 예산이 있으면 원래 자리에 표시해 합계를 맞춤
  const activeOfferingCats = settings.offeringCategories.filter(
    (c) =>
      !c.isHidden ||
      getYearBudget(settings, "offering", c, baseYear) > 0 ||
      (actualOfferingsByCat[c.id] ?? 0) !== 0 ||
      (nextPlanned && getYearBudget(settings, "offering", c, nextYear) > 0)
  );
  const activeExpenseCats = settings.expenseCategories.filter(
    (c) =>
      !c.isHidden ||
      getYearBudget(settings, "expense", c, baseYear) > 0 ||
      (actualExpensesByCat[c.id] ?? 0) !== 0 ||
      (nextPlanned && getYearBudget(settings, "expense", c, nextYear) > 0)
  );
  const prevTotalOfferingBudget = activeOfferingCats.reduce(
    (s, c) => s + getYearBudget(settings, "offering", c, baseYear),
    0
  );
  const prevTotalExpenseBudget = activeExpenseCats.reduce(
    (s, c) => s + getYearBudget(settings, "expense", c, baseYear),
    0
  );
  const actualTotalOffering = Object.values(actualOfferingsByCat).reduce(
    (s, v) => s + v,
    0
  );
  const actualTotalExpense = Object.values(actualExpensesByCat).reduce(
    (s, v) => s + v,
    0
  );
  const simTotalOffering = activeOfferingCats.reduce(
    (s, c) => s + (simOfferings[c.id] ?? 0),
    0
  );
  const simTotalExpense = activeExpenseCats.reduce(
    (s, c) => s + (simExpenses[c.id] ?? 0),
    0
  );
  const simDiff = simTotalOffering - simTotalExpense;

  // 확정 잠금한 새해 예산은 이 화면의 일괄 저장으로 덮어쓰지 않음
  const nextLocked = isBudgetYearLocked(settings, nextYear);

  const handleConfirm = () => {
    if (nextLocked) return;
    if (
      !window.confirm(
        `${baseYear + 1}년 예산안(수입 ${formatKRW(
          simTotalOffering
        )} / 지출 ${formatKRW(
          simTotalExpense
        )})을 ${baseYear + 1}년 예산으로 확정 저장할까요?\n${baseYear}년 예산은 연도별 예산으로 그대로 보관되어 ${baseYear}년 결산표에 계속 표시됩니다.`
      )
    ) {
      return;
    }
    if (!applySimulatedBudgets(simOfferings, simExpenses, baseYear + 1)) {
      window.alert("예산을 저장할 권한이 없습니다.");
      return;
    }
    onApplied(
      `${baseYear + 1}년 예산안이 확정 저장되었습니다. ${baseYear}년 예산은 연도별 예산으로 그대로 보관됩니다.`
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs no-print">
      <div className="w-full max-w-5xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-h-[92vh] max-md:max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="bg-white flex items-center justify-between px-5 py-4 max-md:px-3.5 max-md:py-2.5 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 max-md:hidden rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {baseYear + 1}년 차기 예산안 편성
              </h2>
              <p className="text-xs text-slate-500 max-md:text-[12px] max-md:leading-4 max-md:break-keep">
                {baseYear}년 예산과 결산 실적을 참고해 항목별 차기 예산안을
                직접 입력·확정합니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Cards */}
        <div className="bg-white px-5 py-3.5 max-md:px-3 max-md:py-2.5 border-b border-slate-300 space-y-3 max-md:space-y-0 shrink-0">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-300 px-4 py-2.5 max-md:p-2.5">
              <p className="max-md:text-[12px] max-md:whitespace-nowrap text-xs font-bold text-emerald-900">
                차기 수입 예산안 합계
              </p>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5 max-md:mt-0 max-md:text-[16px] max-md:leading-6 max-md:whitespace-nowrap">
                {formatKRW(simTotalOffering)}
              </p>
              <p className="text-xs text-slate-600 max-md:text-[11px] max-md:leading-4">
                전년 <span className="max-md:hidden">예산 </span>대비{" "}
                <span className="whitespace-nowrap font-bold text-emerald-700">
                  {simTotalOffering - prevTotalOfferingBudget >= 0 ? "+" : ""}
                  {formatKRW(simTotalOffering - prevTotalOfferingBudget)}
                </span>
              </p>
            </div>

            <div className="rounded-xl bg-rose-50/60 border border-rose-300 px-4 py-2.5 max-md:p-2.5">
              <p className="max-md:text-[12px] max-md:whitespace-nowrap text-xs font-bold text-rose-900">
                차기 지출 예산안 합계
              </p>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5 max-md:mt-0 max-md:text-[16px] max-md:leading-6 max-md:whitespace-nowrap">
                {formatKRW(simTotalExpense)}
              </p>
              <p className="text-xs text-slate-600 max-md:text-[11px] max-md:leading-4">
                전년 <span className="max-md:hidden">예산 </span>대비{" "}
                <span className="whitespace-nowrap font-bold text-rose-700">
                  {simTotalExpense - prevTotalExpenseBudget >= 0 ? "+" : ""}
                  {formatKRW(simTotalExpense - prevTotalExpenseBudget)}
                </span>
              </p>
            </div>

            <div
              className={`rounded-xl border px-4 py-2.5 max-md:col-span-2 max-md:flex max-md:items-center max-md:justify-between max-md:gap-2 max-md:px-2.5 max-md:py-1.5 ${
                simDiff === 0
                  ? "bg-emerald-50 border-emerald-300"
                  : simDiff > 0
                  ? "bg-sky-50 border-sky-300"
                  : "bg-rose-50 border-rose-300"
              }`}
            >
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1 max-md:text-[12px] max-md:whitespace-nowrap">
                {simDiff === 0 ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : simDiff < 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
                )}
                예산 수지 균형 (수입 - 지출)
              </p>
              <p
                className={`text-xl font-extrabold tabular-nums mt-0.5 max-md:mt-0 max-md:text-[16px] max-md:leading-6 max-md:whitespace-nowrap ${
                  simDiff < 0 ? "text-rose-700" : "text-slate-900"
                }`}
              >
                {simDiff > 0 ? "+" : ""}
                {formatKRW(simDiff)}
              </p>
              <p className="max-md:hidden text-xs text-slate-600">
                {simDiff === 0
                  ? "수입·지출 완전 균형 예산"
                  : simDiff > 0
                  ? "예비비(여유분) 편성 가능"
                  : "지출이 수입을 초과합니다"}
              </p>
            </div>
          </div>

          <div className="max-md:hidden flex items-center justify-end">
            <p className="text-xs font-semibold text-slate-600">
              {baseYear}년 예산은 연도별 예산으로 그대로 보관되어 {baseYear}년
              결산표에 계속 표시됩니다
            </p>
          </div>
        </div>

        {/* Scrollable Clean 5-Column Tables */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 max-md:p-2 max-md:space-y-4">
          <p className="md:hidden text-[12px] leading-4 font-semibold text-slate-600 break-keep">
            {baseYear}년 예산은 연도별 예산으로 그대로 보관되어 {baseYear}년
            결산표에 계속 표시됩니다
          </p>
          {/* 1. 수입 예산안 */}
          <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-emerald-50/75 border-b border-emerald-200 flex items-center justify-between max-md:flex-col max-md:items-start max-md:px-3 max-md:py-2">
              <h3 className="text-sm font-extrabold text-emerald-950">
                1. 수입 차기 예산안
              </h3>
              <span className="text-xs font-bold text-emerald-900 tabular-nums max-md:text-[12px]">
                <span className="max-md:whitespace-nowrap">
                  전년 결산 {formatKRW(actualTotalOffering)}
                </span>{" "}
                <span className="max-md:whitespace-nowrap">
                  → 차기 예산 {formatKRW(simTotalOffering)}
                </span>
              </span>
            </div>
            {/* 모바일: 항목마다 2줄 (항목명·전년 예산/실적 → 차기 예산 입력칸) */}
            <ul className="md:hidden divide-y divide-slate-200">
              {activeOfferingCats.map((cat) => {
                return (
                  <li key={cat.id}>
                    <div className="px-3 py-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-[14px] font-bold text-slate-900 whitespace-nowrap">
                          {cat.name}
                          {cat.isHidden && <HiddenBadge />}
                        </span>
                        <span className="ml-auto text-[11px] max-[24.3rem]:text-[10.5px] tracking-tight text-slate-500 tabular-nums whitespace-nowrap">
                          전년 예산 {formatKRW(getYearBudget(settings, "offering", cat, baseYear))} · 실적{" "}
                          {formatKRW(actualOfferingsByCat[cat.id] ?? 0)}
                        </span>
                      </div>
                      <KoreanAmountInput
                        value={simOfferings[cat.id] ?? 0}
                        onChange={(val) =>
                          setSimOfferings((p) => ({ ...p, [cat.id]: val }))
                        }
                        showHint={false}
                        ariaLabel={`${cat.name} ${nextYear}년 예산안`}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-right tabular-nums font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="max-md:hidden overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm min-w-[620px]">
                <thead>
                  <tr className="text-xs font-bold text-slate-700">
                    <th className="py-3 px-4">수입 항목</th>
                    <th className="py-3 px-3 text-right">
                      {baseYear}년 예산
                    </th>
                    <th className="py-3 px-3 text-right">
                      {baseYear}년 결산
                    </th>
                    <th className="py-3 px-3 text-right w-56">
                      {baseYear + 1}년 예산안 (직접 입력)
                    </th>
                    <th className="py-3 px-4 text-right">전년 예산 대비</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeOfferingCats.map((cat) => {
                    const prevBudget = getYearBudget(
                      settings,
                      "offering",
                      cat,
                      baseYear
                    );
                    const actual = actualOfferingsByCat[cat.id] ?? 0;
                    const nextVal = simOfferings[cat.id] ?? 0;
                    const diff = nextVal - prevBudget;
                    const diffPct =
                      prevBudget > 0
                        ? Math.round((diff / prevBudget) * 1000) / 10
                        : 0;

                    return (
                      <tr key={cat.id}>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          {cat.name}
                          {cat.isHidden && <HiddenBadge />}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                          {formatKRW(prevBudget)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 font-semibold">
                          {formatKRW(actual)}
                        </td>
                        <td className="py-2 px-3">
                          <KoreanAmountInput
                            value={nextVal}
                            onChange={(val) =>
                              setSimOfferings((p) => ({ ...p, [cat.id]: val }))
                            }
                            showHint={false}
                            className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-right tabular-nums font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right tabular-nums font-bold ${
                            diff > 0
                              ? "text-emerald-700"
                              : diff < 0
                              ? "text-rose-600"
                              : "text-slate-400"
                          }`}
                        >
                          {diff > 0 ? "+" : ""}
                          {formatKRW(diff)}
                          {prevBudget > 0 && (
                            <span className="ml-1 text-xs">
                              ({diff > 0 ? "+" : ""}
                              {diffPct}%)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. 지출 예산안 */}
          <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-rose-50/75 border-b border-rose-200 flex items-center justify-between max-md:flex-col max-md:items-start max-md:px-3 max-md:py-2">
              <h3 className="text-sm font-extrabold text-rose-950">
                2. 지출 차기 예산안
              </h3>
              <span className="text-xs font-bold text-rose-900 tabular-nums max-md:text-[12px]">
                <span className="max-md:whitespace-nowrap">
                  전년 결산 {formatKRW(actualTotalExpense)}
                </span>{" "}
                <span className="max-md:whitespace-nowrap">
                  → 차기 예산 {formatKRW(simTotalExpense)}
                </span>
              </span>
            </div>
            {/* 모바일: 항목마다 2줄 (항목명·전년 예산/실적 → 차기 예산 입력칸) */}
            <ul className="md:hidden divide-y divide-slate-200">
              {activeExpenseCats.map((cat, idx, list) => {
                const showGroup = idx === 0 || list[idx - 1].groupName !== cat.groupName;
                return (
                  <li key={cat.id}>
                    {showGroup && (
                      <p className="px-3 py-1 bg-slate-100 text-[12px] font-bold text-slate-600">
                        {cat.groupName}
                      </p>
                    )}
                    <div className="px-3 py-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-[14px] font-bold text-slate-900 whitespace-nowrap">
                          {cat.name}
                          {cat.isHidden && <HiddenBadge />}
                        </span>
                        <span className="ml-auto text-[11px] max-[24.3rem]:text-[10.5px] tracking-tight text-slate-500 tabular-nums whitespace-nowrap">
                          전년 예산 {formatKRW(getYearBudget(settings, "expense", cat, baseYear))} · 실적{" "}
                          {formatKRW(actualExpensesByCat[cat.id] ?? 0)}
                        </span>
                      </div>
                      <KoreanAmountInput
                        value={simExpenses[cat.id] ?? 0}
                        onChange={(val) =>
                          setSimExpenses((p) => ({ ...p, [cat.id]: val }))
                        }
                        showHint={false}
                        ariaLabel={`${cat.name} ${nextYear}년 예산안`}
                        className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-right tabular-nums font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="max-md:hidden overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm min-w-[620px]">
                <thead>
                  <tr className="text-xs font-bold text-slate-700">
                    <th className="py-3 px-4">대분류 · 지출 항목</th>
                    <th className="py-3 px-3 text-right">
                      {baseYear}년 예산
                    </th>
                    <th className="py-3 px-3 text-right">
                      {baseYear}년 결산
                    </th>
                    <th className="py-3 px-3 text-right w-56">
                      {baseYear + 1}년 예산안 (직접 입력)
                    </th>
                    <th className="py-3 px-4 text-right">전년 예산 대비</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeExpenseCats.map((cat) => {
                    const prevBudget = getYearBudget(
                      settings,
                      "expense",
                      cat,
                      baseYear
                    );
                    const actual = actualExpensesByCat[cat.id] ?? 0;
                    const nextVal = simExpenses[cat.id] ?? 0;
                    const diff = nextVal - prevBudget;
                    const diffPct =
                      prevBudget > 0
                        ? Math.round((diff / prevBudget) * 1000) / 10
                        : 0;

                    return (
                      <tr key={cat.id}>
                        <td className="py-2.5 px-4">
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 mr-1.5">
                            {cat.groupName}
                          </span>
                          <span className="font-bold text-slate-900">
                            {cat.name}
                          </span>
                          {cat.isHidden && <HiddenBadge />}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                          {formatKRW(prevBudget)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 font-semibold">
                          {formatKRW(actual)}
                        </td>
                        <td className="py-2 px-3">
                          <KoreanAmountInput
                            value={nextVal}
                            onChange={(val) =>
                              setSimExpenses((p) => ({ ...p, [cat.id]: val }))
                            }
                            showHint={false}
                            className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-right tabular-nums font-extrabold text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right tabular-nums font-bold ${
                            diff > 0
                              ? "text-amber-700"
                              : diff < 0
                              ? "text-emerald-700"
                              : "text-slate-400"
                          }`}
                        >
                          {diff > 0 ? "+" : ""}
                          {formatKRW(diff)}
                          {prevBudget > 0 && (
                            <span className="ml-1 text-xs">
                              ({diff > 0 ? "+" : ""}
                              {diffPct}%)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="bg-white px-5 py-3.5 border-t border-slate-300 flex items-center justify-between gap-3 shrink-0 max-md:flex-col max-md:items-stretch max-md:gap-2 max-md:px-3 max-md:py-2.5">
          {nextLocked ? (
            <p className="text-xs font-semibold text-amber-800 max-md:text-[12px] max-md:leading-4 max-md:break-keep">
              {nextYear}년 예산은 확정 잠금되어 있어 여기서 바꿀 수 없습니다. 교회 설정 &gt; 재정 ·
              예산 설정 &gt; 연간 예산 편성에서 잠금을 해제하거나 수정해 주세요.
            </p>
          ) : (
            <p className="text-xs text-slate-500 max-md:text-[12px] max-md:leading-4 max-md:break-keep">
              * 금액 칸에 <span className="font-bold">500만</span>,{" "}
              <span className="font-bold">3.5만</span> 등 한글 단축 입력을 바로
              사용할 수 있습니다.
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 whitespace-nowrap max-md:shrink-0 max-md:border max-md:border-slate-300"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={nextLocked}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shadow-xs whitespace-nowrap max-md:flex-1 max-md:px-3 disabled:bg-slate-200 disabled:text-slate-400"
            >
              {baseYear + 1}년 예산으로 확정 반영
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
