"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Lock, LockOpen, Pencil, Receipt, Save, Scale, Undo2, Wallet, X } from "lucide-react";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import { formatKRW, getOfferingCategoryKind, useChurchStore } from "@/lib/mock-store";
import { canWritePath } from "@/modules/auth/permissions";
import { diffYearBudget, isBudgetYearLocked, type BudgetPatch } from "../budget-protection";
import type { ExpenseTaxType } from "../types";
import {
  collectBudgetYears,
  getBudgetSource,
  getBudgetSourceLabel,
  getBudgetYear,
  getYearBudget,
  getYearBudgetMap,
  type BudgetKind,
} from "../year-budgets";
import { ConfirmDialog } from "./ConfirmDialog";
import { HiddenBadge } from "./FinanceItemControls";

const LOCKED_HINT = "확정 잠금을 해제하면 사용할 수 있습니다";

/**
 * [YYYY년 예산 복사] 활성화 규칙
 *  - 확정 잠금을 풀면 어느 연도든 사용 가능. 수정 모드에 금액을 채우기만 하고 저장해야 반영됨
 *  - 복사할 전년도 예산 합계가 0원이면 비활성화 (0원 덮어쓰기 방지)
 */
function getBudgetCopyAvailability(
  locked: boolean,
  prevYearTotal: number
): { enabled: boolean; reason: string } {
  if (locked) return { enabled: false, reason: LOCKED_HINT };
  if (prevYearTotal <= 0) {
    return { enabled: false, reason: "복사할 전년도 예산이 없습니다" };
  }
  return {
    enabled: true,
    reason: "전년도 예산을 수정 모드에 채웁니다. 저장하기 전에는 실제 예산이 바뀌지 않습니다",
  };
}

type BudgetCat = { id: string; name: string; annualBudget?: number; isHidden?: boolean };
interface BudgetGroup {
  key: string;
  name: string;
  items: (BudgetCat & { taxType?: ExpenseTaxType })[];
}
type Draft = Record<BudgetKind, Record<string, number>>;
const EMPTY_DRAFT: Draft = { offering: {}, expense: {} };

/**
 * 재정 · 예산 설정 > 연간 예산 편성
 *  - 평소에는 숫자만 보이는 읽기 전용, [예산 수정하기]를 눌러야 입력칸이 열림
 *  - 수정 모드에서는 [예산 수정하기]가 있던 바로 그 자리에 같은 크기의 [취소 (원래대로)]가 옴
 *    (그 자리에 [YYYY년 예산 복사]가 밀려오면 취소하려다 잘못 누르게 됨)
 *  - 수정 중인 금액은 이 화면의 임시 상태(draft)로만 두고, [변경사항 저장]에서 한 번에 저장·이력 기록
 */
