"use client";

import React, { useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  formatKRW,
  getDefaultBankAccountId,
  useChurchStore,
} from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import type { RecurringExpenseCycle, RecurringExpenseTemplate } from "../types";
import { sanitizeExpenseMemo } from "../memo";
import {
  QUARTER_MONTHS,
  RECURRING_CYCLE_LABELS,
  WEEK_OF_MONTH_OPTIONS,
  describeRecurringCycle,
  getTemplateLabel,
} from "../recurring";

interface DraftState {
  categoryId: string;
  memo: string;
  amount: number;
  cycle: RecurringExpenseCycle;
  weekOfMonth: number;
  months: number[];
  isActive: boolean;
}

const CYCLE_ORDER: RecurringExpenseCycle[] = ["weekly", "monthly", "months"];

function cycleSortKey(t: RecurringExpenseTemplate): string {
  const c = t.cycle ?? "monthly";
  const ci = CYCLE_ORDER.indexOf(c);
  const months = c === "months" ? (t.months ?? []).join(".") : "";
  return `${t.isActive === false ? 1 : 0}-${ci}-${String(t.weekOfMonth ?? 1)}-${months}`;
}

/**
 * 고정 지출 템플릿 추가·수정·삭제
 * 지출 입력 [고정 지출 불러오기] 모달의 `템플릿 관리` 탭과 교회 설정 > 재정 · 예산 설정에서 같은 컴포넌트 사용
 * 저장: 기존 recurring_expense_templates 컬렉션(클라우드 JSON 행·백업 JSON 포함)
 */
