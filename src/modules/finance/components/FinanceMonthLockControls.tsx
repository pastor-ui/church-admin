"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, History, Lock, LockOpen, ShieldCheck, X } from "lucide-react";
import { useIsMobile } from "@/lib/use-is-mobile";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import { formatMonthLabel } from "@/modules/finance/month-lock";
import { useFinanceActiveMonth } from "@/modules/finance/active-month";
import { FinanceAuditLogModal } from "./FinanceAuditLogModal";
import { kstDateOf } from "@/lib/church-week";

/**
 * 재정 관리 헤더 우측 컴팩트 통제 버튼 2개 (예전 한 줄 '월별 확인 잠금' 바 대체)
 *  1) [🔓 12월 열림 / 🔒 12월 잠김] — 지금 선택한 날짜의 달 기준. 클릭 시 팝오버에서
 *     대상 월 선택 + 확인 잠금(결재 완료) 토글 (담임목사 전용, 잠긴 달 입력·수정 차단은 기존과 동일)
 *  2) [변경 이력] — 재정 감사 로그 모달
 */
export function FinanceMonthLockControls() {
  const { financeMonthLocks, access, setFinanceMonthLock, offerings, expenses } =
    useChurchStore();
  const activeMonth = useFinanceActiveMonth();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(activeMonth);
  const [showAudit, setShowAudit] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // 모바일(< md): 버튼 옆 팝오버 대신 화면 중앙 모달 (왼쪽 밖으로 잘리는 문제 방지)
  const isMobile = useIsMobile();

  // 화면에서 선택한 날짜의 달이 바뀌면 팝오버 대상 월도 따라감
  useEffect(() => {
    setMonth(activeMonth);
    setFeedback(null);
  }, [activeMonth]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    if (isMobile) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isMobile]);

  const canToggle = access.isAdmin && !access.isPreviewing;
  const activeLocked = financeMonthLocks.some((l) => l.id === activeMonth);
  const lock = financeMonthLocks.find((l) => l.id === month) ?? null;
  const isLocked = Boolean(lock);
  const activeMonthNum = Number(activeMonth.slice(5, 7)) || 0;

  const monthStats = useMemo(() => {
    const inc = offerings.filter((o) => o.date.startsWith(month));
    const exp = expenses.filter((e) => e.date.startsWith(month));
    return { incomeCount: inc.length, expenseCount: exp.length };
  }, [offerings, expenses, month]);

  const toggle = () => {
    if (!canToggle) return;
    const label = formatMonthLabel(month);
    const ok = window.confirm(
      isLocked
        ? `${label} 확인 잠금(결재 완료)을 해제합니다.\n해제하면 이 달의 헌금·지출을 다시 추가·수정·삭제할 수 있습니다. 계속할까요?`
        : `${label} 재정(수입 ${monthStats.incomeCount}건 · 지출 ${monthStats.expenseCount}건)을 확인 잠금(결재 완료) 처리합니다.\n잠긴 달은 담임목사가 해제하기 전까지 추가·수정·삭제·휴지통 복구·일괄 입력이 모두 차단됩니다. 계속할까요?`
    );
    if (!ok) return;
    setFeedback(setFinanceMonthLock(month, !isLocked));
  };

  const lockedList = financeMonthLocks.slice(-6).reverse();

  const panelBody = (
    <>
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              월별 확인 잠금 (결재 완료)
            </div>

            <div className="flex items-center gap-2">
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value || getTodayISO().slice(0, 7));
                  setFeedback(null);
                }}
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-800 tabular-nums"
              />
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap ${
                  isLocked
                    ? "bg-amber-50 text-amber-900 border-amber-300"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                {isLocked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
                {isLocked ? "잠김" : "열림"}
              </span>
            </div>

            <p className="text-[11px] text-slate-500 tabular-nums">
              {formatMonthLabel(month)} · 수입 {monthStats.incomeCount}건 · 지출{" "}
              {monthStats.expenseCount}건
              {lock && ` · ${lock.lockedByName || "담임목사"} ${kstDateOf(lock.lockedAt)} 잠금`}
            </p>

            {canToggle ? (
              <button
                type="button"
                role="switch"
                aria-checked={isLocked}
                onClick={toggle}
                className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
              >
                확인 잠금(결재 완료)
                <span
                  className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
                    isLocked ? "bg-amber-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                      isLocked ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </span>
              </button>
            ) : (
              <p className="text-[11px] font-semibold text-slate-400">
                잠금·해제는 담임목사만 할 수 있습니다.
              </p>
            )}

            {lockedList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="font-semibold text-slate-500 mr-0.5">잠긴 달</span>
                {lockedList.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setMonth(l.id);
                      setFeedback(null);
                    }}
                    className="px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-bold tabular-nums"
                  >
                    {l.id}
                  </button>
                ))}
              </div>
            )}

            {feedback && (
              <p
                className={`text-[11px] font-semibold ${
                  feedback.ok ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {feedback.message}
              </p>
            )}
    </>
  );

  return (
    <div data-ro-ignore className="no-print flex items-center gap-1.5 shrink-0">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          title="월별 확인 잠금(결재 완료)"
          className={`h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border text-[13px] font-bold whitespace-nowrap tabular-nums transition-colors ${
            activeLocked
              ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
              : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
          }`}
        >
          {activeLocked ? (
            <Lock className="w-3.5 h-3.5 text-amber-700" />
          ) : (
            <LockOpen className="w-3.5 h-3.5 text-teal-700" />
          )}
          {activeMonthNum}월 {activeLocked ? "잠김" : "열림"}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && !isMobile && (
          <div
            ref={panelRef}
            role="dialog"
            aria-label="월별 확인 잠금"
            className="absolute right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 top-[calc(100%+6px)] z-40 w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-300 bg-white shadow-xl p-3.5 space-y-3"
          >
            {panelBody}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setShowAudit(true)}
        className="h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-slate-700 whitespace-nowrap"
      >
        <History className="w-3.5 h-3.5 text-teal-700" />
        변경 이력
      </button>

      {open &&
        isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 px-4 py-6"
            role="presentation"
          >
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="월별 확인 잠금"
              className="relative w-full max-w-[340px] max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-2xl p-4 space-y-3"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="absolute right-2.5 top-2.5 w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
              {panelBody}
            </div>
          </div>,
          document.body
        )}

      {showAudit && <FinanceAuditLogModal onClose={() => setShowAudit(false)} />}
    </div>
  );
}
