"use client";

import React, { useMemo } from "react";
import { ListChecks } from "lucide-react";
import { formatKRW } from "@/lib/mock-store";
import { DetailModalShell } from "@/modules/finance/components/FinanceOverviewDetailModals";

/**
 * 수입 입력 › 항목별 합계 클릭 시 여는 명단 모달
 *  - 해당 주일(조회 날짜)의 헌금자 명단 · 금액 · 성전/계좌 · 비고
 *  - 입력 칸 포커스나 위쪽 헌금 선택은 바꾸지 않음 (읽기 전용 확인용)
 */
export interface OfferingSummaryListRow {
  id: string;
  /** 여러 항목을 모아 보는 총계 명단에서만 표시 */
  categoryLabel: string;
  categoryDotCls: string;
  who: string;
  isExternal: boolean;
  memo?: string;
  amount: number;
  method: string;
}

export function OfferingSummaryListModal({
  title,
  subtitle,
  rows,
  showCategory,
  onClose,
}: {
  title: string;
  subtitle: string;
  rows: OfferingSummaryListRow[];
  /** 총계 명단(여러 항목)이면 행마다 항목 배지를 표시 */
  showCategory: boolean;
  onClose: () => void;
}) {
  const totals = useMemo(() => {
    const sanctuary = rows.filter((r) => r.method === "성전");
    const account = rows.filter((r) => r.method === "계좌");
    return {
      sum: rows.reduce((s, r) => s + r.amount, 0),
      sanctuarySum: sanctuary.reduce((s, r) => s + r.amount, 0),
      sanctuaryCount: sanctuary.length,
      accountSum: account.reduce((s, r) => s + r.amount, 0),
      accountCount: account.length,
    };
  }, [rows]);

  return (
    <DetailModalShell
      title={title}
      subtitle={subtitle}
      icon={<ListChecks className="w-4 h-4" />}
      iconTone="bg-emerald-50 text-emerald-700"
      onClose={onClose}
    >
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 min-w-0">
          <p className="text-[11px] font-semibold text-emerald-700">합계 · {rows.length}건</p>
          <p className="mt-0.5 text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap truncate text-emerald-900">
            {formatKRW(totals.sum)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 min-w-0">
          <p className="text-[11px] font-semibold text-slate-500">성전 · {totals.sanctuaryCount}건</p>
          <p className="mt-0.5 text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap truncate text-slate-900">
            {formatKRW(totals.sanctuarySum)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 min-w-0">
          <p className="text-[11px] font-semibold text-slate-500">계좌 · {totals.accountCount}건</p>
          <p className="mt-0.5 text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap truncate text-slate-900">
            {formatKRW(totals.accountSum)}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-400 py-6 text-center">입력된 내역이 없습니다.</p>
      ) : (
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm tabular-nums">
          {rows.map((r, idx) => (
            // 배치: [번호] [항목] [헌금자(외부인)] [비고] ─ 우측 [금액] [성전/계좌 고정 폭]
            <li key={r.id} className="px-3 py-2 flex items-center gap-2.5">
              <span className="w-6 shrink-0 text-right text-[11px] text-slate-400">
                {idx + 1}
              </span>
              {showCategory && (
                <span className="shrink-0 inline-flex items-center gap-1 max-w-[96px] text-[11px] font-semibold text-slate-600">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${r.categoryDotCls}`} />
                  <span className="truncate">{r.categoryLabel}</span>
                </span>
              )}
              <span className="min-w-0 flex-1 flex items-center gap-1.5">
                <span className="min-w-0 font-bold text-slate-900 truncate">
                  {r.who || <span className="font-normal text-slate-300">-</span>}
                </span>
                {r.isExternal && (
                  <span className="shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap">
                    외부인
                  </span>
                )}
                {r.memo && (
                  <span
                    title={r.memo}
                    className="min-w-0 text-[11px] sm:text-xs text-slate-500 truncate"
                  >
                    · {r.memo}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-bold text-slate-900 whitespace-nowrap tabular-nums text-right">
                {formatKRW(r.amount)}
              </span>
              <span
                className={`shrink-0 w-[42px] text-center text-[11px] font-semibold py-0.5 rounded whitespace-nowrap ${
                  r.method === "계좌"
                    ? "bg-sky-50 text-sky-700 border border-sky-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {r.method}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DetailModalShell>
  );
}
