"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CalendarRange } from "lucide-react";
import {
  formatKRW,
  formatShortDate,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { getFinanceWeekBasis, WEEK_BASIS_LABELS, type WeekBasis } from "@/lib/church-week";
import { previewWeekBasisChange } from "@/modules/finance/week-basis-change";
import { ConfirmDialog } from "./ConfirmDialog";
import { WeekBasisOptions } from "./WeekBasisOptions";

/** 처음에는 최근 주간만 보여 주고, 나머지는 눌러서 펼침 */
const FIRST_ROWS = 4;

/**
 * 재정 · 예산 설정 > 한 주의 기준 — 바꾸면 지난 주간까지 모두 새 기준으로 다시 묶습니다.
 * 저장된 날짜와 금액은 그대로이고, 바꾸기 전에 합계가 달라지는 주간을 보여 줍니다.
 */
export function WeekBasisCard({ onNotice }: { onNotice: (msg: string) => void }) {
  const { settings, access, setFinanceWeekBasis } = useChurchStore();
  const saved = getFinanceWeekBasis(settings);
  const [picked, setPicked] = useState<WeekBasis | null>(null);

  const apply = (next: WeekBasis) => {
    setFinanceWeekBasis(next);
    setPicked(null);
    onNotice(`한 주의 기준을 ${WEEK_BASIS_LABELS[next]}로 바꿨습니다.`);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
          <CalendarRange className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">한 주의 기준 (수입 · 지출)</h2>
          <p className="text-xs text-slate-500 leading-relaxed break-keep">
            주간 결산, 주계표, 지출 입력에서 한 주를 어떻게 묶을지 고릅니다. 월간 · 연간 결산과 기부금
            영수증은 적은 날짜로 계산하므로 어느 쪽이든 같습니다.
          </p>
        </div>
      </div>

      <WeekBasisOptions
        value={saved}
        disabled={!access.isAdmin}
        onChange={(next) => next !== saved && setPicked(next)}
      />
      {!access.isAdmin && (
        <p className="text-[12px] text-slate-400">담임목사만 변경할 수 있습니다.</p>
      )}

      {picked && (
        <WeekBasisChangeDialog
          from={saved}
          to={picked}
          onConfirm={() => apply(picked)}
          onCancel={() => setPicked(null)}
        />
      )}
    </section>
  );
}

function WeekBasisChangeDialog({
  from,
  to,
  onConfirm,
  onCancel,
}: {
  from: WeekBasis;
  to: WeekBasis;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { settings, offerings, expenses } = useChurchStore();
  const [showAll, setShowAll] = useState(false);
  // 주계표와 같은 범위(건축기금 통장 제외)로 비교
  const { movedCount, rows } = useMemo(() => {
    const buildingIds = new Set(
      settings.bankAccounts.filter(isBuildingFundAccount).map((a) => a.id)
    );
    const operating = (r: { accountId: string }) => !buildingIds.has(r.accountId);
    return previewWeekBasisChange(
      offerings.filter(operating),
      expenses.filter(operating),
      from,
      to
    );
  }, [settings.bankAccounts, offerings, expenses, from, to]);
  const visible = showAll ? rows : rows.slice(0, FIRST_ROWS);

  return (
    <ConfirmDialog
      title={`한 주의 기준을 ${WEEK_BASIS_LABELS[to]}로 바꿀까요?`}
      confirmLabel="바꾸기"
      tone="amber"
      wide
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="space-y-3">
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-950">
          <AlertTriangle className="w-4 h-4 mt-1 shrink-0 text-amber-600" />
          <span>
            <strong>지난 주간까지 모두 새 기준으로 다시 묶습니다.</strong> 이미 인쇄한 주계표가 있으면
            숫자가 달라질 수 있습니다.
          </span>
        </p>

        {rows.length === 0 ? (
          <p>
            {movedCount === 0
              ? "평일에 적은 수입 · 지출이 없어, 합계가 달라지는 주간은 없습니다."
              : "합계가 달라지는 주간은 없습니다."}
          </p>
        ) : (
          <>
            <p>
              평일(월~토)에 적은 내역 <strong>{movedCount}건</strong>이{" "}
              {to === "sun-sat" ? "앞 주일" : "다음 주일"}의 주간으로 옮겨져,{" "}
              <strong>{rows.length}개 주간</strong>의 합계가 달라집니다.
            </p>
            <div className="rounded-xl border border-slate-300 overflow-hidden">
              <ul className="divide-y divide-slate-200 text-[13px] tabular-nums">
                {visible.map((r) => (
                  <li key={r.sundayISO} className="px-3.5 py-2.5 space-y-0.5">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <strong className="text-slate-900">
                        {r.sundayISO.slice(0, 4)}.{formatShortDate(r.sundayISO)} 주간
                      </strong>
                      <span className="text-xs text-slate-500">
                        {r.before.shortRange} →{" "}
                        <span className="font-semibold text-slate-700">{r.after.shortRange}</span>
                      </span>
                    </p>
                    <div className="sm:grid sm:grid-cols-2 sm:gap-x-4">
                      <ChangedAmount label="수입" before={r.before.income} after={r.after.income} />
                      <ChangedAmount label="지출" before={r.before.expense} after={r.after.expense} />
                    </div>
                  </li>
                ))}
              </ul>
              {rows.length > visible.length && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="w-full border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-slate-100"
                >
                  나머지 {rows.length - visible.length}개 주간도 보기
                </button>
              )}
            </div>
          </>
        )}

        <p className="text-[13px] text-slate-600">
          적어 두신 날짜와 금액, 통장 잔액, 월간 · 연간 결산, 예산, 기부금 영수증, 주보용 명단은 그대로입니다.
          다시 {WEEK_BASIS_LABELS[from]}로 되돌리면 지금 숫자로 돌아옵니다.
        </p>
      </div>
    </ConfirmDialog>
  );
}

function ChangedAmount({
  label,
  before,
  after,
}: {
  label: string;
  before: number;
  after: number;
}) {
  return (
    <p className="whitespace-nowrap text-slate-500">
      {label} {formatKRW(before)}
      {before !== after && (
        <>
          {" → "}
          <strong className="text-slate-900">{formatKRW(after)}</strong>
        </>
      )}
    </p>
  );
}
