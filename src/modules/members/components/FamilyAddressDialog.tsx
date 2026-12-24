"use client";

import React, { useEffect, useState } from "react";
import { Home, X } from "lucide-react";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import type { FamilyLink, Member } from "../types";

/** 주소를 함께 바꿀지 물어볼 가족 1명 */
export interface FamilyAddressChoice {
  id: string;
  name: string;
  relation: string;
  /** 지금 저장된 주소 (없으면 빈 글자) */
  address: string;
  /** 처음에 체크해 둘지 — 지금까지 주소가 같았던 가족만 */
  checked: boolean;
}

const cleanAddress = (value: string | undefined) =>
  (value ?? "").trim().replace(/\s+/g, " ");

/**
 * 저장하기 전에 주소를 함께 바꿀지 물어볼 가족 (빈 목록이면 묻지 않고 본인만 저장)
 *  - 집주소를 실제로 바꿨을 때만 묻습니다. 주소를 지운 경우에는 가족 주소를 건드리지 않습니다.
 *  - 주소를 안 바꿨어도 이번에 새로 연동한 가족의 주소가 비어 있으면 채울지 묻습니다.
 *  - 소천한 가족과 이미 새 주소와 같은 가족은 뺍니다.
 */
export function getFamilyAddressChoices(
  editingMember: Member | null,
  nextAddress: string,
  familyLinks: FamilyLink[],
  allMembers: Member[]
): FamilyAddressChoice[] {
  const before = cleanAddress(editingMember?.address);
  const after = cleanAddress(nextAddress);
  if (!after) return [];
  const linkedBefore = new Set(
    (editingMember?.familyLinks ?? []).map((fl) => fl.memberId)
  );
  return familyLinks.flatMap((fl) => {
    const target = allMembers.find((m) => m.id === fl.memberId);
    if (!target || target.status === "소천") return [];
    const address = cleanAddress(target.address);
    if (address === after) return [];
    if (before === after && (address || linkedBefore.has(target.id))) return [];
    return [
      {
        id: target.id,
        name: target.name,
        relation: fl.relation,
        address,
        checked: address !== "" && address === before,
      },
    ];
  });
}

interface FamilyAddressDialogProps {
  /** null 이면 닫힘 */
  choices: FamilyAddressChoice[] | null;
  memberName: string;
  nextAddress: string;
  /** 저장하지 않고 수정 화면으로 돌아가기 */
  onClose: () => void;
  /** 고른 가족의 id (본인만 변경이면 빈 목록) */
  onConfirm: (familyMemberIds: string[]) => void;
}

/** 집주소를 바꿔 저장할 때, 연동된 가족 중 누구의 주소를 함께 바꿀지 고르는 창 */
export function FamilyAddressDialog({
  choices,
  memberName,
  nextAddress,
  onClose,
  onConfirm,
}: FamilyAddressDialogProps) {
  useCloseOnBack(choices !== null, onClose);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  useEffect(() => {
    setCheckedIds((choices ?? []).filter((c) => c.checked).map((c) => c.id));
  }, [choices]);

  if (!choices) return null;

  const toggle = (id: string) =>
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  return (
    // 성도 정보 수정 창의 바탕(사이드바를 이미 피한 영역) 안을 그대로 덮음
    <div className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-address-title"
        className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden"
      >
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
              <Home className="w-4 h-4" />
            </div>
            <h3
              id="family-address-title"
              className="text-base font-extrabold text-slate-900"
            >
              가족의 주소도 함께 바꿀까요?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5">
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
            <p className="text-xs font-bold text-slate-500">
              {memberName}님의 주소
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 break-keep">
              {nextAddress}
            </p>
          </div>

          <p className="text-sm font-semibold text-slate-800 leading-relaxed break-keep">
            아래에 체크한 가족들의 주소도 변경됩니다. 이대로 변경할까요?
          </p>

          <ul className="space-y-2">
            {choices.map((c) => {
              const checked = checkedIds.includes(c.id);
              return (
                <li key={c.id}>
                  <label
                    className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer select-none transition-colors ${
                      checked
                        ? "border-teal-400 bg-teal-50/70"
                        : "border-slate-300 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(c.id)}
                      className="mt-0.5 w-5 h-5 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-slate-900">
                        {c.name}{" "}
                        <span className="text-xs font-semibold text-slate-500">
                          {c.relation}
                        </span>
                      </span>
                      <span className="block mt-0.5 text-xs text-slate-600 break-keep">
                        {c.address
                          ? `지금 주소: ${c.address}`
                          : "지금 주소: 적혀 있지 않음"}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <p className="text-xs text-slate-500 leading-relaxed break-keep">
            {choices.some((c) => c.checked)
              ? "지금까지 주소가 같았던 가족만 미리 체크해 두었습니다. 따로 사는 가족은 체크를 빼 주세요."
              : "함께 사는 가족이 있으면 체크해 주세요."}
          </p>
        </div>

        <div className="shrink-0 px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="mr-auto px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            돌아가기
          </button>
          <button
            type="button"
            onClick={() => onConfirm([])}
            className="px-3 sm:px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            본인만 변경
          </button>
          <button
            type="button"
            disabled={checkedIds.length === 0}
            onClick={() => onConfirm(checkedIds)}
            className="px-3 sm:px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:bg-slate-300 transition-colors shadow-sm"
          >
            {checkedIds.length > 0
              ? `함께 변경 (${checkedIds.length}명)`
              : "함께 변경"}
          </button>
        </div>
      </div>
    </div>
  );
}
