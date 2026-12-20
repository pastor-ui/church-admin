"use client";

import { formatExecRate } from "../budget-exec";
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Pin, Printer } from "lucide-react";
import { formatDotDate, formatKRW, useChurchStore } from "@/lib/mock-store";
import { useAuth } from "@/modules/auth/AuthProvider";
import { getYearBudget } from "@/modules/settings/year-budgets";
import type { ExpenseRecord } from "@/modules/expenses/types";
import { getExpenseSubItem } from "@/modules/expenses/memo";

/** 고액 지출 기준 (기본 50만 원) */
const THRESHOLD_OPTIONS = [500_000, 1_000_000, 2_000_000] as const;
/** 접힌 상태에서 보여 줄 고액 지출 건수 (인쇄 시에는 전부 출력) */
const COLLAPSED_LIMIT = 12;

/** 매월 반복되는 고정 인건비·사례비 판별 (과세·비과세 항목, 또는 이름에 사례·퇴직금·인건비 등 포함: 전도사 사례·반주자 사례·퇴직금 …) */
/** 예산 초과·무예산 집행의 '주요 원인' 기본 표시 건수 (인쇄도 동일 + 외 N건) */
const CAUSE_LIMIT = 5;
const FIXED_PAY_PATTERN = /사례|인건비|급여|상여|퇴직|4대\s*보험/;
function isFixedPayExpense(e: Pick<ExpenseRecord, "taxType" | "groupName" | "categoryName">) {
  return e.taxType !== "일반" || FIXED_PAY_PATTERN.test(`${e.groupName} ${e.categoryName}`);
}

function formatManwon(amount: number): string {
  return amount >= 10_000 && amount % 10_000 === 0
    ? `${(amount / 10_000).toLocaleString("ko-KR")}만 원`
    : formatKRW(amount);
}

interface MajorExpenseCheckCardProps {
  selectedYear: number;
  /** 선택 기간 (고액 지출 추출 범위) */
  startMonth: number;
  endMonth: number;
  periodLabel: string;
  /** 해당 연도 지출 (휴지통 제외) */
  yearExpenses: ExpenseRecord[];
  /** 인쇄 포함 기본값 (연간·반기 결산서는 포함) */
  defaultIncludeInPrint: boolean;
}

/**
 * 📌 주요 고액 · 예산 초과 지출 체크
 * ① 선택 기간 단건 고액 지출(기본 50만 원↑, 고정 사례비 기본 제외)
 * ② 연초~기간 말 누계 기준 예산 초과 / 무예산 집행 세부 항목 + 주요 원인 상위 5건(화면은 더보기)
 * 각 항목 한 줄 설명은 settings.majorExpenseNotes(클라우드 설정)에 저장
 */
