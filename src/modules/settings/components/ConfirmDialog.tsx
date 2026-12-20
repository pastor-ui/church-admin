"use client";

import React, { useEffect } from "react";

/** 되돌리기 어려운 설정 변경 전 확인창 */
export function ConfirmDialog({
  title,
  confirmLabel,
  cancelLabel = "취소",
  tone = "teal",
  wide = false,
  extraAction,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "teal" | "amber";
  wide?: boolean;
  /** 취소·확인 사이의 다른 선택지 */
  extraAction?: { label: string; onClick: () => void };
  onConfirm: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${
          wide ? "max-w-xl" : "max-w-md"
        } max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-300`}
      >
        <h2 className="px-5 pt-5 text-base font-extrabold text-slate-900">{title}</h2>
        <div className="px-5 pt-2 pb-4 text-sm leading-relaxed text-slate-700 break-keep overflow-y-auto">
          {children}
        </div>
        <div className="flex flex-wrap justify-end gap-2 px-5 py-3.5 border-t border-slate-200">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            {cancelLabel}
          </button>
          {extraAction && (
            <button
              type="button"
              onClick={extraAction.onClick}
              className="px-4 py-2 rounded-xl text-sm font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              {extraAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-sm font-bold text-white ${
              tone === "amber"
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
