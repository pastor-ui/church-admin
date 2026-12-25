"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Repeat, X } from "lucide-react";
import { getChurchWeek, getFinanceWeekBasis, sundayOfChurchWeek } from "@/lib/church-week";
import {
  formatKRW,
  formatShortDate,
  useChurchStore,
} from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import { sanitizeExpenseMemo } from "../memo";
import {
  buildMonthOccurrences,
  describeRecurringCycle,
  formatWeekInfoLabel,
  getSundayWeekInfo,
  getTemplateLabel,
  type RecurringOccurrence,
} from "../recurring";
import { RecurringTemplateManager } from "./RecurringTemplateManager";

interface RecurringTemplatesModalProps {
  isOpen: boolean;
  /** 지출 입력에서 선택된 주간의 주일 (YYYY-MM-DD) */
  weekSunday: string;
  onClose: () => void;
  onImported: (count: number) => void;
}

type ModalTab = "week" | "month" | "manage";

interface RowEdit {
  checked: boolean;
  amount: number;
  date: string;
}

/**
 * [고정 지출 불러오기] 모달
 *  - 이번 주 해당 항목(기본): 선택 주간이 그 달 몇 번째 주일인지 판별해 맞는 템플릿 자동 체크
 *  - 이번 달 전체 고정 지출: 다른 주차 항목도 미리 불러오기
 *  - 템플릿 관리: 교회 설정 > 재정 · 예산 설정과 같은 편집기
 *  이미 같은 중분류·소항목으로 입력된 건은 [입력됨] + 기본 체크 해제
 */
