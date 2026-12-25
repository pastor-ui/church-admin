"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { BudgetPlanPanel } from "./BudgetPlanPanel";
import { ExpenseCategoryPanel } from "./ExpenseCategoryPanel";
import { FinanceAccountsPanel } from "./FinanceAccountsPanel";
import { IncomeItemsPanel } from "./IncomeItemsPanel";

const SUB_TABS = [
  { key: "budget", label: "연간 예산 편성", Panel: BudgetPlanPanel },
  { key: "income", label: "헌금 · 기타수입 항목", Panel: IncomeItemsPanel },
  { key: "expense", label: "지출 항목 관리", Panel: ExpenseCategoryPanel },
  { key: "accounts", label: "주간 기준 · 고정 지출 · 통장 · 이월금", Panel: FinanceAccountsPanel },
] as const;

/** 교회 설정 > 재정 · 예산 설정 — 4개 소탭 */
export function FinanceItemsTab() {
  const [activeKey, setActiveKey] = useState<(typeof SUB_TABS)[number]["key"]>("budget");
  const { Panel } = SUB_TABS.find((t) => t.key === activeKey) ?? SUB_TABS[0];

  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(null), 5000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="재정 · 예산 설정"
        className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-300"
      >
        {SUB_TABS.map((t) => {
          const active = t.key === activeKey;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              data-leave-guard={active ? undefined : ""}
              onClick={() => setActiveKey(t.key)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-bold transition-colors ${
                active
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="fixed left-1/2 bottom-24 lg:bottom-8 lg:left-[calc(50%+8rem)] z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg flex items-center gap-2 break-keep"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {notice}
        </div>
      )}

      <Panel onNotice={showNotice} />
    </div>
  );
}
