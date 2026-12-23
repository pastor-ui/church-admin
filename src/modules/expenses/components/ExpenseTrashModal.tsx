"use client";

import React from "react";
import { X, RotateCcw, Trash2, ArchiveRestore } from "lucide-react";
import { formatKRW, useChurchStore } from "@/lib/mock-store";
import { getExpenseLabel, getExpenseSubItem } from "../memo";
import { kstDateTimeOf } from "@/lib/church-week";

interface ExpenseTrashModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRestored?: (title: string) => void;
}

export function ExpenseTrashModal({
  isOpen,
  onClose,
  onRestored,
}: ExpenseTrashModalProps) {
  const { deletedExpenses, restoreExpense, permanentlyDeleteExpense } =
    useChurchStore();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <ArchiveRestore className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                지출 삭제 기록 (휴지통)
              </h2>
              <p className="text-xs text-slate-500">
                삭제된 지출 내역을 사유와 함께 보관하며 원클릭으로 복구할 수
                있습니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {deletedExpenses.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              삭제된 지출 기록이 없습니다.
            </div>
          ) : (
            <div className="space-y-2.5">
              {deletedExpenses.map(({ record, deletedAt, reason }) => (
                <div
                  key={record.id + deletedAt}
                  className="rounded-xl border border-slate-300 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-600">
                        {record.groupName} &gt; {record.categoryName}
                      </span>
                      {getExpenseSubItem(record) && (
                        <span className="text-sm font-bold text-slate-900">
                          {getExpenseSubItem(record)}
                        </span>
                      )}
                      <span className="text-xs tabular-nums font-bold text-slate-900">
                        {formatKRW(record.amount)}
                      </span>
                    </div>
                    <p className="text-[13px] text-slate-500">
                      지출일 {record.date} · 삭제일시{" "}
                      {kstDateTimeOf(deletedAt)} ·{" "}
                      <strong className="text-rose-700">사유: {reason}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        restoreExpense(record.id);
                        onRestored?.(getExpenseLabel(record));
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      복구
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            "휴지통에서 영구 삭제하면 복구할 수 없습니다. 계속할까요?"
                          )
                        ) {
                          permanentlyDeleteExpense(record.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
