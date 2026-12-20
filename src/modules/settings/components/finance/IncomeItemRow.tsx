"use client";

import React, { useState } from "react";
import { getOfferingCategoryKind, useChurchStore } from "@/lib/mock-store";
import {
  CONFIRMED_OFFERING_CATEGORIES,
  inferOfferingInputMode,
  inferSeasonMonths,
} from "../../account-structure";
import { fixJosa } from "../../church-labels";
import {
  OFFERING_INPUT_MODE_LABELS,
  type OfferingCategoryItem,
  type OfferingInputMode,
} from "../../types";
import {
  Field,
  FIELD_CLASS,
  OrgEditPanel,
  OrgRow,
  RowHiddenBadge,
  UsageSwitch,
} from "../org/OrgListControls";
import { getKeepReason, renamedNote, type ItemUsage } from "./use-item-usage";

export type DonationMode = Exclude<OfferingInputMode, "non_offering">;

export const DONATION_MODE_ORDER: DonationMode[] = ["lump_sum", "regular", "seasonal", "more"];

const DEFAULT_ITEM_IDS = new Set(CONFIRMED_OFFERING_CATEGORIES.map((c) => c.id));

/** "12, 1월" 같은 입력 → [12, 1] (맞는 월이 없으면 undefined) */
export function parseMonthsText(text: string): number[] | undefined {
  const months = Array.from(
    new Set(
      text
        .split(/[,·\s/]+/)
        .map((t) => Number(t.replace(/월/g, "")))
        .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
    )
  );
  return months.length > 0 ? months : undefined;
}

export function getDonationMode(cat: OfferingCategoryItem): DonationMode {
  const mode = inferOfferingInputMode(cat, getOfferingCategoryKind(cat));
  return mode === "non_offering" ? "regular" : mode;
}

