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
 * 상세 내역 검색 결과 칸 안, 합계 줄과 목록 사이의 `예산 대비` 요약 (화면과 인쇄가 같은 내용)
 * 항목이 하나면 표 대신 한 줄로 적고, 여럿이면 제목을 표 머리글에 넣어 높이를 줄입니다.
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

  const title = `${year}년 예산 대비 ${isIncome ? "수입" : "지출"}`;
  const caption = data.isBudgetMissing
    ? "이 해의 예산이 입력되어 있지 않아 비교할 수 없습니다."
    : `${isPartialSearch ? "검색한 기간·내용과 관계없이 " : ""}1월 1일부터 ${
        isThisYear ? "지금" : "12월 31일"
      }까지의 전체 금액${budgetNote}`;
  const captionClass = "text-xs font-medium text-slate-500 break-keep";

  const yearButtons = years.length > 1 && (
    <span className="no-print inline-flex flex-wrap items-center gap-1">
      {years.map((y) => (
        <button
          key={y}
          type="button"
          aria-pressed={y === year}
          onClick={() => onYearChange(y)}
          className={`h-7 px-2 rounded-lg border text-xs font-bold tabular-nums ${
            y === year
              ? "bg-teal-700 border-teal-700 text-white"
              : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
          }`}
        >
          {y}년
        </button>
      ))}
    </span>
  );

  if (data.isBudgetMissing) {
    return (
      <div className="no-print px-4 py-2 border-t border-slate-300 bg-slate-50 flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong className="text-sm text-slate-900">{title}</strong>
        <span className={captionClass}>{caption}</span>
        {yearButtons}
      </div>
    );
  }

  // 항목 하나: 합계 줄과 같은 모양의 한 줄
  if (!total && data.rows.length === 1) {
    const row = data.rows[0];
    const isOver = !isIncome && row.budget > 0 && getOverAmount(row) > 0;
    const divider = <span className="text-slate-300 max-md:hidden print:inline">|</span>;
    return (
      <div className="px-4 py-2 border-t border-slate-300 bg-slate-50 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm print:text-xs tabular-nums text-slate-700">
        <strong className="text-slate-900">{title}</strong>
        <span className="font-bold text-slate-900">{renderLabel(row, false)}</span>
        {divider}
        <span className="whitespace-nowrap">
          {labels.budget} <strong className="text-slate-900">{renderBudget(row)}</strong>
        </span>
        {divider}
        <span className="whitespace-nowrap">
          {labels.actual} <strong className="text-slate-900">{formatKRW(row.actual)}</strong>
        </span>
        {row.budget > 0 && (
          <>
            {divider}
            <span className="whitespace-nowrap">
              {!isOver && `${labels.remain} `}
              <strong className="text-slate-900">{renderRemain(row)}</strong>
            </span>
            {divider}
            <span className="whitespace-nowrap">
              {labels.rate} {renderRate(row)}
            </span>
          </>
        )}
        <span className={captionClass}>{caption}</span>
        {yearButtons}
      </div>
    );
  }

  // 여러 항목 (지출만): 표
  return (
    <div className="border-t border-slate-300">
      {/* 모바일(md 미만): 항목별 카드 */}
      <div className="md:hidden print:hidden">
        <div className="px-4 py-2 bg-slate-100">
          <strong className="block text-sm text-slate-900">{title}</strong>
          <span className={captionClass}>{caption}</span> {yearButtons}
        </div>
        <ul className="border-t border-slate-300 divide-y divide-slate-200 text-sm tabular-nums">
          {lines.map((row) => {
            const isTotal = row === total;
            return (
              <li
                key={row.key}
                className={`px-4 py-2 space-y-0.5 ${isTotal ? "bg-slate-50" : ""}`}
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
                    {renderBudget(row)} · 지출{" "}
                    <strong className="text-slate-900">{formatKRW(row.actual)}</strong>
                  </span>
                  {row.budget > 0 && (
                    <span className="ml-auto">
                      {getOverAmount(row) === 0 && "남은 예산 "}
                      {renderRemain(row)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="hidden md:block print:block overflow-x-auto print:overflow-visible">
        <table className="w-full text-left border-collapse text-sm print:text-xs tabular-nums">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
              <th className="py-1.5 px-4 font-bold">
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  <strong className="text-sm print:text-xs text-slate-900 whitespace-nowrap">
                    {title}
                  </strong>
                  <span className={captionClass}>{caption}</span>
                  {yearButtons}
                </span>
              </th>
              {[labels.budget, labels.actual, labels.remain].map((label) => (
                <th key={label} className="py-1.5 px-3 text-right font-bold whitespace-nowrap">
                  {label}
                </th>
              ))}
              <th className="py-1.5 px-4 text-right font-bold whitespace-nowrap w-24">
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
                  <td className="py-1 px-4 font-bold text-slate-900">
                    {renderLabel(row, isTotal)}
                  </td>
                  <td className="py-1 px-3 text-right text-slate-700 whitespace-nowrap">
                    {renderBudget(row)}
                  </td>
                  <td className="py-1 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                    {formatKRW(row.actual)}
                  </td>
                  <td className="py-1 px-3 text-right text-slate-700 whitespace-nowrap">
                    {renderRemain(row)}
                  </td>
                  <td className="py-1 px-4 text-right whitespace-nowrap">{renderRate(row)}</td>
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
          className="no-print w-full border-t border-slate-200 py-1.5 text-xs font-bold text-teal-800 hover:bg-slate-50"
        >
          {showAll ? "접기" : `나머지 ${hiddenCount}개 항목도 보기`}
        </button>
      )}
      {hiddenCount > 0 && !showAll && (
        <p className="hidden print:block border-t border-slate-200 px-4 py-1 text-xs text-slate-500">
          외 {hiddenCount}개 항목
        </p>
      )}
    </div>
  );
}
