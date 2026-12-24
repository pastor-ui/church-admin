"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Trash2, UserPlus, X } from "lucide-react";
import {
  EXTERNAL_FAITH_STATUSES,
  EXTERNAL_FAMILY_RELATIONS,
  type ExternalFaithStatus,
  type ExternalFamilyMember,
  type ExternalFamilyRelation,
} from "../types";
import { ageFromBirthYear } from "../age";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import { ignoreEnterSubmit } from "@/lib/form-keys";

export interface ParentOption {
  value: string;
  label: string;
}

/** 신앙 구분 배지 색 */
export const FAITH_BADGE_STYLES: Record<ExternalFaithStatus, string> = {
  미등록: "bg-stone-100 text-stone-700 border-stone-300",
  타교회: "bg-sky-50 text-sky-800 border-sky-200",
  미출석: "bg-violet-50 text-violet-800 border-violet-200",
  비신자: "bg-amber-50 text-amber-800 border-amber-200",
};

/** 신앙 구분 점 색 (가족 카드 배지용) */
export const FAITH_DOT_STYLES: Record<ExternalFaithStatus, string> = {
  미등록: "bg-stone-400",
  타교회: "bg-sky-400",
  미출석: "bg-violet-400",
  비신자: "bg-amber-400",
};

/** 입력값이 150 이하이면 나이, 그 이상이면 출생연도로 해석 */
export function parseBirthYearOrAge(raw: string): number | undefined {
  const n = Number(raw.replace(/[^\d]/g, ""));
  if (!n) return undefined;
  const thisYear = new Date().getFullYear();
  if (n <= 150) return thisYear - n;
  if (n >= 1900 && n <= thisYear) return n;
  return undefined;
}

/** 가족 카드용 짧은 라벨: `김민준 · 손자(미등록) · 7세` */
export function externalFamilyLabel(f: ExternalFamilyMember): string {
  const age = ageFromBirthYear(f.birthYear);
  return [f.name, `${f.relation}(${f.faith})`, age !== null ? `${age}세` : null]
    .filter(Boolean)
    .join(" · ");
}

export function newExternalFamilyId(): string {
  return `xf-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

interface ExternalFamilyDialogProps {
  open: boolean;
  /** 수정할 항목 (없으면 새로 추가) */
  initial: ExternalFamilyMember | null;
  parentOptions: ParentOption[];
  onSave: (entry: ExternalFamilyMember) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  /** 새로 추가할 때 미리 채울 값 (예: 외부 헌금자 연결 가족을 가계도에 추가, 4-2.38) */
  preset?: Partial<ExternalFamilyMember> | null;
}

/** 안 다니는 가족(미등록·타교회·비신자) 1명 추가·수정 창 */
export function ExternalFamilyDialog({
  open,
  initial,
  parentOptions,
  onSave,
  onDelete,
  onClose,
  preset,
}: ExternalFamilyDialogProps) {
  useCloseOnBack(open, onClose);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<ExternalFamilyRelation>("손자");
  const [faith, setFaith] = useState<ExternalFaithStatus>("미등록");
  const [parentRef, setParentRef] = useState("");
  const [ageInput, setAgeInput] = useState("");
  const [memo, setMemo] = useState("");

  useEffect(() => {
    if (!open) return;
    const base = initial ?? preset ?? null;
    setName(base?.name ?? "");
    setRelation(base?.relation ?? "손자");
    setFaith(base?.faith ?? "미등록");
    setParentRef(base?.parentRef ?? "");
    setAgeInput(base?.birthYear ? String(base.birthYear) : "");
    setMemo(base?.memo ?? "");
  }, [open, initial, preset]);

  if (!open) return null;

  const parsedYear = parseBirthYearOrAge(ageInput);
  const parsedAge = ageFromBirthYear(parsedYear);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) return;
    onSave({
      id: initial?.id ?? newExternalFamilyId(),
      name: name.trim(),
      relation,
      faith,
      parentRef: parentRef || undefined,
      birthYear: parsedYear,
      memo: memo.trim() || undefined,
    });
  };

  const labelCls = "block text-[12px] font-bold text-slate-600 mb-1";
  const inputCls =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500";

  // 바탕을 흐리게 한 창 안에서 열리면 위치가 그 창 기준으로 밀리므로 화면에 바로 띄움
  return createPortal(
    <div
      className="fixed inset-0 lg:left-64 z-[70] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onKeyDown={ignoreEnterSubmit}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-stone-100 text-stone-700 border border-dashed border-stone-300 flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {initial ? "안 다니는 가족 수정" : "안 다니는 가족 추가"}
              </h3>
              <p className="text-[12px] text-slate-500">
                미등록 · 타교회 · 비신자 가족 (가계도·가족 카드에 표시)
              </p>
            </div>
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

        <div className="p-5 grid grid-cols-2 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <label className={labelCls}>이름 *</label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 김민준"
              className={inputCls}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={labelCls}>관계</label>
            <select
              value={relation}
              onChange={(e) => setRelation(e.target.value as ExternalFamilyRelation)}
              className={inputCls}
            >
              {EXTERNAL_FAMILY_RELATIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className={labelCls}>신앙 구분</label>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
              {EXTERNAL_FAITH_STATUSES.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFaith(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    faith === f ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="col-span-2">
            <label className={labelCls}>연결 기준 부모 (선택)</label>
            <select
              value={parentRef}
              onChange={(e) => setParentRef(e.target.value)}
              className={inputCls}
            >
              <option value="">관계 기준 자동 배치</option>
              {parentOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              손주는 그 부모(자녀)를 고르면 가계도에서 해당 가정 아래에 연결됩니다.
            </p>
          </div>
          <div>
            <label className={labelCls}>출생연도 또는 나이</label>
            <input
              value={ageInput}
              onChange={(e) => setAgeInput(e.target.value)}
              inputMode="numeric"
              placeholder="예: 2018 또는 7"
              className={`${inputCls} tabular-nums`}
            />
            {parsedYear && (
              <p className="mt-1 text-[11px] text-teal-700 tabular-nums">
                {parsedYear}년생{parsedAge !== null ? ` · 올해 ${parsedAge}세` : ""}
              </p>
            )}
          </div>
          <div>
            <label className={labelCls}>짧은 메모</label>
            <input
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 초2, 큰딸 첫째"
              className={inputCls}
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          {initial && onDelete ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`'${initial.name}' 가족 정보를 삭제할까요?`)) {
                  onDelete(initial.id);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 bg-white"
            >
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-extrabold"
            >
              {initial ? "저장" : "추가"}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
