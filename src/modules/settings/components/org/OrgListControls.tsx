"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpDown, Check, Pencil, Trash2 } from "lucide-react";
import { MoveButtons } from "../FinanceItemControls";

/**
 * 목장 · 직분 · 사역팀 · 과정 서브 탭의 공통 화면 요소
 *  - 평소: 1줄 요약 + [수정] / [↑↓ 순서 변경]을 켰을 때만 ▲▼
 *  - [수정]을 누르면 그 줄이 편집 패널로 바뀌고, 삭제는 패널 안에서만 가능
 */

export const FIELD_CLASS =
  "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 disabled:bg-slate-100 disabled:text-slate-500";

/** 한 번에 한 줄만 편집, 순서 변경 중에는 편집 닫기, 방금 옮긴 줄 강조 */
export function useOrgList() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [moved, setMoved] = useState<{ id: string } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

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
  children,
}: {
  icon: React.ReactNode;
  iconClassName: string;
  title: string;
  description: React.ReactNode;
  tools: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-45 ${
        ordering
          ? "bg-teal-700 text-white hover:bg-teal-800"
          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
      }`}
    >
      {ordering ? <Check className="w-3.5 h-3.5" /> : <ArrowUpDown className="w-3.5 h-3.5" />}
      {ordering ? "순서 변경 완료" : "순서 변경"}
    </button>
  );
}

export function OrgList({
  listRef,
  emptyText,
  children,
}: {
  listRef: React.RefObject<HTMLUListElement | null>;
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
  children: React.ReactNode;
}) {
  return (
    <li
      data-move-row={id}
      className={`first:rounded-t-xl last:rounded-b-xl ${editor ? "bg-slate-50" : "bg-white"}`}
    >
      {editor || (
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 min-h-[52px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">{children}</div>
          {ordering ? (
            fixedText ? (
              <span className="shrink-0 text-xs font-semibold text-slate-400">{fixedText}</span>
            ) : (
              <MoveButtons label={label} index={index} count={count} onMove={onMove} />
            )
          ) : (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`${label} 수정`}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-400" />
              수정
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** 편집 패널 — 왼쪽 [삭제], 오른쪽 [저장] [취소] */
export function OrgEditPanel({
  label,
  onSave,
  onCancel,
  onDelete,
  saveDisabled,
  deleteDisabledReason,
  footer,
  children,
}: {
  label: string;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
  saveDisabled?: boolean;
  /** 값이 있으면 삭제 버튼을 잠그고 이유를 표시 */
  deleteDisabledReason?: string | false;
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
      className="px-3 sm:px-4 py-4 space-y-4"
    >
      {children}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onDelete}
            disabled={Boolean(deleteDisabledReason)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-700 whitespace-nowrap hover:bg-rose-50 disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
          >
            <Trash2 className="w-3.5 h-3.5" />
            삭제
          </button>
          {deleteDisabledReason && (
            <span className="text-xs text-slate-500 break-keep">{deleteDisabledReason}</span>
          )}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="submit"
            disabled={saveDisabled}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Check className="w-3.5 h-3.5" />
            저장
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-600 whitespace-nowrap hover:bg-slate-50"
          >
            취소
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
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <span className="block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint && <p className="text-xs text-slate-500 break-keep">{hint}</p>}
    </div>
  );
}