export function MajorExpenseCheckCard({
  selectedYear,
  startMonth,
  endMonth,
  periodLabel,
  yearExpenses,
  defaultIncludeInPrint,
}: MajorExpenseCheckCardProps) {
  const { settings, updateSettings } = useChurchStore();
  const { effectiveRoles } = useAuth();
  const canEditNotes = effectiveRoles.includes("pastor") || effectiveRoles.includes("finance");

  const [threshold, setThreshold] = useState<number>(THRESHOLD_OPTIONS[0]);
  const [includeFixedPay, setIncludeFixedPay] = useState(false);
  const [expandedCauses, setExpandedCauses] = useState<Set<string>>(() => new Set());
  const [includeInPrint, setIncludeInPrint] = useState(defaultIncludeInPrint);
  const [showAllHigh, setShowAllHigh] = useState(false);

  useEffect(() => {
    setIncludeInPrint(defaultIncludeInPrint);
  }, [defaultIncludeInPrint]);

  const monthOf = (date: string) => Number(date.slice(5, 7));
  const notes = settings.majorExpenseNotes ?? {};

  // ① 고액 지출 (선택 기간)
  const highExpenses = useMemo(
    () =>
      yearExpenses
        .filter((e) => {
          const m = monthOf(e.date);
          if (m < startMonth || m > endMonth) return false;
          if (e.amount < threshold) return false;
          if (!includeFixedPay && isFixedPayExpense(e)) return false;
          return true;
        })
        .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount),
    [yearExpenses, startMonth, endMonth, threshold, includeFixedPay]
  );
  const highTotal = highExpenses.reduce((s, e) => s + e.amount, 0);

  // ② 예산 초과 · 무예산 집행 (연초 ~ 기간 말 누계)
  const overBudgetRows = useMemo(() => {
    const ytd = yearExpenses.filter((e) => monthOf(e.date) <= endMonth);
    const byCat = new Map<string, ExpenseRecord[]>();
    for (const e of ytd) {
      const list = byCat.get(e.categoryId);
      if (list) list.push(e);
      else byCat.set(e.categoryId, [e]);
    }
    const rows: {
      id: string;
      groupName: string;
      name: string;
      spent: number;
      budget: number;
      rate: number;
      noBudget: boolean;
      causes: ExpenseRecord[];
    }[] = [];
    for (const [catId, list] of byCat) {
      const spent = list.reduce((s, e) => s + e.amount, 0);
      if (spent <= 0) continue;
      const cat = settings.expenseCategories.find((c) => c.id === catId);
      const budget = getYearBudget(settings, "expense", cat, selectedYear);
      const noBudget = budget <= 0;
      if (!noBudget && spent <= budget) continue;
      rows.push({
        id: catId,
        groupName: cat?.groupName ?? list[0].groupName,
        name: cat?.name ?? list[0].categoryName,
        spent,
        budget,
        rate: noBudget ? 0 : (spent / budget) * 100,
        noBudget,
        causes: [...list].sort((a, b) => b.amount - a.amount),
      });
    }
    // 초과액(무예산은 집행액) 큰 순
    return rows.sort(
      (a, b) => (b.spent - Math.max(0, b.budget)) - (a.spent - Math.max(0, a.budget))
    );
  }, [yearExpenses, endMonth, settings, selectedYear]);

  const saveNote = (key: string, value: string) => {
    if (!canEditNotes) return;
    const trimmed = value.trim();
    if ((notes[key] ?? "") === trimmed) return;
    const next = { ...notes };
    if (trimmed) next[key] = trimmed;
    else delete next[key];
    updateSettings({ majorExpenseNotes: next });
  };

  const renderNote = (key: string) => {
    const saved = notes[key] ?? "";
    return (
      <>
        {canEditNotes ? (
          <input
            key={`${key}:${saved}`}
            type="text"
            defaultValue={saved}
            onBlur={(e) => saveNote(key, e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.currentTarget.blur();
              }
            }}
            placeholder="한 줄 설명 (예: 승합차 교체, 본당 누수 수리)"
            aria-label="한 줄 설명"
            className="no-print max-md:block max-md:text-[12px] w-full min-w-[160px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
          />
        ) : (
          <span className="no-print text-xs text-slate-600">{saved || "-"}</span>
        )}
        <span className="hidden print:inline text-[10px] text-slate-700">{saved}</span>
      </>
    );
  };

  /** 주요 원인 지출 목록 (표·모바일 카드 공용) */
  const renderCauses = (row: (typeof overBudgetRows)[number]) => (
    <>
      <ul className="space-y-0.5">
        {row.causes.map((c, ci) => (
          <li
            key={c.id}
            className={`leading-snug ${
              ci >= CAUSE_LIMIT
                ? expandedCauses.has(row.id)
                  ? "print:hidden"
                  : "hidden"
                : ""
            }`}
          >
            <span className="tabular-nums text-slate-400">{c.date.slice(5).replace("-", ".")}</span>{" "}
            {getExpenseSubItem(c) || c.categoryName}{" "}
            <span className="tabular-nums font-semibold text-slate-800 whitespace-nowrap">
              ({formatKRW(c.amount)})
            </span>
          </li>
        ))}
      </ul>
      {row.causes.length > CAUSE_LIMIT && (
        <>
          <button
            type="button"
            onClick={() =>
              setExpandedCauses((prev) => {
                const next = new Set(prev);
                if (next.has(row.id)) next.delete(row.id);
                else next.add(row.id);
                return next;
              })
            }
            className="no-print mt-0.5 text-[11px] font-bold text-rose-700 hover:text-rose-900"
          >
            {expandedCauses.has(row.id)
              ? "접기"
              : `외 ${row.causes.length - CAUSE_LIMIT}건 더보기`}
          </button>
          <span className="hidden print:inline text-[10px] text-slate-500">
            외 {row.causes.length - CAUSE_LIMIT}건
          </span>
        </>
      )}
    </>
  );

  return (
    <section
      className={`bg-white rounded-2xl border border-slate-300 shadow-sm p-5 print:p-3 print:shadow-none space-y-4 print:space-y-2 ${
        includeInPrint ? "" : "print:hidden"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center no-print shrink-0">
            <Pin className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              주요 고액 · 예산 초과 지출 체크
            </h2>
            <p className="text-[13px] print:text-[10px] text-slate-500">
              {selectedYear}년 {periodLabel} · 고액 지출 단건 {formatManwon(threshold)} 이상
              {includeFixedPay ? " (고정 사례비 포함)" : " (고정 사례비 제외)"} · 예산 초과는 연초~
              {endMonth}월 누계 기준
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-300">
            {THRESHOLD_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setThreshold(t)}
                className={`px-2.5 py-1 rounded-md text-[13px] font-semibold whitespace-nowrap ${
                  threshold === t ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                }`}
              >
                {formatManwon(t)}
                {t === THRESHOLD_OPTIONS[0] ? " (기본)" : ""}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeFixedPay}
              onChange={(e) => setIncludeFixedPay(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            고정 사례비 포함
          </label>
          <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeInPrint}
              onChange={(e) => setIncludeInPrint(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            인쇄에 포함
          </label>
        </div>
      </div>

      {/* ① 고액 지출 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] print:text-[11px] font-extrabold text-slate-800">
            ① 고액 지출 {highExpenses.length}건
            {highExpenses.length > 0 && (
              <span className="ml-1.5 font-semibold text-slate-500 tabular-nums">
                합계 {formatKRW(highTotal)}
              </span>
            )}
          </h3>
          {highExpenses.length > COLLAPSED_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAllHigh((v) => !v)}
              className="no-print text-xs font-semibold text-teal-700 hover:underline"
            >
              {showAllHigh ? "접기" : `전체 ${highExpenses.length}건 보기`}
            </button>
          )}
        </div>
        {highExpenses.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            선택 기간에 {formatManwon(threshold)} 이상 지출이 없습니다.
          </p>
        ) : (
          <>
            {/* 모바일: 카드형 (PC·인쇄는 아래 표 그대로) */}
            <ul className="md:hidden print:hidden space-y-2">
              {(showAllHigh ? highExpenses : highExpenses.slice(0, COLLAPSED_LIMIT)).map((e) => (
                <li key={e.id} className="rounded-xl border border-slate-200 px-3 py-2.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2 whitespace-nowrap tabular-nums">
                    <span className="text-[13px] text-slate-500">{formatDotDate(e.date)}</span>
                    <span className="text-sm font-extrabold text-slate-900">{formatKRW(e.amount)}</span>
                  </div>
                  <p className="text-[13px] leading-snug text-slate-800 break-keep [overflow-wrap:anywhere]">
                    <span className="font-bold">{e.categoryName}</span>
                    {getExpenseSubItem(e) && (
                      <span className="text-slate-500"> — {getExpenseSubItem(e)}</span>
                    )}
                  </p>
                  {(canEditNotes || notes[`exp:${e.id}`]) && renderNote(`exp:${e.id}`)}
                </li>
              ))}
            </ul>
            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-xs print:text-[10px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-300 text-slate-600 font-semibold">
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap">일자</th>
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap">세부 항목 — 소항목/내용</th>
                    <th className="py-2 print:py-1 px-2.5 text-right whitespace-nowrap">금액</th>
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap w-[34%]">한 줄 설명</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {highExpenses.map((e, idx) => (
                    <tr
                      key={e.id}
                      className={
                        !showAllHigh && idx >= COLLAPSED_LIMIT ? "hidden print:table-row" : ""
                      }
                    >
                      <td className="py-1.5 print:py-0.5 px-2.5 whitespace-nowrap tabular-nums text-slate-600">
                        {formatDotDate(e.date)}
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-slate-800">
                        <span className="font-bold">{e.categoryName}</span>
                        {getExpenseSubItem(e) && (
                          <span className="text-slate-500"> — {getExpenseSubItem(e)}</span>
                        )}
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-right whitespace-nowrap tabular-nums font-extrabold text-slate-900">
                        {formatKRW(e.amount)}
                      </td>
                      <td className="py-1 print:py-0.5 px-2.5">{renderNote(`exp:${e.id}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* ② 예산 초과 · 무예산 집행 */}
      <div className="space-y-2">
        <h3 className="text-[13px] print:text-[11px] font-extrabold text-slate-800 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 no-print" />② 예산 초과 · 무예산 집행{" "}
          {overBudgetRows.length}개 항목
        </h3>
        {overBudgetRows.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            연초~{endMonth}월 누계 기준 예산을 넘긴 세부 항목이 없습니다.
          </p>
        ) : (
          <>
            {/* 모바일: 카드형 (PC·인쇄는 아래 표 그대로) */}
            <ul className="md:hidden print:hidden space-y-2">
              {overBudgetRows.map((row) => {
                const noteKey = `over:${selectedYear}:${row.id}`;
                return (
                  <li key={row.id} className="rounded-xl border border-slate-200 px-3 py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-[14px] leading-snug break-keep [overflow-wrap:anywhere]">
                        <span className="text-[12px] text-slate-500">{row.groupName} › </span>
                        <span className="font-bold text-slate-900">{row.name}</span>
                      </p>
                      <span
                        className={`shrink-0 whitespace-nowrap tabular-nums text-[12px] font-bold px-1.5 py-0.5 rounded ${
                          row.noBudget ? "bg-amber-100 text-amber-800" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {row.noBudget ? "무예산" : formatExecRate(row.spent, row.budget)}
                      </span>
                    </div>
                    <p className="text-[13px] leading-snug text-slate-600 tabular-nums">
                      <span className="whitespace-nowrap">
                        예산 {row.noBudget ? "없음" : formatKRW(row.budget)}
                      </span>{" "}
                      <span className="whitespace-nowrap">
                        · 집행 <b className="text-slate-900">{formatKRW(row.spent)}</b>
                      </span>{" "}
                      {!row.noBudget && (
                        <span className="whitespace-nowrap font-bold text-rose-700">
                          (초과 +{formatKRW(row.spent - row.budget)})
                        </span>
                      )}
                    </p>
                    <div className="border-t border-dashed border-slate-200 pt-1.5 text-[12px] text-slate-600">
                      {renderCauses(row)}
                    </div>
                    {(canEditNotes || notes[noteKey]) && renderNote(noteKey)}
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block print:block overflow-x-auto">
              <table className="w-full text-xs print:text-[10px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-300 text-slate-600 font-semibold">
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap">세부 항목</th>
                    <th className="py-2 print:py-1 px-2.5 text-right whitespace-nowrap">연간 예산</th>
                    <th className="py-2 print:py-1 px-2.5 text-right whitespace-nowrap">누계 집행</th>
                    <th className="py-2 print:py-1 px-2.5 text-right whitespace-nowrap">예산 대비</th>
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap w-[36%]">주요 원인 (상위 {CAUSE_LIMIT}건)</th>
                    <th className="py-2 print:py-1 px-2.5 text-left whitespace-nowrap w-[22%]">한 줄 설명</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {overBudgetRows.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="py-1.5 print:py-0.5 px-2.5 whitespace-nowrap">
                        <span className="text-[11px] text-slate-400">{row.groupName} › </span>
                        <span className="font-bold text-slate-800">{row.name}</span>
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-right whitespace-nowrap tabular-nums text-slate-500">
                        {row.noBudget ? "-" : formatKRW(row.budget)}
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-right whitespace-nowrap tabular-nums font-extrabold text-slate-900">
                        {formatKRW(row.spent)}
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-right whitespace-nowrap">
                        {row.noBudget ? (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            무예산
                          </span>
                        ) : (
                          <span className="tabular-nums font-bold text-rose-700">
                            {formatExecRate(row.spent, row.budget)}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 print:py-0.5 px-2.5 text-slate-600">
                        {renderCauses(row)}
                      </td>
                      <td className="py-1 print:py-0.5 px-2.5">
                        {renderNote(`over:${selectedYear}:${row.id}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
