"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpDown, Check, Pencil, Trash2 } from "lucide-react";
import { MoveButtons } from "../FinanceItemControls";

/**
 * 교회 설정 목록의 공통 화면 요소 (목장 · 직분 · 사역팀 · 과정 · 헌금 · 기타수입 · 지출 항목)
 *  - 평소: 1줄 요약 + [수정] / [↑↓ 순서 변경]을 켰을 때만 ▲▼
 *  - 버튼과 오른쪽 칸의 크기를 고정해 순서 변경을 켜고 꺼도 화면이 움직이지 않음
 *  - [수정]을 누르면 그 줄이 편집 패널로 바뀌고, 삭제는 패널 안에서만 가능
 */

const FIELD_BASE =
  "rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 disabled:bg-slate-100 disabled:text-slate-500";

/** 새 항목 추가 줄의 입력칸 */
export const FIELD_CLASS = `${FIELD_BASE} py-2`;

/** 수정 패널의 입력칸 (패널을 낮게 유지하려고 높이를 고정) */
export const EDIT_FIELD_CLASS = `${FIELD_BASE} h-9`;

/** 카드 위쪽 도구 버튼의 공통 크기 (높이·테두리 두께가 같아야 줄이 흔들리지 않음) */
export const TOOL_CLASS =
  "inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-45";

/** 한 번에 한 줄만 편집, 순서 변경 중에는 편집 닫기, 방금 옮긴 줄 강조 */
export function useOrgList<T extends HTMLElement = HTMLUListElement>() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [moved, setMoved] = useState<{ id: string } | null>(null);
  const listRef = useRef<T>(null);

  useEffect(() => {
    if (!moved) return;
    const row = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("[data-move-row]") ?? []
    ).find((el) => el.dataset.moveRow === moved.id);
    if (!row) return;
    row.scrollIntoView({ block: "nearest" });
    const glow = { backgroundColor: "#fde68a", boxShadow: "inset 0 0 0 1px #fbbf24" };
    const animation = row.animate([glow, { ...glow, offset: 0.35 }, {}], {
      duration: 1500,
      easing: "ease-out",
    });
    return () => animation.cancel();
  }, [moved]);

  const toggleOrdering = useCallback(() => {
    setEditingId(null);
    setOrdering((v) => !v);
  }, []);

  return {
    editingId,
    setEditingId,
    ordering,
    toggleOrdering,
    listRef,
    markMoved: (id: string) => setMoved({ id }),
  };
}

/** 서브 탭 카드: 제목 · 설명 · 상단 도구 */
export function OrgCard({
  icon,
  iconClassName,
  title,
  description,
  tools,
  stacked,
  children,
}: {
  icon: React.ReactNode;
  iconClassName: string;
  title: string;
  description: React.ReactNode;
  tools: React.ReactNode;
  /** 좁은 카드에 도구가 여러 개일 때: 제목 아래 줄에 도구 배치 */
  stacked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div
        className={`flex flex-col justify-between gap-3 ${
          stacked ? "" : "lg:flex-row lg:items-center"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500 break-keep">{description}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">{tools}</div>
      </div>
      {children}
    </section>
  );
}

/** [↑↓ 순서 변경] 스위치 — 지출 항목 관리와 같은 방식 */
export function OrderToggle({
  ordering,
  onToggle,
  disabled,
}: {
  ordering: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={ordering}
      onClick={onToggle}
      disabled={disabled && !ordering}
      title={
        ordering
          ? "▲▼를 누르면 바로 저장됩니다 · 누르면 순서 변경을 마칩니다"
          : "목록의 순서를 바꿉니다"
      }
      className={`${TOOL_CLASS} min-w-[132px] shrink-0 ${
        ordering
          ? "border-teal-700 bg-teal-700 text-white hover:bg-teal-800"
          : "border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700"
      }`}
    >
      {ordering ? (
        <Check className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
      )}
      {ordering ? "순서 변경 완료" : "순서 변경"}
    </button>
  );
}

/** [숨김 항목 표시 (N)] 체크 */
export function ShowHiddenToggle({
  checked,
  onChange,
  count,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  count: number;
}) {
  return (
    <label
      className={`${TOOL_CLASS} border-slate-300 bg-white text-slate-700 cursor-pointer select-none`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-slate-300 accent-teal-700"
      />
      숨김 항목 표시{count > 0 ? ` (${count})` : ""}
    </label>
  );
}

/** 요약 줄의 `[숨김]` 배지 */
export function RowHiddenBadge() {
  return (
    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md border border-slate-300 bg-slate-200/70 text-slate-600 whitespace-nowrap">
      숨김
    </span>
  );
}

/** 편집 패널의 `사용 중 / 숨김` 전환 — [저장]을 눌러야 반영 */
export function UsageSwitch({
  hidden,
  onChange,
  hiddenLabel = "숨김",
}: {
  hidden: boolean;
  onChange: (hidden: boolean) => void;
  hiddenLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="사용 여부"
      className="inline-flex items-center h-8 p-0.5 rounded-lg border border-slate-300 bg-slate-100 shrink-0"
    >
      {[false, true].map((value) => (
        <button
          key={String(value)}
          type="button"
          role="radio"
          aria-checked={hidden === value}
          onClick={() => onChange(value)}
          className={`h-full px-2.5 rounded-md text-xs font-semibold whitespace-nowrap ${
            hidden === value
              ? value
                ? "bg-slate-600 text-white"
                : "bg-teal-700 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {value ? hiddenLabel : "사용 중"}
        </button>
      ))}
    </div>
  );
}