export function RecurringTemplateManager({
  compact = false,
  readOnly = false,
}: {
  compact?: boolean;
  readOnly?: boolean;
}) {
  const {
    recurringExpenseTemplates,
    settings,
    addRecurringTemplate,
    updateRecurringTemplate,
    deleteRecurringTemplate,
  } = useChurchStore();

  const activeCategories = useMemo(
    () => settings.expenseCategories.filter((c) => !c.isHidden),
    [settings.expenseCategories]
  );
  const groups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, typeof activeCategories>();
    for (const c of activeCategories) {
      if (!map.has(c.groupName)) {
        order.push(c.groupName);
        map.set(c.groupName, []);
      }
      map.get(c.groupName)!.push(c);
    }
    return order.map((g) => ({ groupName: g, items: map.get(g)! }));
  }, [activeCategories]);

  const catById = useMemo(
    () => new Map(settings.expenseCategories.map((c) => [c.id, c] as const)),
    [settings.expenseCategories]
  );

  const emptyDraft = (): DraftState => ({
    categoryId: activeCategories[0]?.id ?? "",
    memo: "",
    amount: 0,
    cycle: "monthly",
    weekOfMonth: 1,
    months: [...QUARTER_MONTHS],
    isActive: true,
  });

  // editingId: null = 닫힘, "new" = 새 템플릿, 그 외 = 수정 중 템플릿 ID
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...recurringExpenseTemplates].sort((a, b) => {
        const k = cycleSortKey(a).localeCompare(cycleSortKey(b));
        if (k !== 0) return k;
        const ca = catById.get(a.categoryId)?.name ?? a.title;
        const cb = catById.get(b.categoryId)?.name ?? b.title;
        return ca.localeCompare(cb, "ko");
      }),
    [recurringExpenseTemplates, catById]
  );

  const startNew = () => {
    setDraft(emptyDraft());
    setEditingId("new");
    setConfirmDeleteId(null);
  };

  const startEdit = (t: RecurringExpenseTemplate) => {
    setDraft({
      categoryId: t.categoryId,
      memo: t.memo ?? "",
      amount: t.amount,
      cycle: t.cycle ?? "monthly",
      weekOfMonth: t.weekOfMonth ?? 1,
      months: t.months?.length ? [...t.months] : [...QUARTER_MONTHS],
      isActive: t.isActive !== false,
    });
    setEditingId(t.id);
    setConfirmDeleteId(null);
  };

  const cat = catById.get(draft.categoryId);
  const canSave =
    !!cat &&
    draft.amount > 0 &&
    (draft.cycle !== "months" || draft.months.length > 0);

  const save = () => {
    if (!cat || !canSave || !editingId) return;
    const memo = sanitizeExpenseMemo(draft.memo, cat.name);
    const payload = {
      title: memo ? `${cat.name} · ${memo}` : cat.name,
      categoryId: cat.id,
      memo,
      amount: draft.amount,
      cycle: draft.cycle,
      weekOfMonth: draft.weekOfMonth,
      months: draft.cycle === "months" ? [...draft.months].sort((a, b) => a - b) : undefined,
      isActive: draft.isActive,
    };
    if (editingId === "new") {
      addRecurringTemplate({
        ...payload,
        dayOfMonth: Math.min(28, (draft.weekOfMonth > 4 ? 4 : draft.weekOfMonth) * 7 - 6),
        accountId: getDefaultBankAccountId(settings.bankAccounts),
      });
    } else {
      updateRecurringTemplate(editingId, payload);
    }
    setEditingId(null);
  };

  const toggleMonth = (m: number) =>
    setDraft((d) => ({
      ...d,
      months: d.months.includes(m) ? d.months.filter((x) => x !== m) : [...d.months, m],
    }));

  const pill = (on: boolean) =>
    `px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
      on
        ? "bg-rose-600 text-white border-rose-600"
        : "bg-white text-slate-700 border-slate-300 hover:border-rose-300 hover:bg-rose-50/50"
    }`;

  const form = (
    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 sm:p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="text-[12px] font-bold text-slate-600">대분류 &gt; 중분류</span>
          <select
            value={draft.categoryId}
            onChange={(e) => setDraft((d) => ({ ...d, categoryId: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
          >
            {cat?.isHidden && (
              <option value={cat.id}>
                {cat.groupName} &gt; {cat.name} (숨김 항목)
              </option>
            )}
            {!cat && <option value={draft.categoryId}>분류를 선택하세요</option>}
            {groups.map((g) => (
              <optgroup key={g.groupName} label={g.groupName}>
                {g.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {g.groupName} &gt; {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[12px] font-bold text-slate-600">
            소항목 / 표시 메모 <span className="font-normal text-slate-400">(선택 — 비우면 중분류 단독)</span>
          </span>
          <input
            type="text"
            value={draft.memo}
            onChange={(e) => setDraft((d) => ({ ...d, memo: e.target.value }))}
            placeholder={cat ? `비워 두면 '${cat.name}'만 저장` : "예: 보너스"}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[12px] font-bold text-slate-600">기본 금액</span>
          <KoreanAmountInput
            value={draft.amount}
            onChange={(v) => setDraft((d) => ({ ...d, amount: v }))}
            onEnter={() => save()}
            placeholder="예: 250만"
            compactHint
            className="border border-slate-300 focus:border-rose-500 py-2 text-sm font-extrabold"
          />
        </label>
        <div className="space-y-1">
          <span className="text-[12px] font-bold text-slate-600">사용 여부</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, isActive: true }))}
              className={pill(draft.isActive)}
            >
              활성
            </button>
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, isActive: false }))}
              className={pill(!draft.isActive)}
            >
              비활성
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12px] font-bold text-slate-600 mr-1">주기</span>
          {CYCLE_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setDraft((d) => ({ ...d, cycle: c }))}
              className={pill(draft.cycle === c)}
            >
              {RECURRING_CYCLE_LABELS[c]}
            </button>
          ))}
        </div>
        {draft.cycle === "months" && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, months: [...QUARTER_MONTHS] }))}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                draft.months.slice().sort((a, b) => a - b).join(",") === QUARTER_MONTHS.join(",")
                  ? "bg-amber-500 text-white border-amber-500"
                  : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
              }`}
            >
              분기별(3·6·9·12월)
            </button>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => toggleMonth(m)}
                className={`w-9 py-1 rounded-lg text-xs font-bold border tabular-nums ${
                  draft.months.includes(m)
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-white text-slate-600 border-slate-300 hover:bg-rose-50/50"
                }`}
              >
                {m}월
              </button>
            ))}
          </div>
        )}
        {draft.cycle !== "weekly" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-bold text-slate-600 mr-1">주차</span>
            {WEEK_OF_MONTH_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, weekOfMonth: o.value }))}
                className={pill(draft.weekOfMonth === o.value)}
              >
                {o.label}
              </button>
            ))}
            <span className="text-[11px] text-slate-400">그 달 N번째 주일이 있는 주</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-xs text-slate-500">
          {cat ? (
            <>
              미리 보기: <strong className="text-slate-800">{getTemplateLabel({ memo: draft.memo } as RecurringExpenseTemplate, cat.name)}</strong>{" "}
              ({describeRecurringCycle({ cycle: draft.cycle, weekOfMonth: draft.weekOfMonth, months: draft.months } as RecurringExpenseTemplate)})
            </>
          ) : (
            "분류를 선택하세요"
          )}
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setEditingId(null)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <X className="w-3.5 h-3.5" />
            취소
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Check className="w-3.5 h-3.5" />
            {editingId === "new" ? "템플릿 추가" : "저장"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {sorted.length === 0 && editingId !== "new" && (
        <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400">
          등록된 고정 지출 템플릿이 없습니다.
        </p>
      )}
      {sorted.length > 0 && (
        <ul className="divide-y divide-slate-200 border border-slate-300 rounded-xl overflow-hidden bg-white">
          {sorted.map((t) => {
            const c = catById.get(t.categoryId);
            const inactive = t.isActive === false;
            if (editingId === t.id) {
              return (
                <li key={t.id} className="p-2">
                  {form}
                </li>
              );
            }
            return (
              <li
                key={t.id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 ${compact ? "py-2" : "py-2.5"} ${
                  inactive ? "bg-slate-50 text-slate-400" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-sm font-bold ${inactive ? "text-slate-400" : "text-slate-900"}`}>
                      {getTemplateLabel(t, c?.name)}
                    </span>
                    <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                      {describeRecurringCycle(t)}
                    </span>
                    {inactive && (
                      <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                        비활성
                      </span>
                    )}
                    {!c && (
                      <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        분류 없음
                      </span>
                    )}
                    {c?.isHidden && (
                      <span className="text-[12px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        숨김 항목
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-slate-500">
                    {c ? `${c.groupName} > ${c.name}` : t.title}
                  </p>
                </div>
                <span className="text-sm tabular-nums font-extrabold text-slate-900">
                  {formatKRW(t.amount)}
                </span>
                {!readOnly && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateRecurringTemplate(t.id, { isActive: inactive })}
                      title={inactive ? "다시 사용 (활성)" : "잠시 끄기 (비활성)"}
                      className={`px-2 py-1 rounded-lg text-[12px] font-bold border ${
                        inactive
                          ? "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                          : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      {inactive ? "비활성" : "활성"}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(t)}
                      title="수정"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === t.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteRecurringTemplate(t.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[12px] font-bold"
                        >
                          삭제
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg border border-slate-300 text-[12px] font-bold text-slate-600"
                        >
                          취소
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(t.id)}
                        title="템플릿 삭제 (이미 등록된 지출은 그대로)"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!readOnly &&
        (editingId === "new" ? (
          form
        ) : (
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-dashed border-rose-300 bg-white text-xs font-bold text-rose-700 hover:bg-rose-50"
          >
            <Plus className="w-4 h-4" />
            고정 지출 템플릿 추가
          </button>
        ))}
    </div>
  );
}
