"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Check,
  AlertTriangle,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";
import { formatKRW, useChurchStore } from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import type { ExpenseRecord } from "../types";
import { getExpenseSubItem, sanitizeExpenseMemo } from "../memo";

const EXPENSE_DELETE_REASONS = [
  "중복 입력",
  "금액 오기입",
  "항목 변경",
  "직접 입력",
] as const;

interface ExpenseEditModalProps {
  record: ExpenseRecord | null;
  onClose: () => void;
  onUpdated?: () => void;
  onDeleted?: (reason: string) => void;
}

export function ExpenseEditModal({
  record,
  onClose,
  onUpdated,
  onDeleted,
}: ExpenseEditModalProps) {
  const { settings, updateExpense, softDeleteExpense, guardFinanceDates } =
    useChurchStore();

  const [date, setDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState(0);
  const [memo, setMemo] = useState("");
  const [reportHighlight, setReportHighlight] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(
    undefined
  );
  const [receiptFileName, setReceiptFileName] = useState<string | undefined>(
    undefined
  );

  // Safe delete confirm
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (!record) return;
    setDate(record.date);
    setCategoryId(record.categoryId);
    setAccountId(record.accountId);
    setAmount(record.amount);
    setMemo(getExpenseSubItem(record));
    setReportHighlight(Boolean(record.reportHighlight));
    setReceiptDataUrl(record.receiptImageDataUrl);
    setReceiptFileName(record.receiptFileName);
    setShowDeleteConfirm(false);
    setSelectedReason("");
    setCustomReason("");
  }, [record]);

  if (!record) return null;

  const finalReason =
    selectedReason === "직접 입력" ? customReason.trim() : selectedReason;
  const canDelete = Boolean(finalReason);

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      window.alert("영수증 사진은 1MB 이하 이미지를 선택해 주세요.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptDataUrl(String(reader.result));
      setReceiptFileName(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;
    const cat = settings.expenseCategories.find((c) => c.id === categoryId);
    const applied = updateExpense(record.id, {
      date,
      categoryId: cat?.id ?? categoryId,
      groupName: cat?.groupName ?? record.groupName,
      categoryName: cat?.name ?? record.categoryName,
      taxType: cat?.taxType ?? record.taxType,
      accountId,
      amount,
      // 소항목은 선택: 비었거나 중분류 이름과 같으면 빈 값 (중분류 단독)
      memo: sanitizeExpenseMemo(memo, cat?.name ?? record.categoryName),
      receiptImageDataUrl: receiptDataUrl,
      receiptFileName,
      reportHighlight,
    });
    if (!applied) return; // 잠긴 달 등으로 차단되면 창을 닫지 않음
    onUpdated?.();
    onClose();
  };

  const handleConfirmDelete = () => {
    if (!canDelete) return;
    if (guardFinanceDates([record.date])) return;
    softDeleteExpense(record.id, finalReason);
    onDeleted?.(finalReason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              지출 내역 수정
            </h2>
            <p className="text-xs text-slate-500">
              분류·내용·금액, 영수증 사진 첨부 및 결산 특이사항을 편집합니다
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          className="p-5 space-y-4 overflow-y-auto flex-1"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                지출 일자
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                출금 통장
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
              >
                {settings.bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              대분류 &gt; 중분류 항목
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
            >
              {settings.expenseCategories
                .filter((c) => !c.isHidden || c.id === categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.groupName} &gt; {c.name}
                    {c.taxType !== "일반" ? ` (${c.taxType})` : ""}
                    {c.isHidden ? " (숨김)" : ""}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                소항목 / 세부 내용 <span className="font-normal text-slate-400">(선택)</span>
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="비우면 중분류 단독 (예: 주일 커피 원두 구입)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                금액
              </label>
              <KoreanAmountInput value={amount} onChange={setAmount} />
            </div>
          </div>

          {/* 영수증 사진 첨부 & 미리보기 */}
          <div className="rounded-xl bg-slate-50 border border-slate-300 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                영수증 사진 첨부
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                {receiptDataUrl ? "사진 교체" : "사진 업로드"}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleReceiptUpload}
                  className="hidden"
                />
              </label>
            </div>
            {receiptDataUrl ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiptDataUrl}
                    alt="영수증 미리보기"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-300 bg-white shrink-0"
                  />
                  <span className="text-xs text-slate-600 truncate">
                    {receiptFileName || "영수증 이미지"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptDataUrl(undefined);
                    setReceiptFileName(undefined);
                  }}
                  className="text-xs font-semibold text-rose-600 hover:underline shrink-0"
                >
                  사진 삭제
                </button>
              </div>
            ) : (
              <p className="text-[13px] text-slate-400">
                첨부된 영수증 사진이 없습니다 (PNG/JPG, 1MB 이하)
              </p>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={reportHighlight}
              onChange={(e) => setReportHighlight(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            결산 보고서 특이사항으로 표시
          </label>

          {/* 안전 삭제 2단계 영역 */}
          {showDeleteConfirm && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-950 space-y-1">
                  <p className="font-bold">
                    아래 지출 내역을 삭제(휴지통 이동)하시겠습니까?
                  </p>
                  <p className="font-semibold text-rose-800 bg-white/90 px-2.5 py-1.5 rounded-lg border border-rose-200">
                    {record.groupName} &gt; {record.categoryName}
                    {getExpenseSubItem(record) ? ` · ${getExpenseSubItem(record)}` : ""}{" "}
                    · {formatKRW(record.amount)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-bold text-rose-900">
                  삭제 사유 선택:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {EXPENSE_DELETE_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedReason(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        selectedReason === r
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-slate-700 border-rose-200 hover:bg-rose-50"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                {selectedReason === "직접 입력" && (
                  <input
                    type="text"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="삭제 사유를 입력해 주세요..."
                    className="w-full rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-600"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={!canDelete}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:bg-rose-200 disabled:text-rose-400"
                >
                  최종 삭제 (휴지통 이동)
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-300">
            <button
              type="button"
              onClick={() => setShowDeleteConfirm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                닫기
              </button>
              <button
                type="submit"
                disabled={amount <= 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold disabled:bg-slate-200 disabled:text-slate-400"
              >
                <Check className="w-4 h-4" />
                수정 저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