export function BudgetPlanPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const { settings, offerings, expenses, access, saveYearBudgets, setBudgetYearLock } =
    useChurchStore();
  const canEdit = canWritePath(access.roles, "/settings");

  const liveBudgetYear = getBudgetYear(settings);
  const [year, setYear] = useState<number>(() =>
    Math.max(new Date().getFullYear(), getBudgetYear(settings))
  );
  const yearOptions = useMemo(() => {
    const dates: string[] = [];
    for (const o of offerings) dates.push(o.date);
    for (const e of expenses) dates.push(e.date);
    return collectBudgetYears(settings, dates);
  }, [settings, offerings, expenses]);
  const source = getBudgetSource(settings, year);
  const locked = isBudgetYearLocked(settings, year);

  // ---- 수정 모드 ----
  const [draft, setDraft] = useState<Draft | null>(null);
  const editing = draft !== null;
  /** 확인창: 저장 요약 · 취소 · 잠금 해제 */
  const [dialog, setDialog] = useState<{ type: "save" | "discard" | "unlock" } | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const baseOf = (kind: BudgetKind, cat: BudgetCat) => getYearBudget(settings, kind, cat, year);
  const valueOf = (kind: BudgetKind, cat: BudgetCat) =>
    draft?.[kind][cat.id] ?? baseOf(kind, cat);
  const changes = useMemo(
    () => (draft ? diffYearBudget(settings, year, draft) : []),
    [draft, settings, year]
  );
  const changedIds = useMemo(
    () => new Set(changes.map((c) => `${c.kind}:${c.id}`)),
    [changes]
  );
  // 아직 편성 전인 새해는 금액을 바꾸지 않아도 저장해서 확정할 수 있음
  const canSave = changes.length > 0 || source === "carryover";
  const dirty = changes.length > 0;

  const setAmount = (kind: BudgetKind, id: string, amount: number) =>
    setDraft((prev) =>
      prev && prev[kind][id] !== amount
        ? { ...prev, [kind]: { ...prev[kind], [id]: amount } }
        : prev
    );
  const revertOne = (kind: BudgetKind, id: string) =>
    setDraft((prev) => {
      if (!prev) return prev;
      const rest = { ...prev[kind] };
      delete rest[id];
      return { ...prev, [kind]: rest };
    });

  const handleCancel = () => {
    if (dirty) setDialog({ type: "discard" });
    else setDraft(null);
  };
  const handleSave = () => {
    if (!draft) return;
    const patch: BudgetPatch = { offering: {}, expense: {} };
    if (source === "carryover") {
      // 이어서 보이던 금액까지 그대로 새해 예산으로 확정
      for (const c of settings.offeringCategories) patch.offering![c.id] = valueOf("offering", c);
      for (const c of settings.expenseCategories) patch.expense![c.id] = valueOf("expense", c);
    } else {
      for (const c of changes) patch[c.kind]![c.id] = c.after;
    }
    setDialog(null);
    if (!saveYearBudgets(year, patch)) {
      window.alert(
        locked
          ? "다른 기기에서 이 연도의 예산을 확정 잠금해 저장하지 못했습니다."
          : "예산을 저장할 권한이 없습니다."
      );
      return;
    }
    setDraft(null);
    onNotice(
      changes.length > 0
        ? `${year}년 예산 ${changes.length}개 항목을 저장하고 재정 변경 이력에 남겼습니다.`
        : `${year}년 예산을 저장했습니다.`
    );
  };

  // 저장하지 않고 화면을 떠나려 할 때: 새로고침·닫기 + 앱 안의 메뉴·탭 이동
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      const leaving = (e.target as Element | null)?.closest?.("a[href], [data-leave-guard]");
      if (!leaving) return;
      if (
        !window.confirm("저장하지 않은 예산 변경이 있습니다.\n저장하지 않고 이동할까요?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  // ---- 표 구성 (설정 순서) ----
  // 숨김 항목: 그해 예산이 있으면 `숨김` 배지와 함께 원래 자리에. 지난 연도를 수정할 때는 0원이어도 입력 가능
  const isShown = (kind: BudgetKind, cat: BudgetCat) =>
    !cat.isHidden ||
    baseOf(kind, cat) > 0 ||
    draft?.[kind][cat.id] !== undefined ||
    (editing && (source === "saved" || source === "none"));
  const donation = settings.offeringCategories.filter(
    (c) => getOfferingCategoryKind(c) !== "non_donation"
  );
  const misc = settings.offeringCategories.filter(
    (c) => getOfferingCategoryKind(c) === "non_donation"
  );
  const incomeGroups: BudgetGroup[] = [
    { key: "donation", name: "헌금", items: donation },
    { key: "misc", name: "기타 수입", items: misc },
  ];
  const expenseGroups = useMemo(() => {
    const map = new Map<string, BudgetGroup>();
    for (const c of settings.expenseCategories) {
      const grp = map.get(c.groupName);
      if (grp) grp.items.push(c);
      else map.set(c.groupName, { key: c.groupName, name: c.groupName, items: [c] });
    }
    return Array.from(map.values());
  }, [settings.expenseCategories]);

  const sumOf = (kind: BudgetKind, cats: BudgetCat[]) =>
    cats.reduce((s, c) => s + valueOf(kind, c), 0);
  const totalOffering = sumOf("offering", settings.offeringCategories);
  const totalExpense = sumOf("expense", settings.expenseCategories);
  const diff = totalOffering - totalExpense;

  // ---- 전년도 예산 복사 ----
  const copy = useMemo(() => {
    const total = (kind: BudgetKind) =>
      Object.values(getYearBudgetMap(settings, kind, year - 1)).reduce(
        (acc, v) => acc + (Number.isFinite(v) ? v : 0),
        0
      );
    return getBudgetCopyAvailability(locked, total("offering") + total("expense"));
  }, [settings, year, locked]);
  const handleCopy = () => {
    if (!copy.enabled) return;
    // 숨김 항목의 예산은 다른 연도로 복사하지 않음 (그해에 이미 있던 금액은 그대로)
    const from = (kind: BudgetKind, cats: BudgetCat[]) =>
      Object.fromEntries(
        cats
          .filter((c) => !c.isHidden)
          .map((c) => [c.id, getYearBudget(settings, kind, c, year - 1)])
      );
    const filled: Draft = {
      offering: { ...draft?.offering, ...from("offering", settings.offeringCategories) },
      expense: { ...draft?.expense, ...from("expense", settings.expenseCategories) },
    };
    setDraft(filled);
  };

  // 확정 잠금 스위치: 오른쪽 = 잠금. 풀 때만 한 번 확인
  const lockHint = editing
    ? "수정 모드를 마친 뒤 잠글 수 있습니다"
    : source === "carryover" && !locked
    ? "아직 편성하지 않은 연도입니다. 예산을 저장한 뒤 잠글 수 있습니다"
    : locked
    ? "누르면 확인 후 잠금을 풉니다"
    : "누르면 바로 확정 잠금합니다";
  const lockDisabled = !canEdit || editing || (source === "carryover" && !locked);
  const toggleLock = () => {
    if (locked) {
      setDialog({ type: "unlock" });
      return;
    }
    if (setBudgetYearLock(year, true)) onNotice(`${year}년 예산을 확정 잠금했습니다.`);
  };

  const tableProps = { editing, changedIds, baseOf, valueOf, isShown, setAmount, revertOne };
  const btn =
    "inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none";
  /** [예산 수정하기]와 [취소 (원래대로)]의 폭을 같게 해 옆 버튼이 움직이지 않게 함 */
  const editSlot = "w-34 justify-center";

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-4 border-b border-slate-300">
        <div className="flex items-center gap-2.5 mr-auto">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">연간 예산 편성</h2>
            <p className="text-xs text-slate-500 break-keep">
              연도별로 보관되어 그해 결산표에 나옵니다
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="예산 연도"
            value={year}
            disabled={editing}
            title={editing ? "수정 모드를 마친 뒤 연도를 바꿀 수 있습니다" : undefined}
            onChange={(e) => setYear(Number(e.target.value))}
            className="h-9 px-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr}년 예산{yr === liveBudgetYear ? " (현재)" : ""}
              </option>
            ))}
          </select>
          <span title={lockHint} className="inline-flex mr-1">
            <button
              type="button"
              role="switch"
              aria-checked={locked}
              aria-label={`${year}년 예산 확정 잠금`}
              onClick={toggleLock}
              disabled={lockDisabled}
              className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2 rounded-xl text-sm font-bold whitespace-nowrap hover:bg-slate-100 disabled:opacity-60 disabled:pointer-events-none"
            >
              <span
                className={`relative w-[52px] h-7 rounded-full transition-colors duration-200 ${
                  locked ? "bg-teal-800" : "bg-slate-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center transition-transform duration-200 ${
                    locked ? "translate-x-6 text-teal-800" : "text-amber-600"
                  }`}
                >
                  {locked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                </span>
              </span>
              <span className={locked ? "text-teal-900" : "text-amber-700"}>
                {locked ? "확정 잠금" : "잠금 해제"}
              </span>
            </button>
          </span>
          {canEdit && (
            <>
              {/* disabled 버튼은 툴팁이 안 뜨는 브라우저가 있어 감싼 span에 title */}
              <span title={copy.reason} className="inline-flex">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!copy.enabled}
                  aria-label={`${year - 1}년 예산 복사 — ${copy.reason}`}
                  className={`${btn} bg-slate-100 hover:bg-slate-200 text-slate-700`}
                >
                  <Copy className="w-3.5 h-3.5" />
                  {year - 1}년 예산 복사
                </button>
              </span>
              {editing ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  className={`${btn} ${editSlot} border border-amber-300 bg-white text-slate-700 hover:bg-amber-100`}
                >
                  <X className="w-3.5 h-3.5" />
                  취소 (원래대로)
                </button>
              ) : (
                <span title={locked ? LOCKED_HINT : undefined} className="inline-flex">
                  <button
                    type="button"
                    onClick={() => setDraft(EMPTY_DRAFT)}
                    disabled={locked}
                    className={`${btn} ${editSlot} bg-teal-700 text-white hover:bg-teal-800`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    예산 수정하기
                  </button>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {editing && (
        <div className="sticky top-[60px] lg:top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 shadow-md">
          <p className="text-sm font-bold text-amber-950" role="status">
            <span className="tabular-nums">{changes.length}개 항목 수정됨</span>
            <span className="ml-2 text-xs font-semibold text-amber-800 tabular-nums">
              수입 {formatKRW(totalOffering)} · 지출 {formatKRW(totalExpense)}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setDialog({ type: "save" })}
            disabled={!canSave}
            className={`${btn} ml-auto bg-teal-700 text-white hover:bg-teal-800`}
          >
            <Save className="w-3.5 h-3.5" />
            변경사항 저장
          </button>
        </div>
      )}

      {source !== "current" && (
        <p
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold break-keep border ${
            source === "saved"
              ? "bg-sky-50 text-sky-900 border-sky-200"
              : "bg-amber-50 text-amber-900 border-amber-200"
          }`}
        >
          {getBudgetSourceLabel(settings, year)}
          {source === "saved" && " · 고쳐서 저장하면 그해 결산표 예산도 바뀝니다"}
          {source === "carryover" &&
            ` · 수정 모드에서 저장하면 ${year}년 예산으로 확정되고 ${liveBudgetYear}년 예산은 그대로 보관됩니다`}
          {source === "none" && " · 입력해 저장하면 그해 결산표의 예산·잔액에 반영됩니다"}
        </p>
      )}

      {/* 합계 3칸 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 px-4 py-3">
          <p className="text-[13px] font-semibold text-emerald-800">수입 예산 합계</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-900 mt-0.5">
            {formatKRW(totalOffering)}
          </p>
        </div>
        <div className="rounded-xl bg-sky-50/60 border border-sky-200/70 px-4 py-3">
          <p className="text-[13px] font-semibold text-sky-900">지출 예산 합계</p>
          <p className="text-lg font-extrabold tabular-nums text-slate-900 mt-0.5">
            {formatKRW(totalExpense)}
          </p>
        </div>
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between ${
            diff === 0
              ? "bg-teal-50 border-teal-300"
              : diff > 0
              ? "bg-slate-50 border-slate-300"
              : "bg-amber-50 border-amber-300"
          }`}
        >
          <div>
            <p className="text-[13px] font-semibold text-slate-600">수입 − 지출 차액</p>
            <p
              className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                diff < 0 ? "text-amber-800" : "text-teal-800"
              }`}
            >
              {diff > 0 ? `+${formatKRW(diff)}` : formatKRW(diff)}
            </p>
          </div>
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
              diff === 0
                ? "bg-teal-700 text-white"
                : diff > 0
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-200 text-amber-900"
            }`}
          >
            {diff === 0 ? "완전 균형" : diff > 0 ? "여유 편성" : "지출 초과"}
          </span>
        </div>
      </div>

      {editing && (
        <p className="text-xs text-slate-500 break-keep">
          금액 칸에 &apos;4800만&apos;, &apos;3.5만&apos;처럼 줄여 쓸 수 있습니다. 저장하기 전까지는
          실제 예산이 바뀌지 않습니다.
        </p>
      )}

      {/* 좌: 수입 / 우: 지출 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <BudgetTable
          kind="offering"
          title="수입 예산 (헌금 · 기타수입)"
          icon={<Wallet className="w-4 h-4 text-emerald-700" />}
          headClass="bg-emerald-50/80"
          groups={incomeGroups}
          total={totalOffering}
          totalLabel="수입 예산 합계"
          {...tableProps}
        />
        <BudgetTable
          kind="expense"
          title="지출 예산 (대분류 · 항목별)"
          icon={<Receipt className="w-4 h-4 text-sky-700" />}
          headClass="bg-sky-50/80"
          groups={expenseGroups}
          total={totalExpense}
          totalLabel="지출 예산 합계"
          {...tableProps}
        />
      </div>

      {dialog?.type === "unlock" && (
        <ConfirmDialog
          title={`${year}년 예산 확정 잠금 해제`}
          confirmLabel="잠금 해제"
          tone="amber"
          onCancel={closeDialog}
          onConfirm={() => {
            setDialog(null);
            if (setBudgetYearLock(year, false)) {
              onNotice(`${year}년 예산의 확정 잠금을 해제했습니다.`);
            }
          }}
        >
          {year}년 예산 확정 잠금을 해제할까요? 잠금을 풀면 예산을 수정할 수 있습니다.
        </ConfirmDialog>
      )}
      {dialog?.type === "discard" && (
        <ConfirmDialog
          title="수정 취소"
          confirmLabel="원래대로 되돌리기"
          cancelLabel="계속 수정"
          tone="amber"
          onCancel={closeDialog}
          onConfirm={() => {
            setDialog(null);
            setDraft(null);
          }}
        >
          고친 {changes.length}개 항목을 저장하지 않고 원래 금액으로 되돌립니다.
        </ConfirmDialog>
      )}
      {dialog?.type === "save" && (
        <ConfirmDialog
          title={`${year}년 예산 저장`}
          confirmLabel="저장"
          wide
          onCancel={closeDialog}
          onConfirm={handleSave}
        >
          {source === "carryover" && (
            <p className="mb-2">
              {year}년 예산으로 확정 저장합니다. {liveBudgetYear}년 예산은 그대로 보관됩니다.
            </p>
          )}
          {changes.length > 0 ? (
            <>
              <p className="mb-2">
                아래 <strong>{changes.length}개 항목</strong>을 저장하고 재정 변경 이력에 남깁니다.
              </p>
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {changes.map((c) => (
                  <li
                    key={`${c.kind}:${c.id}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2"
                  >
                    <span className="font-semibold text-slate-800">{c.label}</span>
                    <span className="ml-auto tabular-nums whitespace-nowrap">
                      <span className="text-slate-500">{formatKRW(c.before)}</span>
                      <span className="text-slate-400"> → </span>
                      <strong className="text-slate-900">{formatKRW(c.after)}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>바뀐 금액은 없습니다.</p>
          )}
          <p className="mt-3 text-xs font-semibold text-slate-600 tabular-nums">
            저장 후 합계: 수입 {formatKRW(totalOffering)} · 지출 {formatKRW(totalExpense)} · 차액{" "}
            {formatKRW(diff)}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function BudgetTable({
  kind,
  title,
  icon,
  headClass,
  groups,
  total,
  totalLabel,
  editing,
  changedIds,
  baseOf,
  valueOf,
  isShown,
  setAmount,
  revertOne,
}: {
  kind: BudgetKind;
  title: string;
  icon: React.ReactNode;
  headClass: string;
  groups: BudgetGroup[];
  total: number;
  totalLabel: string;
  editing: boolean;
  changedIds: Set<string>;
  baseOf: (kind: BudgetKind, cat: BudgetCat) => number;
  valueOf: (kind: BudgetKind, cat: BudgetCat) => number;
  isShown: (kind: BudgetKind, cat: BudgetCat) => boolean;
  setAmount: (kind: BudgetKind, id: string, amount: number) => void;
  revertOne: (kind: BudgetKind, id: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-300 overflow-hidden bg-white">
      <div className={`flex items-center gap-2 px-4 py-2.5 border-b border-slate-300 ${headClass}`}>
        {icon}
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      </div>
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr>
            <th>항목</th>
            <th>연간 예산</th>
          </tr>
        </thead>
        {groups.map((grp) => {
          const rows = grp.items.filter((c) => isShown(kind, c));
          if (rows.length === 0) return null;
          return (
            <tbody key={grp.key} className="border-b border-slate-300">
              <tr className="bg-slate-100/80">
                <th scope="rowgroup" className="py-1.5 pl-4 pr-2 text-left font-bold text-slate-800">
                  {grp.name}
                </th>
                <td className="py-1.5 pl-2 pr-4 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                  {formatKRW(grp.items.reduce((s, c) => s + valueOf(kind, c), 0))}
                </td>
              </tr>
              {rows.map((c) => {
                const value = valueOf(kind, c);
                const changed = changedIds.has(`${kind}:${c.id}`);
                return (
                  <tr
                    key={c.id}
                    data-budget-row={c.id}
                    className={`border-t border-slate-200 ${changed ? "bg-amber-100/70" : ""}`}
                  >
                    <td
                      className={`pl-6 pr-2 break-keep ${editing ? "py-1" : "py-1.5"} ${
                        c.isHidden ? "text-slate-500" : "text-slate-800"
                      }`}
                    >
                      {c.name}
                      {c.isHidden && <HiddenBadge />}
                      {c.taxType && c.taxType !== "일반" && (
                        <span
                          className={`ml-1.5 text-[11px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ${
                            c.taxType === "과세"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {c.taxType}
                        </span>
                      )}
                    </td>
                    {editing ? (
                      <td className="w-44 py-1 pl-2 pr-3">
                        <KoreanAmountInput
                          value={value}
                          onChange={(amt) => setAmount(kind, c.id, amt)}
                          ariaLabel={`${c.name} 연간 예산`}
                          placeholder="0"
                          showHint={false}
                          className={changed ? "!border-amber-400 !bg-amber-50" : ""}
                        />
                        {changed && (
                          <button
                            type="button"
                            onClick={() => revertOne(kind, c.id)}
                            title="이 항목만 이전 금액으로"
                            className="mt-0.5 ml-auto flex items-center gap-1 text-[11.5px] font-semibold text-amber-900 tabular-nums hover:underline"
                          >
                            <Undo2 className="w-3 h-3" />
                            이전 {formatKRW(baseOf(kind, c))}
                          </button>
                        )}
                      </td>
                    ) : (
                      <td
                        className={`py-1.5 pl-2 pr-4 text-right tabular-nums whitespace-nowrap ${
                          value === 0 ? "text-slate-400" : "font-semibold text-slate-900"
                        }`}
                      >
                        {formatKRW(value)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          );
        })}
        <tfoot>
          <tr className={headClass}>
            <th scope="row" className="py-2.5 pl-4 pr-2 text-left font-extrabold text-slate-900">
              {totalLabel}
            </th>
            <td className="py-2.5 pl-2 pr-4 text-right text-base font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
              {formatKRW(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
