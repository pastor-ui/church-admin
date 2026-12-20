"use client";

import React, { useMemo, useState } from "react";
import { CalendarCheck2, Pencil, RotateCcw, Save, X } from "lucide-react";
import {
  formatKRW,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import {
  computeAutoOpeningForYear,
  getConfirmedOpeningYears,
} from "@/modules/finance/opening-balance";

/**
 * 교회 설정 > 통장 관리 — 연도별 '연초 확정 이월금(주통장)' 입력·수정·해제
 * 확정값이 있는 연도는 결산표·주계표·현재 주통장 잔액을 그 금액 + 그해 이후 수입·지출로 계산하고,
 * 없는 연도는 전년도 말 잔액에서 자동 이월된다.
 */
export function YearlyOpeningBalanceCard() {
  const { settings, offerings, expenses, setYearlyOpeningBalance } =
    useChurchStore();

  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [amount, setAmount] = useState(0);
  const [editingYear, setEditingYear] = useState<number | null>(null);
  const [editAmount, setEditAmount] = useState(0);

  const primary =
    settings.bankAccounts.find((a) => !isBuildingFundAccount(a) && a.isDefault) ??
    settings.bankAccounts.find((a) => !isBuildingFundAccount(a));
  const buildingIds = useMemo(
    () =>
      new Set(
        settings.bankAccounts
          .filter((a) => isBuildingFundAccount(a))
          .map((a) => a.id)
      ),
    [settings.bankAccounts]
  );

  const confirmed = settings.yearlyOpeningBalances ?? {};
  const confirmedYears = getConfirmedOpeningYears(confirmed);

  const autoFor = (y: number) =>
    computeAutoOpeningForYear({
      year: y,
      initialBalance: primary?.initialBalance ?? 0,
      yearlyOpeningBalances: confirmed,
      offerings,
      expenses,
      include: (id) => !buildingIds.has(id),
    });

  const autoForSelected = autoFor(year);

  const yearOptions = useMemo(() => {
    const ys = new Set<number>();
    for (let y = thisYear + 1; y >= thisYear - 10; y -= 1) ys.add(y);
    confirmedYears.forEach((y) => ys.add(y));
    return Array.from(ys).sort((a, b) => b - a);
  }, [thisYear, confirmedYears]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmed[String(year)] !== undefined) {
      const ok = window.confirm(
        `${year}년 확정 이월금을 ${formatKRW(confirmed[String(year)])} → ${formatKRW(amount)}(으)로 바꿀까요?`
      );
      if (!ok) return;
    }
    setYearlyOpeningBalance(year, amount);
  };

  const handleClear = (y: number) => {
    const ok = window.confirm(
      `${y}년 연초 확정 이월금을 해제할까요?\n해제하면 ${y}년은 전년도 말 장부 잔액에서 자동 이월됩니다.`
    );
    if (ok) setYearlyOpeningBalance(y, null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
          <CalendarCheck2 className="w-4 h-4 text-teal-700" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            연초 확정 이월금 (주통장)
          </h2>
          <p className="text-[13px] text-slate-500 leading-relaxed">
            평소에는 전년도 말 잔액이 자동으로 이월됩니다. 실제 통장과 맞춰 연초
            잔액을 확정하면, 그해부터의 결산표·주계표·현재 잔액은{" "}
            <strong className="text-slate-700">
              확정 이월금 + 그해 이후 수입·지출
            </strong>
            로만 계산되어 이전 연도 장부 오차가 넘어오지 않습니다.
          </p>
        </div>
      </div>

      {confirmedYears.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {[...confirmedYears].reverse().map((y) => {
            const value = confirmed[String(y)];
            const auto = autoFor(y);
            const gap = value - auto;
            const isEditing = editingYear === y;
            return (
              <li
                key={y}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {y}년 1월 1일{" "}
                    {!isEditing && (
                      <span className="text-teal-800">{formatKRW(value)}</span>
                    )}
                  </p>
                  <p className="text-[12px] text-slate-500 tabular-nums">
                    자동 이월 계산값 {formatKRW(auto)}
                    {gap !== 0
                      ? ` · 차이 ${gap > 0 ? "+" : ""}${formatKRW(gap)}`
                      : " · 차이 없음"}
                  </p>
                </div>
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <div className="w-40">
                      <KoreanAmountInput
                        value={editAmount}
                        onChange={setEditAmount}
                        compactHint
                        autoFocus
                        ariaLabel={`${y}년 연초 확정 이월금`}
                        onEnter={(amt) => {
                          setYearlyOpeningBalance(y, amt);
                          setEditingYear(null);
                        }}
                        onEscape={() => setEditingYear(null)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setYearlyOpeningBalance(y, editAmount);
                        setEditingYear(null);
                      }}
                      className="p-1.5 rounded-lg text-teal-700 hover:bg-teal-50"
                      aria-label="저장"
                    >
                      <Save className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingYear(null)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                      aria-label="취소"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingYear(y);
                        setEditAmount(value);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      수정
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClear(y)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[13px] font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      해제
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[13px] text-slate-500 rounded-xl border border-dashed border-slate-300 px-3 py-2.5">
          확정된 연도가 없습니다. 모든 연도가 기초잔액에서 자동 이월됩니다.
        </p>
      )}

      <form
        onSubmit={handleConfirm}
        className="flex flex-wrap items-start gap-2"
      >
        <select
          value={year}
          onChange={(e) => {
            const y = Number(e.target.value);
            setYear(y);
            setAmount(confirmed[String(y)] ?? 0);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          aria-label="연도"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {y}년{confirmed[String(y)] !== undefined ? " (확정됨)" : ""}
            </option>
          ))}
        </select>
        <div className="w-44">
          <KoreanAmountInput
            value={amount}
            onChange={setAmount}
            placeholder="1월 1일 통장 잔액"
            compactHint
            ariaLabel="연초 확정 이월금"
          />
        </div>
        <button
          type="button"
          onClick={() => setAmount(autoForSelected)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          title="전년도 말 장부 잔액을 불러옵니다"
        >
          자동값 {formatKRW(autoForSelected)} 불러오기
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
        >
          <Save className="w-4 h-4" />
          {confirmed[String(year)] !== undefined ? "확정값 변경" : "이월금 확정"}
        </button>
      </form>
    </div>
  );
}
