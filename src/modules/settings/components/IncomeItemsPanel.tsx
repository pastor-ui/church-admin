"use client";

import React, { useMemo, useState } from "react";
import { Check, Landmark, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { getOfferingCategoryKind, useChurchStore } from "@/lib/mock-store";
import { HiddenSwitch, MoveButtons, moveItem } from "./FinanceItemControls";
import {
  OFFERING_INPUT_MODE_LABELS,
  type OfferingCategoryItem,
  type OfferingCategoryKind,
  type OfferingInputMode,
} from "../types";
import { inferOfferingInputMode, inferSeasonMonths } from "../account-structure";

const DONATION_MODE_ORDER: Exclude<OfferingInputMode, "non_offering">[] = [
  "lump_sum",
  "regular",
  "seasonal",
  "more",
];

const DONATION_MODE_HINTS: Record<Exclude<OfferingInputMode, "non_offering">, string> = {
  lump_sum: "이름 없이 총액만 입력 (무명·내부 헌금)",
  regular: "개인별 헌금 버튼에 항상 표시",
  seasonal: "입력 날짜의 월에 맞는 1개만 자동 표시",
  more: "`+ 특별헌금` 펼치기 안에 표시",
};

function parseMonthsText(text: string): number[] | undefined {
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

/** 재정 · 예산 설정 > 헌금 · 기타수입 항목 (4-2.42에서 소탭으로 분리 — 예산 금액은 연간 예산 편성에서만 입력) */
export function IncomeItemsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const {
    settings,
    updateSettings,
    offerings,
    deletedOfferings,
    addOfferingCategory,
    updateOfferingCategory,
    deleteOfferingCategory,
    renameOfferingCategory,
    reorderOfferingCategories,
  } = useChurchStore();

  // 수입 항목 추가 폼 (헌금 항목 vs 기타 수입 항목 분리)
  const [newDonationName, setNewDonationName] = useState("");
  const [newDonationMode, setNewDonationMode] =
    useState<Exclude<OfferingInputMode, "non_offering">>("regular");
  const [newDonationMonths, setNewDonationMonths] = useState("");
  const [newDonationAllowInKind, setNewDonationAllowInKind] = useState(false);
  const [newMiscIncomeName, setNewMiscIncomeName] = useState("");

  // 기타 수입 항목 이름 수정 (그 자리 입력)
  const [editingMiscId, setEditingMiscId] = useState<string | null>(null);
  const [editingMiscDraft, setEditingMiscDraft] = useState("");
  const [editingMiscError, setEditingMiscError] = useState<string | null>(null);

  const donationCategories = useMemo(
    () =>
      settings.offeringCategories.filter(
        (c) => getOfferingCategoryKind(c) !== "non_donation"
      ),
    [settings.offeringCategories]
  );

  const miscIncomeCategories = useMemo(
    () =>
      settings.offeringCategories.filter(
        (c) => getOfferingCategoryKind(c) === "non_donation"
      ),
    [settings.offeringCategories]
  );

  const handleAddDonationCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDonationName.trim()) return;
    const kind: OfferingCategoryKind = newDonationAllowInKind
      ? "sacred_item"
      : "general";
    addOfferingCategory({
      name: newDonationName.trim(),
      kind,
      includeInReceipt: true,
      inputMode: newDonationMode,
      ...(newDonationMode === "seasonal"
        ? {
            seasonMonths:
              parseMonthsText(newDonationMonths) ??
              inferSeasonMonths(newDonationName) ?? [
                Number(new Date().getMonth() + 1),
              ],
          }
        : {}),
    });
    setNewDonationName("");
    setNewDonationMonths("");
    setNewDonationAllowInKind(false);
    onNotice("새 헌금 항목을 추가했습니다. 예산은 '연간 예산 편성'에서 입력해 주세요.");
  };

  const handleAddMiscIncomeCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newMiscIncomeName.trim().replace(/\s+/g, " ");
    if (!name) return;
    if (
      settings.offeringCategories.some(
        (c) => c.name.trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      onNotice(`'${name}' 이름의 수입 항목이 이미 있습니다.`);
      return;
    }
    addOfferingCategory({
      name,
      kind: "non_donation",
      includeInReceipt: false,
      inputMode: "non_offering",
    });
    setNewMiscIncomeName("");
    onNotice("새 기타 수입 항목을 추가했습니다. 예산은 '연간 예산 편성'에서 입력해 주세요.");
  };

  // 항목별 기존 기록 건수 (삭제 대신 숨김 권장 안내용)
  const offeringRecordCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of offerings) map.set(o.categoryId, (map.get(o.categoryId) ?? 0) + 1);
    return map;
  }, [offerings]);
  const trashedOfferingCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of deletedOfferings) {
      map.set(d.record.categoryId, (map.get(d.record.categoryId) ?? 0) + 1);
    }
    return map;
  }, [deletedOfferings]);

  const startRenameMisc = (cat: OfferingCategoryItem) => {
    setEditingMiscId(cat.id);
    setEditingMiscDraft(cat.name);
    setEditingMiscError(null);
  };
  const cancelRenameMisc = () => {
    setEditingMiscId(null);
    setEditingMiscDraft("");
    setEditingMiscError(null);
  };
  const saveRenameMisc = (id: string) => {
    const result = renameOfferingCategory(id, editingMiscDraft);
    if (!result.ok) {
      setEditingMiscError(result.reason);
      return;
    }
    cancelRenameMisc();
    const total = result.updated + result.lockedKept;
    onNotice(
      total > 0
        ? `항목 이름을 바꿨습니다. 수입 기록 ${total}건과 모든 연도 예산에 새 이름으로 나옵니다.`
        : "항목 이름을 수정했습니다."
    );
  };
  const moveMisc = (from: number, to: number) => {
    const next = moveItem(miscIncomeCategories, from, to);
    if (next) reorderOfferingCategories(next.map((c) => c.id));
  };
  /** 모든 연도에 편성된 예산 합 (삭제하면 예산 합계가 줄어드는지 안내용) */
  const plannedBudget = (cat: OfferingCategoryItem) =>
    Object.values(settings.budgetsByYear ?? {}).reduce(
      (s, snap) => s + (snap?.offering?.[cat.id] ?? 0),
      cat.annualBudget ?? 0
    );
  const handleDeleteMiscIncome = (cat: OfferingCategoryItem) => {
    const planned = plannedBudget(cat);
    if (
      window.confirm(
        planned > 0
          ? `'${cat.name}' 항목을 삭제할까요?\n편성된 예산이 있어 삭제하면 수입 예산 합계가 줄어듭니다.`
          : `'${cat.name}' 항목을 삭제할까요?`
      )
    ) {
      deleteOfferingCategory(cat.id);
    }
  };
  const handleDeleteOfferingCategory = (cat: OfferingCategoryItem) => {
    const count = offeringRecordCount.get(cat.id) ?? 0;
    const reasons = [
      count > 0 ? `기존 기록 ${count}건` : "",
      plannedBudget(cat) > 0 ? "편성된 연간 예산" : "",
    ].filter(Boolean);
    if (
      !window.confirm(
        reasons.length > 0
          ? `'${cat.name}' 항목에 ${reasons.join("과 ")}이 있습니다.\n삭제하면 과거 결산표와 예산 합계에서 이 항목이 빠질 수 있으니, 보통은 '숨김' 스위치를 권장합니다.\n그래도 항목을 삭제할까요?`
          : `'${cat.name}' 항목을 삭제할까요?`
      )
    ) {
      return;
    }
    deleteOfferingCategory(cat.id);
  };

  const handleChangeDonationMode = (
    cat: OfferingCategoryItem,
    mode: Exclude<OfferingInputMode, "non_offering">
  ) => {
    updateOfferingCategory(cat.id, {
      inputMode: mode,
      seasonMonths:
        mode === "seasonal"
          ? cat.seasonMonths ?? inferSeasonMonths(cat.name) ?? [new Date().getMonth() + 1]
          : undefined,
    });
  };

  const donationGroups = useMemo(
    () =>
      DONATION_MODE_ORDER.map((mode) => ({
        mode,
        items: donationCategories.filter(
          (c) =>
            inferOfferingInputMode(c, getOfferingCategoryKind(c)) === mode
        ),
      })).filter((g) => g.items.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.offeringCategories]
  );

  const offeringMode = settings.defaultOfferingMode ?? "couple";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            {/* 기본 헌금 입력 방식 — 성도별 마지막 입력 방식 기억은 그대로 우선 */}
            <div className="xl:col-span-2 rounded-2xl border border-slate-300 shadow-sm p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">기본 헌금 입력 방식</h3>
                <p className="text-xs text-slate-500 mt-0.5 break-keep">
                  십일조·감사헌금에서 배우자가 연결된 성도를 고를 때 먼저 채워지는 표기입니다.
                  성도마다 마지막에 다르게 저장한 방식은 계속 기억합니다.
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="기본 헌금 입력 방식"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-300 shrink-0 sm:w-[320px]"
              >
                {(
                  [
                    ["couple", "부부 기본", "남편·아내 순"],
                    ["individual", "개인 기본", "선택한 성도만"],
                  ] as const
                ).map(([value, label, hint]) => {
                  const active = offeringMode === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        if (active) return;
                        updateSettings({ defaultOfferingMode: value });
                        onNotice(`기본 헌금 입력 방식을 '${label}'으로 바꿨습니다.`);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-center transition-colors ${
                        active
                          ? "bg-white text-teal-800 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <span className="block text-sm font-bold">{label}</span>
                      <span className="block text-[11.5px] text-slate-500">{hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 묶음 1: 헌금 항목 (기부금 영수증 자동 포함) */}
            <div className="rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-1 pb-2 border-b border-slate-300">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-teal-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    헌금 항목
                  </h3>
                </div>
                <span className="text-[12px] text-teal-700 font-semibold">
                  기부금 영수증 자동 포함 (0원 현물 제외)
                </span>
              </div>

              <div className="space-y-3">
                {donationGroups.map((grp) => (
                  <div key={grp.mode} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-1 px-0.5">
                      <span className="text-xs font-extrabold text-slate-700">
                        {OFFERING_INPUT_MODE_LABELS[grp.mode]}{" "}
                        <span className="font-semibold text-slate-400 tabular-nums">
                          ({grp.items.filter((c) => !c.isHidden).length})
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {DONATION_MODE_HINTS[grp.mode]}
                      </span>
                    </div>
                    {grp.items.map((cat) => {
                      const isInKindAllowed =
                        getOfferingCategoryKind(cat) === "sacred_item";
                      const hidden = Boolean(cat.isHidden);
                      return (
                        <div
                          key={cat.id}
                          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2 ${
                            hidden
                              ? "bg-slate-100/70 border-slate-200"
                              : "bg-white border-slate-300"
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`text-sm font-bold ${
                                hidden ? "text-slate-400 line-through decoration-slate-300" : "text-slate-900"
                              }`}
                            >
                              {cat.name}
                            </span>
                            <select
                              aria-label={`${cat.name} 노출 방식`}
                              value={grp.mode}
                              onChange={(e) =>
                                handleChangeDonationMode(
                                  cat,
                                  e.target.value as Exclude<OfferingInputMode, "non_offering">
                                )
                              }
                              className="rounded-md border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700"
                            >
                              {DONATION_MODE_ORDER.map((m) => (
                                <option key={m} value={m}>
                                  {OFFERING_INPUT_MODE_LABELS[m]}
                                </option>
                              ))}
                            </select>
                            {grp.mode === "seasonal" && (
                              <input
                                type="text"
                                aria-label={`${cat.name} 자동 노출 월`}
                                defaultValue={(cat.seasonMonths ?? []).join(",")}
                                key={`${cat.id}-${(cat.seasonMonths ?? []).join(",")}`}
                                onBlur={(e) => {
                                  const months = parseMonthsText(e.target.value);
                                  if (months) {
                                    updateOfferingCategory(cat.id, { seasonMonths: months });
                                  } else {
                                    e.target.value = (cat.seasonMonths ?? []).join(",");
                                  }
                                }}
                                title="자동 노출 월 (쉼표 구분, 예: 12,1)"
                                className="w-16 rounded-md border border-violet-200 bg-violet-50/60 px-1.5 py-0.5 text-[11px] font-bold text-violet-900 tabular-nums"
                              />
                            )}
                            {grp.mode === "seasonal" && (
                              <span className="text-[11px] text-violet-700 font-semibold">월</span>
                            )}
                            {isInKindAllowed ? (
                              <button
                                type="button"
                                onClick={() =>
                                  updateOfferingCategory(cat.id, {
                                    kind: "general",
                                    includeInReceipt: true,
                                  })
                                }
                                title="클릭 시 현물(0원) 허용 해제"
                                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                              >
                                ✓ 현물(0원) 허용
                              </button>
                            ) : (
                              cat.name.includes("성물") && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateOfferingCategory(cat.id, {
                                      kind: "sacred_item",
                                      includeInReceipt: true,
                                    })
                                  }
                                  className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-800"
                                >
                                  현물 허용 켜기
                                </button>
                              )
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                            <HiddenSwitch
                              hidden={hidden}
                              onToggle={() =>
                                updateOfferingCategory(cat.id, {
                                  isHidden: hidden ? undefined : true,
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteOfferingCategory(cat)}
                              title="항목 삭제"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddDonationCategory}
                className="flex flex-wrap items-start gap-2 pt-2 border-t border-slate-300"
              >
                <input
                  type="text"
                  value={newDonationName}
                  onChange={(e) => setNewDonationName(e.target.value)}
                  placeholder="새 헌금 항목명"
                  className="flex-1 min-w-[120px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  aria-label="새 헌금 항목 노출 방식"
                  value={newDonationMode}
                  onChange={(e) =>
                    setNewDonationMode(
                      e.target.value as Exclude<OfferingInputMode, "non_offering">
                    )
                  }
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700"
                >
                  {DONATION_MODE_ORDER.map((m) => (
                    <option key={m} value={m}>
                      {OFFERING_INPUT_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
                {newDonationMode === "seasonal" && (
                  <input
                    type="text"
                    value={newDonationMonths}
                    onChange={(e) => setNewDonationMonths(e.target.value)}
                    placeholder="노출 월 (예: 12,1)"
                    className="w-28 rounded-xl border border-violet-200 bg-violet-50/50 px-2.5 py-2 text-xs"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newDonationAllowInKind}
                    onChange={(e) =>
                      setNewDonationAllowInKind(e.target.checked)
                    }
                    className="rounded border-slate-300 text-amber-600"
                  />
                  현물(0원) 허용
                </label>
                <button
                  type="submit"
                  disabled={!newDonationName.trim()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Plus className="w-4 h-4" />
                  추가
                </button>
              </form>
            </div>

            {/* 묶음 2: 기타 수입 항목 (이자·회비 등 · 영수증 자동 제외) */}
            <div className="rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-1 pb-2 border-b border-slate-300">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-slate-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    기타 수입 항목 (헌금 외 수입)
                  </h3>
                </div>
                <span className="text-[12px] text-slate-500 font-semibold">
                  수입 입력 &gt; 기타 수입 연동 · 영수증 자동 제외
                </span>
              </div>

              <div className="space-y-2">
                {miscIncomeCategories.map((cat, idx) => {
                  const hidden = Boolean(cat.isHidden);
                  const recordCount = offeringRecordCount.get(cat.id) ?? 0;
                  if (editingMiscId === cat.id) {
                    return (
                      <div
                        key={cat.id}
                        className="rounded-xl border border-teal-300 bg-white px-3.5 py-2 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={editingMiscDraft}
                            autoFocus
                            onChange={(e) => {
                              setEditingMiscDraft(e.target.value);
                              setEditingMiscError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
                              if (e.key === "Enter") {
                                e.preventDefault();
                                saveRenameMisc(cat.id);
                              } else if (e.key === "Escape") {
                                cancelRenameMisc();
                              }
                            }}
                            aria-label={`${cat.name} 새 이름`}
                            className="w-48 max-w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => saveRenameMisc(cat.id)}
                            disabled={!editingMiscDraft.trim()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold disabled:bg-slate-200 disabled:text-slate-400"
                          >
                            <Check className="w-3.5 h-3.5" />
                            저장
                          </button>
                          <button
                            type="button"
                            onClick={cancelRenameMisc}
                            className="px-2 py-1 text-xs text-slate-500"
                          >
                            취소
                          </button>
                        </div>
                        {editingMiscError ? (
                          <p className="text-[11.5px] font-semibold text-rose-600">
                            {editingMiscError}
                          </p>
                        ) : (
                          <p className="text-[11.5px] text-slate-500">
                            지난 거래 내역과 모든 연도 예산의 항목명도 함께 바뀝니다
                          </p>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div
                      key={cat.id}
                      className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 rounded-xl border px-3 py-2 ${
                        hidden
                          ? "bg-slate-100/70 border-slate-200"
                          : "bg-white border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        <MoveButtons
                          label={cat.name}
                          index={idx}
                          count={miscIncomeCategories.length}
                          onMove={(to) => moveMisc(idx, to)}
                        />
                        <span
                          className={`text-sm font-bold break-keep ${
                            hidden ? "text-slate-400 line-through decoration-slate-300" : "text-slate-800"
                          }`}
                        >
                          {cat.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => startRenameMisc(cat)}
                          title="항목 이름 수정"
                          aria-label={`${cat.name} 이름 수정`}
                          className="p-1 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {recordCount > 0 && (
                          <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                            기록 {recordCount}건
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        <HiddenSwitch
                          hidden={hidden}
                          onToggle={() =>
                            updateOfferingCategory(cat.id, {
                              isHidden: hidden ? undefined : true,
                            })
                          }
                        />
                        {/* 기록이 한 건도 없는 항목(휴지통 포함)만 삭제 가능 — 쓰던 항목은 숨김으로 관리 */}
                        {recordCount === 0 && !trashedOfferingCount.get(cat.id) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMiscIncome(cat)}
                            title="빈 항목 삭제"
                            aria-label={`${cat.name} 삭제`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleAddMiscIncomeCategory}
                className="flex flex-wrap items-start gap-2 pt-2 border-t border-slate-300"
              >
                <input
                  type="text"
                  value={newMiscIncomeName}
                  onChange={(e) => setNewMiscIncomeName(e.target.value)}
                  placeholder="새 기타 수입명 (예: 바자회 수익)"
                  className="flex-1 min-w-[140px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={!newMiscIncomeName.trim()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Plus className="w-4 h-4" />
                  추가
                </button>
              </form>
            </div>
    </div>
  );
}
