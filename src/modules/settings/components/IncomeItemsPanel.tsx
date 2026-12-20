"use client";

import React, { useMemo, useState } from "react";
import { Landmark, Plus, Wallet } from "lucide-react";
import { getOfferingCategoryKind, useChurchStore } from "@/lib/mock-store";
import { inferSeasonMonths } from "../account-structure";
import { OFFERING_INPUT_MODE_LABELS, type OfferingCategoryKind } from "../types";
import {
  DONATION_MODE_ORDER,
  getDonationMode,
  parseMonthsText,
  type DonationMode,
} from "./finance/IncomeItemRow";
import { IncomeItemsCard } from "./finance/IncomeItemsCard";

const DONATION_MODE_HINTS: Record<DonationMode, string> = {
  lump_sum: "이름 없이 총액만 입력 (무명·내부 헌금)",
  regular: "개인별 헌금 버튼에 항상 표시",
  seasonal: "입력 날짜의 월에 맞는 1개만 자동 표시",
  more: "`+ 특별헌금` 펼치기 안에 표시",
};

/** 재정 · 예산 설정 > 헌금 · 기타수입 항목 (예산 금액은 연간 예산 편성에서만 입력)
 *  - 한 줄 요약과 수정 패널은 finance/IncomeItemRow, 카드 틀은 finance/IncomeItemsCard */
export function IncomeItemsPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const {
    settings,
    updateSettings,
    addOfferingCategory,
  } = useChurchStore();

  // 수입 항목 추가 폼 (헌금 항목 vs 기타 수입 항목 분리)
  const [newDonationName, setNewDonationName] = useState("");
  const [newDonationMode, setNewDonationMode] = useState<DonationMode>("regular");
  const [newDonationMonths, setNewDonationMonths] = useState("");
  const [newDonationAllowInKind, setNewDonationAllowInKind] = useState(false);
  const [newMiscIncomeName, setNewMiscIncomeName] = useState("");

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

  const isNameTaken = (name: string) =>
    settings.offeringCategories.some((c) => c.name.trim().toLowerCase() === name.toLowerCase());

  const handleAddDonationCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newDonationName.trim().replace(/\s+/g, " ");
    if (!name) return;
    if (isNameTaken(name)) {
      onNotice(`'${name}' 이름의 수입 항목이 이미 있습니다.`);
      return;
    }
    const kind: OfferingCategoryKind = newDonationAllowInKind
      ? "sacred_item"
      : "general";
    addOfferingCategory({
      name,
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
    if (isNameTaken(name)) {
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

  const donationGroups = useMemo(
    () =>
      DONATION_MODE_ORDER.map((mode) => ({
        key: mode,
        label: OFFERING_INPUT_MODE_LABELS[mode],
        hint: DONATION_MODE_HINTS[mode],
        items: donationCategories.filter((c) => getDonationMode(c) === mode),
      })).filter((g) => g.items.length > 0),
    [donationCategories]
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
            <IncomeItemsCard
              icon={<Wallet className="w-4 h-4" />}
              iconClassName="bg-teal-50 text-teal-700"
              title="헌금 항목"
              description="기부금 영수증 자동 포함 (0원 현물 제외)"
              isDonation
              groups={donationGroups}
              onNotice={onNotice}
            >
              <form
                onSubmit={handleAddDonationCategory}
                className="flex flex-wrap items-start gap-2 pt-4 border-t border-slate-200"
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
                    setNewDonationMode(e.target.value as DonationMode)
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
            </IncomeItemsCard>

            {/* 묶음 2: 기타 수입 항목 (이자·회비 등 · 영수증 자동 제외) */}
            <IncomeItemsCard
              icon={<Landmark className="w-4 h-4" />}
              iconClassName="bg-slate-100 text-slate-600"
              title="기타 수입 항목 (헌금 외 수입)"
              description="수입 입력의 '기타 수입'에 연동 · 영수증 자동 제외"
              isDonation={false}
              groups={[{ key: "misc", items: miscIncomeCategories }]}
              onNotice={onNotice}
            >
              <form
                onSubmit={handleAddMiscIncomeCategory}
                className="flex flex-wrap items-start gap-2 pt-4 border-t border-slate-200"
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
            </IncomeItemsCard>
    </div>
  );
}
