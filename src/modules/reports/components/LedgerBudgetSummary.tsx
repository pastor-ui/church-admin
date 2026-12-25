"use client";

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { formatKRW, getTodayISO } from "@/lib/mock-store";
import { EXEC_TEXT, formatExecRate, getExecStatus } from "../budget-exec";
import {
  getOverAmount,
  type LedgerBudget,
  type LedgerBudgetRow,
} from "../ledger-budget";

/** 검색어로 찾은 항목이 많을 때 먼저 보여 줄 줄 수 */
const FOUND_LIMIT = 5;

/**
 * 상세 내역 검색 목록 위의 `예산 대비` 요약 (화면과 인쇄가 같은 내용)
 * 넘친 항목은 흑백 인쇄에서도 알아보도록 색과 함께 `예산 초과 50,000원`이라고 적습니다.
 */
export function LedgerBudgetSummary({
  data,
  budgetNote,
  isPartialSearch,
  years,
  onYearChange,
  onSelect,
}: {
  data: LedgerBudget;
  /** 새해 예산을 아직 짜지 않아 지난 예산을 이어서 쓸 때의 안내 */
  budgetNote: string;
  /** 기간이나 검색어로 일부만 찾은 상태 (목록 합계와 이 표의 금액이 다름) */
  isPartialSearch: boolean;
  /** 고른 기간에 든 해 (두 해 이상이면 고르는 단추가 나옴) */
  years: number[];
  onYearChange: (year: number) => void;
  onSelect: (filterKey: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const { kind, year, total } = data;
  const isIncome = kind === "income";
  const isThisYear = year === Number(getTodayISO().slice(0, 4));

  // 합계 줄이 없는 여러 줄 = 검색어로 찾은 항목
  const hiddenCount = total ? 0 : Math.max(0, data.rows.length - FOUND_LIMIT);
  const rows = hiddenCount > 0 && !showAll ? data.rows.slice(0, FOUND_LIMIT) : data.rows;

  const labels = {
    budget: isThisYear ? "올해 예산" : `${year}년 예산`,
    actual: `${isThisYear ? "지금까지" : `${year}년`} ${isIncome ? "수입" : "지출"}`,
    remain: isIncome ? "예산과 차이" : "남은 예산",
    rate: isIncome ? "달성률" : "집행률",
  };

  const renderBudget = (row: LedgerBudgetRow) =>
    row.budget > 0 ? (
      formatKRW(row.budget)
    ) : (
      <span className={!isIncome && row.actual > 0 ? "font-bold text-rose-700" : "text-slate-400"}>
        예산 없음
      </span>
    );

  const renderRemain = (row: LedgerBudgetRow) => {
    if (row.budget <= 0) return <span className="text-slate-400">-</span>;
    if (isIncome) {
      const diff = row.actual - row.budget;
      return (
        <span className={diff >= 0 ? "text-teal-800" : "text-slate-700"}>
          {diff > 0 ? "+" : ""}
          {formatKRW(diff)}
        </span>
      );
    }
    const over = getOverAmount(row);
    return over > 0 ? (
      <span className="font-extrabold text-rose-700">예산 초과 {formatKRW(over)}</span>
    ) : (
      formatKRW(row.budget - row.actual)
    );
  };

  const renderRate = (row: LedgerBudgetRow) => {
    const status = isIncome ? null : getExecStatus(row.actual, row.budget);
    return (
      <span className={`font-extrabold ${status ? EXEC_TEXT[status] : "text-slate-800"}`}>
        {formatExecRate(row.actual, row.budget)}
      </span>
    );
  };

  const renderLabel = (row: LedgerBudgetRow, isTotal: boolean) => {
    const { filterKey } = row;
    return (
      <>
        {filterKey && !isTotal ? (
          <button
            type="button"
            onClick={() => onSelect(filterKey)}
            title="이 항목의 내역만 보기"
            className="inline-flex items-center gap-0.5 text-left break-keep hover:text-teal-800 hover:underline underline-offset-2"
          >
            {row.label}
            <ChevronRight className="no-print w-3.5 h-3.5 shrink-0 text-slate-400" />
          </button>
        ) : (
          <span className="break-keep">{row.label}</span>
        )}
        {row.isHidden && (
          <span className="ml-1.5 text-xs font-medium text-slate-500">(숨김)</span>
        )}
        {!isTotal && row.overCount > 0 && (
          <span className="ml-1.5 text-xs font-bold text-rose-700 whitespace-nowrap">
            넘친 항목 {row.overCount}개
          </span>
        )}
      </>
    );
  };

  const lines = total ? [total, ...rows] : rows;

  return (
    <section
      className={`bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden ${
        data.isBudgetMissing ? "no-print" : ""
      }`}
    >
      <div className="px-5 print:px-4 py-2.5 print:py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h2 className="text-sm font-bold text-slate-900">
          {year}년 예산 대비 {isIncome ? "수입" : "지출"}
          <span className="ml-2 max-md:block max-md:ml-0 print:inline print:ml-2 text-xs font-medium text-slate-500 break-keep">
            {data.isBudgetMissing
              ? "이 해의 예산이 입력되어 있지 않아 비교할 수 없습니다."
              : `${
                  isPartialSearch ? "검색한 기간·내용과 관계없이 " : ""
                }1월 1일부터 ${isThisYear ? "지금" : "12월 31일"}까지의 전체 금액${budgetNote}`}
          </span>
        </h2>
        {years.length > 1 && (
          <div className="no-print inline-flex flex-wrap items-center gap-1">
            {years.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={y === year}
                onClick={() => onYearChange(y)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-bold tabular-nums ${
                  y === year
                    ? "bg-teal-700 border-teal-700 text-white"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {y}년
              </button>
            ))}
          </div>
        )}
      </div>

      {!data.isBudgetMissing && (
        <>
          {/* 모바일(md 미만): 항목별 카드 */}
          <ul className="md:hidden print:hidden border-t border-slate-300 divide-y divide-slate-200 text-sm tabular-nums">
            {lines.map((row) => {
              const isTotal = row === total;
              return (
                <li
                  key={row.key}
                  className={`px-4 py-2 space-y-0.5 ${isTotal ? "bg-slate-100" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-bold text-slate-900">
                      {renderLabel(row, isTotal)}
                    </span>
                    <span className="shrink-0">{renderRate(row)}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 text-xs text-slate-600">
                    <span>
                      {row.budget > 0 && "예산 "}
                      {renderBudget(row)} · {isIncome ? "수입" : "지출"}{" "}
                      <strong className="text-slate-900">{formatKRW(row.actual)}</strong>
                    </span>
                    {row.budget > 0 && (
                      <span className="ml-auto">
                        {!isIncome && getOverAmount(row) === 0 && "남은 예산 "}
                        {isIncome && "예산과 차이 "}
                        {renderRemain(row)}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden md:block print:block border-t border-slate-300 overflow-x-auto print:overflow-visible">
            <table className="w-full text-left border-collapse text-sm print:text-xs tabular-nums">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
                  <th className="py-2 px-4 font-bold">항목</th>
                  <th className="py-2 px-3 text-right font-bold whitespace-nowrap">
                    {labels.budget}
                  </th>
                  <th className="py-2 px-3 text-right font-bold whitespace-nowrap">
                    {labels.actual}
                  </th>
                  <th className="py-2 px-3 text-right font-bold whitespace-nowrap">
                    {labels.remain}
                  </th>
                  <th className="py-2 px-4 text-right font-bold whitespace-nowrap w-24">
                    {labels.rate}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lines.map((row) => {
                  const isTotal = row === total;
                  return (
                    <tr
                      key={row.key}
                      className={`break-inside-avoid ${isTotal ? "bg-slate-50 font-bold" : ""}`}
                    >
                      <td className="py-2 print:py-1.5 px-4 font-bold text-slate-900">
                        {renderLabel(row, isTotal)}
                      </td>
                      <td className="py-2 print:py-1.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {renderBudget(row)}
                      </td>
                      <td className="py-2 print:py-1.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatKRW(row.actual)}
                      </td>
                      <td className="py-2 print:py-1.5 px-3 text-right text-slate-700 whitespace-nowrap">
                        {renderRemain(row)}
                      </td>
                      <td className="py-2 print:py-1.5 px-4 text-right whitespace-nowrap">
                        {renderRate(row)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="no-print w-full border-t border-slate-200 py-2 text-xs font-bold text-teal-800 hover:bg-slate-50"
            >
              {showAll ? "접기" : `나머지 ${hiddenCount}개 항목도 보기`}
            </button>
          )}
          {hiddenCount > 0 && !showAll && (
            <p className="hidden print:block border-t border-slate-200 px-4 py-1 text-xs text-slate-500">
              외 {hiddenCount}개 항목
            </p>
          )}
        </>
      )}
    </section>
  );
}