export function OrgList({
  listRef,
  emptyText,
  children,
}: {
  listRef?: React.RefObject<HTMLUListElement | null>;
  /** 목록이 비었을 때만 전달 */
  emptyText?: string | false;
  children: React.ReactNode;
}) {
  return (
    <ul ref={listRef} className="divide-y divide-slate-200 border border-slate-300 rounded-xl">
      {emptyText && (
        <li className="px-4 py-6 text-center text-xs text-slate-400">{emptyText}</li>
      )}
      {children}
    </ul>
  );
}

/** 줄 오른쪽 고정 칸 — [수정]·▲▼·안내 글자가 바뀌어도 줄 높이와 왼쪽 내용 폭이 그대로 */
export function RowActionSlot({
  wide,
  children,
}: {
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`h-8 shrink-0 flex items-center justify-end ${
        wide ? "min-w-[120px]" : "min-w-[76px]"
      }`}
    >
      {children}
    </div>
  );
}

/** 목록 한 줄 — 평소 요약 + [수정], 순서 변경 중 ▲▼, 편집 중 editor */
export function OrgRow({
  id,
  label,
  index,
  count,
  ordering,
  fixedText,
  onMove,
  onEdit,
  editor,
  faded,
  children,
}: {
  id: string;
  /** 버튼 설명에 쓰는 항목 이름 */
  label: string;
  index: number;
  count: number;
  ordering: boolean;
  /** 순서를 바꿀 수 없는 줄의 안내 (▲▼ 대신 표시) */
  fixedText?: string;
  onMove: (toIndex: number) => void;
  onEdit: () => void;
  /** 편집 중이면 요약 대신 보여 줄 패널 */
  editor?: React.ReactNode;
  /** 숨긴 항목: 흐린 톤 */
  faded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      data-move-row={id}
      className={`first:rounded-t-xl last:rounded-b-xl ${
        editor || faded ? "bg-slate-50" : "bg-white"
      }`}
    >
      {editor || (
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 min-h-[52px]">
          <div
            className={`flex flex-1 flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${
              faded ? "opacity-65" : ""
            }`}
          >
            {children}
          </div>
          <RowActionSlot>
            {ordering ? (
              fixedText ? (
                <span className="h-8 inline-flex items-center text-xs font-semibold text-slate-400 whitespace-nowrap">
                  {fixedText}
                </span>
              ) : (
                <MoveButtons label={label} index={index} count={count} onMove={onMove} />
              )
            ) : (
              <button
                type="button"
                onClick={onEdit}
                aria-label={`${label} 수정`}
                className="h-8 inline-flex items-center gap-1 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
              >
                <Pencil className="w-3.5 h-3.5 text-slate-400" />
                수정
              </button>
            )}
          </RowActionSlot>
        </div>
      )}
    </li>
  );
}

/**
 * 편집 패널 — 입력칸 아래 버튼 줄은 1줄로 유지
 *  왼쪽: [사용 중 | 숨김] · [삭제] 또는 짧은 안내 / 오른쪽: [취소] [저장]
 *  (좁은 화면에서는 안내만 버튼 아래 줄로 내려감)
 */
export function OrgEditPanel({
  label,
  onSave,
  onCancel,
  usageSwitch,
  onDelete,
  saveDisabled,
  deleteDisabledReason,
  note,
  footer,
  children,
}: {
  label: string;
  onSave: () => void;
  onCancel: () => void;
  /** 버튼 줄 맨 왼쪽의 사용 여부 전환 (UsageSwitch) */
  usageSwitch?: React.ReactNode;
  /** 없으면 [삭제] 버튼을 보여 주지 않음 */
  onDelete?: () => void;
  saveDisabled?: boolean;
  /** 값이 있으면 삭제 버튼을 잠그고 이유를 표시 */
  deleteDisabledReason?: string | false;
  /** 왼쪽 아래 안내 (삭제 대신 숨김으로 관리하는 이유 등) */
  note?: React.ReactNode;
  /** 버튼 줄 아래 추가 내용 (예: 대체 직분 선택) */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <form
      aria-label={`${label} 수정`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!saveDisabled) onSave();
      }}
      className="px-3 sm:px-4 py-3 space-y-2.5"
    >
      {children}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
        {usageSwitch}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={Boolean(deleteDisabledReason)}
            className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 whitespace-nowrap hover:bg-rose-50 disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
          >
            <Trash2 className="w-3.5 h-3.5" />
            삭제
          </button>
        )}
        {(deleteDisabledReason || note) && (
          <span className="order-last basis-full sm:order-none sm:basis-0 sm:grow min-w-0 text-xs leading-4 text-slate-500 break-keep">
            {deleteDisabledReason || note}
          </span>
        )}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 whitespace-nowrap hover:bg-slate-50"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saveDisabled}
            className="h-8 inline-flex items-center gap-1 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Check className="w-3.5 h-3.5" />
            저장
          </button>
        </div>
      </div>
      {footer}
    </form>
  );
}

/** 편집 패널의 이름표가 붙은 입력 묶음 */
export function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      <span className="block text-xs leading-4 font-semibold text-slate-600">{label}</span>
      {children}
    </div>
  );
}
