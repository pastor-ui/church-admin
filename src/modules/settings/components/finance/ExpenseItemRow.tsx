"use client";

import React, { useState } from "react";
import { useChurchStore } from "@/lib/mock-store";
import { fixJosa } from "../../church-labels";
import type { ExpenseCategoryItem, ExpenseTaxType } from "../../types";
import { getBudgetYear } from "../../year-budgets";
import { ConfirmDialog } from "../ConfirmDialog";
import { parseKeywords } from "../FinanceItemControls";
import {
  Field,
  FIELD_CLASS,
  OrgEditPanel,
  OrgRow,
  RowHiddenBadge,
  UsageSwitch,
} from "../org/OrgListControls";
import { getKeepReason, renamedNote, type ItemUsage } from "./use-item-usage";

const compact = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 키워드 1줄 요약: 앞의 3개 + `외 N개` */
function summarizeKeywords(keywords: string[]): string {
  const head = keywords.slice(0, 3).join(", ");
  return keywords.length > 3 ? `${head} 외 ${keywords.length - 3}개` : head;
}

/** 세무 배지 — 연간 예산 편성 표와 같은 색 (`일반`은 표시하지 않음) */
function TaxBadge({ taxType }: { taxType: ExpenseTaxType }) {
  if (taxType === "일반") return null;
  return (
    <span
      className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ${
        taxType === "과세" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
      }`}
    >
      {taxType}
    </span>
  );
}

/** 중분류 수정 패널 — 이름 · 세무 구분 · 키워드 · 소속 대분류 · 사용 여부 · 삭제 */
function ExpenseItemEditor({
  item,
  groupNames,
  usage,
  onClose,
  onMoved,
  onNotice,
}: {
  item: ExpenseCategoryItem;
  groupNames: string[];
  usage: ItemUsage;
  onClose: () => void;
  onMoved: (groupName: string) => void;
  onNotice: (msg: string) => void;
}) {
  const {
    settings,
    updateExpenseCategory,
    renameExpenseCategory,
    moveExpenseCategory,
    deleteExpenseCategory,
  } = useChurchStore();
  const [name, setName] = useState(item.name);
  const [taxType, setTaxType] = useState<ExpenseTaxType>(item.taxType);
  const [keywords, setKeywords] = useState((item.autoKeywords ?? []).join(", "));
  const [groupName, setGroupName] = useState(item.groupName);
  const [hidden, setHidden] = useState(Boolean(item.isHidden));
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const nextName = name.trim().replace(/\s+/g, " ");
  const moving = groupName !== item.groupName;
  const keepReason = getKeepReason(usage);

  const apply = () => {
    setConfirming(false);
    let total = 0;
    if (nextName !== item.name) {
      const result = renameExpenseCategory(item.id, nextName, groupName);
      if (!result.ok) return setError(result.reason);
      total = result.updated + result.lockedKept;
    }
    if (moving) {
      const result = moveExpenseCategory(item.id, groupName, nextName);
      if (!result.ok) return setError(result.reason);
      total = result.updated + result.lockedKept;
    }
    const nextKeywords = parseKeywords(keywords);
    updateExpenseCategory(item.id, {
      taxType,
      autoKeywords: nextKeywords,
      isHidden: hidden ? true : undefined,
    });
    onClose();
    if (moving) onMoved(groupName);
    onNotice(
      moving
        ? `'${nextName}' 항목을 '${groupName}' 대분류 맨 아래로 옮겼습니다. 지출 기록 ${total.toLocaleString(
            "ko-KR"
          )}건과 모든 연도 예산이 함께 옮겨졌습니다.`
        : nextName !== item.name
        ? `항목 이름을 '${nextName}'${fixJosa(nextName, "으로")} 바꿨습니다.${renamedNote("지출", total)}`
        : hidden && !item.isHidden
        ? `'${nextName}' 항목을 숨겼습니다. '숨김 항목 표시'를 켜면 다시 볼 수 있습니다.`
        : `'${nextName}' 항목을 저장했습니다.`
    );
  };

  const save = () => {
    if (!nextName) return;
    if (!moving) return apply();
    const dup = settings.expenseCategories.find(
      (c) => c.id !== item.id && c.groupName === groupName && compact(c.name) === compact(nextName)
    );
    if (dup) {
      setError(
        `'${groupName}' 대분류에 '${dup.name}' 항목이 이미 있어${
          dup.isHidden ? "(숨김)" : ""
        } 옮길 수 없습니다. 둘 중 하나의 이름을 먼저 바꿔 주세요.`
      );
      return;
    }
    setConfirming(true);
  };

  const remove = () => {
    if (!window.confirm(`'${item.name}' 항목을 삭제할까요?`)) return;
    deleteExpenseCategory(item.id);
    onClose();
    onNotice(`'${item.name}' 항목을 삭제했습니다.`);
  };

  // 확인 문구의 예산 연도 범위: 보관된 연도 ~ 다음 편성 연도
  const years = [
    ...Object.keys(settings.budgetsByYear ?? {}).map(Number),
    getBudgetYear(settings),
    new Date().getFullYear() + 1,
  ].filter(Number.isFinite);
  const isLastInGroup =
    settings.expenseCategories.filter((c) => c.groupName === item.groupName).length === 1;

  return (
    <>
      <OrgEditPanel
        label={item.name}
        onSave={save}
        onCancel={onClose}
        onDelete={keepReason ? undefined : remove}
        note={keepReason}
        saveDisabled={!nextName}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          <Field
            label="중분류 항목명"
            hint="기존 지출 기록·예산·고정 지출의 항목명도 함께 바뀝니다. 성격이 다른 항목은 새로 추가해 주세요."
          >
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              aria-label="중분류 항목명"
              className={`${FIELD_CLASS} w-full font-semibold`}
            />
          </Field>
          <Field label="소속 대분류">
            <select
              value={groupName}
              onChange={(e) => {
                setGroupName(e.target.value);
                setError(null);
              }}
              disabled={groupNames.length < 2}
              aria-label="소속 대분류"
              className={`${FIELD_CLASS} w-full`}
            >
              {groupNames.map((g) => (
                <option key={g} value={g}>
                  {g === item.groupName ? `${g} (현재)` : g}
                </option>
              ))}
            </select>
          </Field>
          <Field label="세무 구분">
            <select
              value={taxType}
              onChange={(e) => setTaxType(e.target.value as ExpenseTaxType)}
              aria-label="세무 구분"
              className={`${FIELD_CLASS} w-full`}
            >
              <option value="일반">일반</option>
              <option value="과세">목회자 사례비(과세)</option>
              <option value="비과세">목회활동비(비과세)</option>
            </select>
          </Field>
        </div>
        <Field
          label="자동분류 키워드 (쉼표로 구분)"
          hint={hidden ? "숨김 항목은 자동분류 추천에서 제외됩니다." : undefined}
        >
          <input
            type="text"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            aria-label="자동분류 키워드"
            placeholder="예: 전기세, 가스비, 수도요금, 월세"
            className={`${FIELD_CLASS} w-full`}
          />
        </Field>
        <Field
          label="사용 여부"
          hint={
            hidden
              ? "지출 입력·자동분류·차기 예산에서 빠지고, 예산이나 금액이 있는 해의 보고서에는 그대로 나옵니다."
              : undefined
          }
        >
          <UsageSwitch hidden={hidden} onChange={setHidden} />
        </Field>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600 break-keep">
            {error}
          </p>
        )}
      </OrgEditPanel>

      {confirming && (
        <ConfirmDialog
          title="소속 대분류 변경"
          confirmLabel="이동"
          onConfirm={apply}
          onCancel={() => setConfirming(false)}
        >
          <p>
            &apos;[{item.groupName}] {item.name}&apos;을(를) &apos;[{groupName}]&apos; 대분류로
            이동합니다. 기존 지출 기록{" "}
            <strong className="tabular-nums">{usage.records.toLocaleString("ko-KR")}건</strong>과
            연도별 예산({Math.min(...years)}~{Math.max(...years)})도 함께 &apos;[{groupName}]&apos;로
            이동되며 총 지출·총 잔액은 변하지 않습니다. 계속할까요?
          </p>
          {isLastInGroup && (
            <p className="mt-2 font-semibold text-amber-800">
              &apos;{item.groupName}&apos;의 마지막 항목이라, 옮기면 이 대분류는 목록에서 사라집니다.
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

/** 지출 중분류 한 줄 — 평소 요약 + [수정] */
export function ExpenseItemRow({
  item,
  index,
  count,
  ordering,
  editing,
  groupNames,
  usage,
  onMove,
  onEdit,
  onClose,
  onMoved,
  onNotice,
}: {
  item: ExpenseCategoryItem;
  index: number;
  count: number;
  ordering: boolean;
  editing: boolean;
  groupNames: string[];
  usage: ItemUsage;
  onMove: (toIndex: number) => void;
  onEdit: () => void;
  onClose: () => void;
  onMoved: (groupName: string) => void;
  onNotice: (msg: string) => void;
}) {
  const keywords = item.autoKeywords ?? [];
  return (
    <OrgRow
      id={`item:${item.id}`}
      label={item.name}
      index={index}
      count={count}
      ordering={ordering}
      onMove={onMove}
      onEdit={onEdit}
      faded={item.isHidden}
      editor={
        editing && (
          <ExpenseItemEditor
            item={item}
            groupNames={groupNames}
            usage={usage}
            onClose={onClose}
            onMoved={onMoved}
            onNotice={onNotice}
          />
        )
      }
    >
      <span className="text-sm font-bold text-slate-900 break-keep">{item.name}</span>
      {usage.records > 0 && (
        <span className="text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
          기록 {usage.records.toLocaleString("ko-KR")}건
        </span>
      )}
      <TaxBadge taxType={item.taxType} />
      {item.isHidden && <RowHiddenBadge />}
      {keywords.length > 0 && (
        <span
          title={keywords.join(", ")}
          className="basis-full sm:basis-40 sm:grow min-w-0 truncate text-xs text-slate-500"
        >
          {summarizeKeywords(keywords)}
        </span>
      )}
    </OrgRow>
  );
}
