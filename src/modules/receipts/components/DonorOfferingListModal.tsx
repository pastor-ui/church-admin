"use client";

import React, { useEffect, useMemo } from "react";
import { ListChecks, X } from "lucide-react";
import { formatDotDate, formatKRW, useChurchStore } from "@/lib/mock-store";
import type { AggregatedReceiptDonor } from "../types";

interface DonorOfferingListModalProps {
  donor: AggregatedReceiptDonor;
  year: number;
  onClose: () => void;
}

/**
 * 기부금 영수증 대상자의 귀속 연도 헌금 내역 (관리자 확인·대조용 — 인쇄물에는 나오지 않음)
 * 영수증 집계에 실제로 포함된 헌금 기록(offeringIds)만 그대로 보여 줍니다.
 */
export function DonorOfferingListModal({
  donor,
  year,
  onClose,
}: DonorOfferingListModalProps) {
  const { offerings } = useChurchStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const rows = useMemo(() => {
    const ids = new Set(donor.offeringIds ?? []);
    if (ids.size === 0) return [];
    return offerings
      .filter((o) => ids.has(o.id))
      .sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.createdAt.localeCompare(b.createdAt)
      );
  }, [offerings, donor.offeringIds]);

  const total = useMemo(() => rows.reduce((s, r) => s + r.amount, 0), [rows]);

  const categoryTotals = useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    for (const r of rows) {
      const key = r.categoryName?.trim() || "기타헌금";
      const prev = map.get(key);
      map.set(key, {
        amount: (prev?.amount ?? 0) + r.amount,
        count: (prev?.count ?? 0) + 1,
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[1].amount - a[1].amount);
  }, [rows]);

  const getNotes = (r: (typeof rows)[number]) =>
    [
      r.bulletinName && r.bulletinName !== r.donorName
        ? `주보: ${r.bulletinName}`
        : "",
      r.donorName && r.donorName !== donor.donorName
        ? `명의: ${r.donorName}`
        : "",
      r.method === "계좌" ? "계좌" : "",
      r.memo?.trim() ?? "",
    ]
      .filter(Boolean)
      .join(" · ");

  const issuance = donor.issuance;
  const editedAmount =
    issuance?.kind === "edited" ? issuance.finalContent?.amount : undefined;
  const displayName =
    issuance?.kind === "edited"
      ? issuance.finalContent?.donorName ?? donor.donorName
      : donor.donorName;

  return (
    <div
      className="no-print fixed inset-0 lg:left-64 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={`${displayName} ${year}년 헌금 내역`}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-300 overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <ListChecks className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {displayName} · {year}년 헌금 내역
                {donor.donorType === "external" && (
                  <span className="ml-1.5 align-middle text-[11px] font-bold px-1.5 py-0.5 rounded border bg-sky-50 text-sky-800 border-sky-200">
                    외부
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500">
                영수증 금액에 포함된 헌금만 표시 (무명·기타수입·헌물 0원 제외) ·
                관리자 확인용, 인쇄물에는 나오지 않습니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {donor.isManual ? (
          <div className="p-6 text-sm text-slate-600 space-y-1">
            <p className="font-bold text-violet-900">수기 영수증</p>
            <p>
              헌금 장부와 연결되지 않은 발급대장 단건이라 대조할 헌금 내역이
              없습니다. 발급 금액은{" "}
              <strong className="tabular-nums">
                {formatKRW(issuance?.finalContent?.amount ?? donor.totalAmount)}
              </strong>
              입니다.
            </p>
          </div>
        ) : (
          <>
            {categoryTotals.length > 0 && (
              <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap gap-1.5 shrink-0">
                {categoryTotals.map(([name, v]) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[12px] text-slate-700 whitespace-nowrap"
                  >
                    <span className="font-bold">{name}</span>
                    <span className="tabular-nums">{formatKRW(v.amount)}</span>
                    <span className="text-slate-400 tabular-nums">{v.count}건</span>
                  </span>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              {/* 모바일: 1줄 일자·항목·금액, 2줄 비고(있을 때만) */}
              <ul className="md:hidden divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <li className="py-10 px-4 text-center text-sm text-slate-400">
                    이 연도에 영수증 대상 헌금 내역이 없습니다.
                  </li>
                ) : (
                  rows.map((r) => {
                    const notes = getNotes(r);
                    return (
                      <li key={r.id} className="px-4 py-2 odd:bg-white even:bg-slate-50/50">
                        <div className="flex items-baseline gap-2">
                          <span className="shrink-0 whitespace-nowrap tabular-nums text-[13px] font-semibold text-slate-600">
                            {formatDotDate(r.date)}
                          </span>
                          <span className="min-w-0 text-[14px] font-bold text-slate-800 break-keep">
                            {r.categoryName?.trim() || "기타헌금"}
                          </span>
                          <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-sm font-bold text-slate-900">
                            {formatKRW(r.amount)}
                          </span>
                        </div>
                        {notes && (
                          <p className="mt-0.5 text-[12px] leading-snug text-slate-500 break-words">
                            {notes}
                          </p>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>

              <table className="hidden md:table w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-white shadow-[0_1px_0_0_rgb(226_232_240)]">
                  <tr className="text-xs font-bold text-slate-600">
                    <th className="py-2 px-4 w-28 whitespace-nowrap">일자</th>
                    <th className="py-2 px-3 w-36 whitespace-nowrap">항목</th>
                    <th className="py-2 px-3 w-32 text-right whitespace-nowrap">
                      금액
                    </th>
                    <th className="py-2 px-3">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-400">
                        이 연도에 영수증 대상 헌금 내역이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => {
                      return (
                        <tr key={r.id} className="odd:bg-white even:bg-slate-50/50">
                          <td className="py-1.5 px-4 whitespace-nowrap tabular-nums text-xs font-semibold text-slate-700">
                            {formatDotDate(r.date)}
                          </td>
                          <td className="py-1.5 px-3 whitespace-nowrap text-xs font-bold text-slate-800">
                            {r.categoryName?.trim() || "기타헌금"}
                          </td>
                          <td className="py-1.5 px-3 text-right whitespace-nowrap tabular-nums font-bold text-slate-900">
                            {formatKRW(r.amount)}
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 break-words">
                            {getNotes(r)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-xs text-slate-600">
                총 <strong className="text-slate-900 tabular-nums">{rows.length}건</strong>
                {rows.length !== donor.offeringCount && (
                  <span className="ml-1 text-amber-700">
                    (집계 {donor.offeringCount}건과 다름 — 새로고침 후 다시 확인)
                  </span>
                )}
              </span>
              <div className="text-right">
                <span className="text-xs text-slate-600 mr-1.5">영수증 대상 합계</span>
                <strong className="text-lg font-extrabold text-teal-800 tabular-nums whitespace-nowrap">
                  {formatKRW(total)}
                </strong>
                {editedAmount !== undefined && editedAmount !== total && (
                  <p className="text-[12px] text-amber-800 mt-0.5">
                    직접수정 발급 금액 {formatKRW(editedAmount)} (장부 합계와{" "}
                    {formatKRW(Math.abs(editedAmount - total))} 차이)
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