/** 수입 항목 수정 패널 — 이름 · 사용 여부 · 삭제 (헌금은 노출 위치 · 절기 월 · 현물 허용 추가) */
function IncomeItemEditor({
  cat,
  isDonation,
  usage,
  onClose,
  onNotice,
}: {
  cat: OfferingCategoryItem;
  isDonation: boolean;
  usage: ItemUsage;
  onClose: () => void;
  onNotice: (msg: string) => void;
}) {
  const { updateOfferingCategory, renameOfferingCategory, deleteOfferingCategory } =
    useChurchStore();
  const [name, setName] = useState(cat.name);
  const [mode, setMode] = useState<DonationMode>(() => getDonationMode(cat));
  const [months, setMonths] = useState(
    (cat.seasonMonths ?? inferSeasonMonths(cat.name) ?? []).join(", ")
  );
  const wasInKind = getOfferingCategoryKind(cat) === "sacred_item";
  const [inKind, setInKind] = useState(wasInKind);
  const [hidden, setHidden] = useState(Boolean(cat.isHidden));
  const [error, setError] = useState<string | null>(null);

  const nextName = name.trim().replace(/\s+/g, " ");
  const keepReason =
    getKeepReason(usage) ??
    (isDonation && DEFAULT_ITEM_IDS.has(cat.id) ? "기본 헌금 항목은 숨김으로 관리됩니다" : null);

  const save = () => {
    if (!nextName) return;
    const seasonMonths = parseMonthsText(months);
    if (isDonation && mode === "seasonal" && !seasonMonths) {
      setError("표시할 월을 1~12 사이 숫자로 입력해 주세요. (예: 12, 1)");
      return;
    }
    let total = 0;
    if (nextName !== cat.name) {
      const result = renameOfferingCategory(cat.id, nextName);
      if (!result.ok) {
        setError(result.reason);
        return;
      }
      total = result.updated + result.lockedKept;
    }
    updateOfferingCategory(cat.id, {
      isHidden: hidden ? true : undefined,
      ...(isDonation
        ? {
            inputMode: mode,
            seasonMonths: mode === "seasonal" ? seasonMonths : undefined,
            // 성격(kind)을 항목에 저장해 두므로 이름을 바꿔도 0원 현물 허용이 유지됨
            kind: inKind ? ("sacred_item" as const) : ("general" as const),
            includeInReceipt: true,
          }
        : {}),
    });
    onClose();
    onNotice(
      nextName !== cat.name
        ? `항목 이름을 '${nextName}'${fixJosa(nextName, "으로")} 바꿨습니다.${renamedNote("수입", total)}`
        : hidden && !cat.isHidden
        ? `'${nextName}' 항목을 숨겼습니다. '숨김 항목 표시'를 켜면 다시 볼 수 있습니다.`
        : `'${nextName}' 항목을 저장했습니다.`
    );
  };

  const remove = () => {
    if (!window.confirm(`'${cat.name}' 항목을 삭제할까요?`)) return;
    deleteOfferingCategory(cat.id);
    onClose();
    onNotice(`'${cat.name}' 항목을 삭제했습니다.`);
  };

  return (
    <OrgEditPanel
      label={cat.name}
      onSave={save}
      onCancel={onClose}
      onDelete={keepReason ? undefined : remove}
      note={keepReason}
      saveDisabled={!nextName}
    >
      <div className={isDonation ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : ""}>
        <Field
          label={isDonation ? "헌금 항목명" : "항목명"}
          hint="지난 수입 기록과 모든 연도 예산의 항목명도 함께 바뀝니다."
        >
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            aria-label={isDonation ? "헌금 항목명" : "항목명"}
            className={`${FIELD_CLASS} w-full font-semibold`}
          />
        </Field>
        {isDonation && (
          <Field label="노출 위치">
            <div className="flex gap-2">
              <select
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as DonationMode);
                  setError(null);
                }}
                aria-label="노출 위치"
                className={`${FIELD_CLASS} flex-1 min-w-0`}
              >
                {DONATION_MODE_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {OFFERING_INPUT_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
              {mode === "seasonal" && (
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                  <input
                    type="text"
                    value={months}
                    onChange={(e) => {
                      setMonths(e.target.value);
                      setError(null);
                    }}
                    placeholder="12, 1"
                    aria-label="표시 월 (쉼표로 구분)"
                    className={`${FIELD_CLASS} w-20 tabular-nums`}
                  />
                  월
                </span>
              )}
            </div>
          </Field>
        )}
      </div>
      {isDonation && (
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={inKind}
            onChange={(e) => setInKind(e.target.checked)}
            className="rounded border-slate-300 accent-teal-700"
          />
          0원 현물 입력 허용 (성물 등 · 0원 기록은 영수증에서 제외)
        </label>
      )}
      <Field
        label="사용 여부"
        hint={
          hidden
            ? "입력 화면과 차기 예산에서 빠지고, 예산이나 금액이 있는 해의 보고서에는 그대로 나옵니다."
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
  );
}

/** 헌금 · 기타수입 항목 한 줄 — 평소 요약 + [수정] */
export function IncomeItemRow({
  cat,
  isDonation,
  index,
  count,
  ordering,
  editing,
  usage,
  onMove,
  onEdit,
  onClose,
  onNotice,
}: {
  cat: OfferingCategoryItem;
  isDonation: boolean;
  index: number;
  count: number;
  ordering: boolean;
  editing: boolean;
  usage: ItemUsage;
  onMove: (toIndex: number) => void;
  onEdit: () => void;
  onClose: () => void;
  onNotice: (msg: string) => void;
}) {
  const months =
    isDonation && getDonationMode(cat) === "seasonal" ? cat.seasonMonths ?? [] : [];
  return (
    <OrgRow
      id={cat.id}
      label={cat.name}
      index={index}
      count={count}
      ordering={ordering}
      onMove={onMove}
      onEdit={onEdit}
      faded={cat.isHidden}
      editor={
        editing && (
          <IncomeItemEditor
            cat={cat}
            isDonation={isDonation}
            usage={usage}
            onClose={onClose}
            onNotice={onNotice}
          />
        )
      }
    >
      <span className="text-sm font-bold text-slate-900 break-keep">{cat.name}</span>
      {months.length > 0 && (
        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 tabular-nums whitespace-nowrap">
          {months.join(", ")}월
        </span>
      )}
      {isDonation && getOfferingCategoryKind(cat) === "sacred_item" && (
        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap">
          0원 현물 가능
        </span>
      )}
      {usage.records > 0 && (
        <span className="text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
          기록 {usage.records.toLocaleString("ko-KR")}건
        </span>
      )}
      {cat.isHidden && <RowHiddenBadge />}
    </OrgRow>
  );
}