export function RecurringTemplatesModal({
  isOpen,
  weekSunday,
  onClose,
  onImported,
}: RecurringTemplatesModalProps) {
  const {
    recurringExpenseTemplates,
    expenses,
    settings,
    addExpensesBulk,
    guardFinanceDates,
  } = useChurchStore();

  const [tab, setTab] = useState<ModalTab>("week");
  const [edits, setEdits] = useState<Record<string, RowEdit>>({});

  const weekBasis = getFinanceWeekBasis(settings);
  const weekInfo = useMemo(() => getSundayWeekInfo(weekSunday), [weekSunday]);
  const catById = useMemo(
    () => new Map(settings.expenseCategories.map((c) => [c.id, c] as const)),
    [settings.expenseCategories]
  );

  const occurrences = useMemo<RecurringOccurrence[]>(
    () =>
      isOpen
        ? buildMonthOccurrences(
            recurringExpenseTemplates,
            weekInfo.yearMonth,
            expenses,
            (id) => catById.get(id),
            (d) => sundayOfChurchWeek(d, weekBasis)
          )
        : [],
    [isOpen, recurringExpenseTemplates, weekInfo.yearMonth, expenses, catById, weekBasis]
  );

  // 열 때·주간이 바뀔 때·템플릿이 바뀔 때 기본값: 이번 주 + 미입력 + 사용 가능한 분류만 체크
  const occurrenceSignature = occurrences
    .map((o) => `${o.key}:${o.template.amount}:${o.registered ? 1 : 0}`)
    .join("|");
  const sessionRef = useRef("");
  useEffect(() => {
    if (!isOpen) return;
    // 새로 열었거나 주간이 바뀌면 이전 편집값을 버리고 기본값으로
    const session = weekSunday;
    const fresh = sessionRef.current !== session;
    sessionRef.current = session;
    setEdits((prevAll) => {
      const prev = fresh ? {} : prevAll;
      const next: Record<string, RowEdit> = {};
      for (const o of occurrences) {
        const cat = catById.get(o.template.categoryId);
        const usable = !!cat && !cat.isHidden;
        next[o.key] = prev[o.key] ?? {
          checked: usable && !o.registered && o.sundayISO === weekSunday,
          amount: o.template.amount,
          date: o.sundayISO,
        };
        if (o.registered && prev[o.key]?.checked && !next[o.key].checked) {
          next[o.key] = { ...next[o.key], checked: false };
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, occurrenceSignature, weekSunday]);

  useEffect(() => {
    // 닫힐 때도 기본 탭으로 돌려 다시 열 때 이전 탭이 잠깐 보이지 않게
    setTab("week");
    if (!isOpen) sessionRef.current = "";
  }, [isOpen, weekSunday]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const weekRows = occurrences.filter((o) => o.sundayISO === weekSunday);
  const visibleRows = tab === "week" ? weekRows : tab === "month" ? occurrences : [];
  const activeTemplateCount = recurringExpenseTemplates.filter((t) => t.isActive !== false).length;

  const selected = occurrences.filter((o) => {
    const ed = edits[o.key];
    const cat = catById.get(o.template.categoryId);
    return ed?.checked && ed.amount > 0 && !!ed.date && !!cat && !cat.isHidden;
  });
  const selectedTotal = selected.reduce((s, o) => s + (edits[o.key]?.amount ?? 0), 0);

  const patchRow = (key: string, patch: Partial<RowEdit>) =>
    setEdits((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  const handleBulkAdd = () => {
    if (selected.length === 0) return;
    const inputs = selected.map((o) => {
      const ed = edits[o.key];
      const cat = catById.get(o.template.categoryId)!;
      return {
        date: ed.date,
        categoryId: cat.id,
        groupName: cat.groupName,
        categoryName: cat.name,
        taxType: cat.taxType,
        accountId: o.template.accountId,
        amount: ed.amount,
        memo: sanitizeExpenseMemo(o.template.memo, cat.name),
      };
    });
    // 확인 잠금(결재 완료)된 달이 섞여 있으면 안내만 하고 중단
    if (guardFinanceDates(inputs.map((i) => i.date))) return;
    addExpensesBulk(inputs);
    onImported(inputs.length);
    onClose();
  };

  const tabBtn = (key: ModalTab, label: string, count?: number) => (
    <button
      key={key}
      type="button"
      onClick={() => setTab(key)}
      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
        tab === key
          ? "bg-rose-600 text-white shadow-xs"
          : "bg-white text-slate-700 border border-slate-300 hover:bg-rose-50/60"
      }`}
    >
      {label}
      {count !== undefined && (
        <span className={`ml-1 tabular-nums ${tab === key ? "text-rose-100" : "text-slate-400"}`}>
          {count}
        </span>
      )}
    </button>
  );

  const monthLabel = `${Number(weekInfo.yearMonth.slice(0, 4))}년 ${weekInfo.month}월`;

  return (
    <div
      className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <Repeat className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">고정 지출 불러오기</h2>
              <p className="text-xs text-slate-500">
                선택 주간:{" "}
                <strong className="text-rose-700">
                  {formatShortDate(weekSunday)} 주일 · {formatWeekInfoLabel(weekInfo)}
                </strong>{" "}
                ({getChurchWeek(weekSunday, weekBasis).shortRange})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 px-5 py-2.5 border-b border-slate-200 bg-slate-50 shrink-0">
          {tabBtn("week", "이번 주 해당 항목", weekRows.length)}
          {tabBtn("month", `${weekInfo.month}월 전체 고정 지출`, occurrences.length)}
          {tabBtn("manage", "템플릿 관리", recurringExpenseTemplates.length)}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === "manage" ? (
            <RecurringTemplateManager compact />
          ) : visibleRows.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-500">
                {activeTemplateCount === 0
                  ? "사용 중인 고정 지출 템플릿이 없습니다."
                  : tab === "week"
                  ? `${formatWeekInfoLabel(weekInfo)}에 해당하는 고정 지출이 없습니다.`
                  : `${monthLabel}에 해당하는 고정 지출이 없습니다.`}
              </p>
              <button
                type="button"
                onClick={() => setTab(activeTemplateCount === 0 || tab === "month" ? "manage" : "month")}
                className="text-xs font-bold text-rose-700 underline underline-offset-2"
              >
                {activeTemplateCount === 0 || tab === "month"
                  ? "템플릿 관리에서 추가하기"
                  : `${weekInfo.month}월 전체 고정 지출 보기`}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-slate-300 rounded-xl overflow-hidden">
              {visibleRows.map((o) => {
                const ed = edits[o.key];
                const cat = catById.get(o.template.categoryId);
                const unusable = !cat || cat.isHidden;
                const isThisWeek = o.sundayISO === weekSunday;
                return (
                  <li
                    key={o.key}
                    className={`flex flex-col md:flex-row md:items-center gap-2 px-3 py-2.5 ${
                      ed?.checked ? "bg-rose-50/50" : o.registered ? "bg-slate-50" : "bg-white"
                    }`}
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!ed?.checked}
                        disabled={unusable}
                        onChange={(e) => patchRow(o.key, { checked: e.target.checked })}
                        className="mt-1 w-4 h-4 accent-rose-600 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">
                            {getTemplateLabel(o.template, cat?.name)}
                          </span>
                          <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                            {describeRecurringCycle(o.template)}
                          </span>
                          {tab === "month" && (
                            <span
                              className={`text-[12px] font-bold px-1.5 py-0.5 rounded ${
                                isThisWeek ? "bg-rose-600 text-white" : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {o.week.week}주{isThisWeek ? " · 이번 주" : ""}
                            </span>
                          )}
                          {o.registered && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[12px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"
                              title={`${formatShortDate(o.registered.date)}에 ${formatKRW(o.registered.amount)} 입력됨`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              입력됨 {formatShortDate(o.registered.date)}
                            </span>
                          )}
                          {unusable && (
                            <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                              {cat ? "숨김 항목 — 템플릿 관리에서 분류 변경" : "분류 없음"}
                            </span>
                          )}
                        </span>
                        <span className="block text-[12px] text-slate-500">
                          {cat ? `${cat.groupName} > ${cat.name}` : o.template.title}
                        </span>
                      </span>
                    </label>
                    <div className="flex items-center gap-2 md:shrink-0 pl-6 md:pl-0">
                      <input
                        type="date"
                        value={ed?.date ?? o.sundayISO}
                        disabled={unusable}
                        onChange={(e) => e.target.value && patchRow(o.key, { date: e.target.value })}
                        aria-label="지출 일자"
                        className="w-[138px] h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold tabular-nums text-slate-800 disabled:bg-slate-100"
                      />
                      <div className="w-36">
                        <KoreanAmountInput
                          value={ed?.amount ?? o.template.amount}
                          onChange={(v) => patchRow(o.key, { amount: v })}
                          showHint={false}
                          disabled={unusable}
                          ariaLabel="불러올 금액"
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm font-extrabold text-slate-900"
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {tab !== "manage" && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-slate-300 bg-slate-50 shrink-0">
            <span className="text-xs text-slate-600">
              선택 <strong className="text-slate-900">{selected.length}건</strong> · 합계{" "}
              <strong className="text-rose-700 tabular-nums text-sm">{formatKRW(selectedTotal)}</strong>
              <span className="hidden sm:inline text-slate-400">
                {" "}
                · 같은 중분류·소항목이 이미 있으면 [입력됨]으로 체크 해제
              </span>
            </span>
            <button
              type="button"
              onClick={handleBulkAdd}
              disabled={selected.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-extrabold hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400"
            >
              선택 항목 일괄 추가
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
