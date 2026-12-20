"use client";

import { useSyncExternalStore } from "react";
import { getTodayISO } from "@/lib/mock-store";

/**
 * 재정 관리 화면에서 "지금 보고 있는 달(YYYY-MM)" 공유 상태.
 * 수입 입력(선택 주일)·지출 입력(선택 주간)이 값을 올리고,
 * 상단 헤더의 월 잠금 버튼이 그 달을 기본으로 보여 줍니다.
 */
let activeMonth: string | null = null;
const listeners = new Set<() => void>();

export function setFinanceActiveMonth(month: string): void {
  if (!/^\d{4}-\d{2}$/.test(month) || month === activeMonth) return;
  activeMonth = month;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFinanceActiveMonth(): string {
  return useSyncExternalStore(
    subscribe,
    () => activeMonth ?? getTodayISO().slice(0, 7),
    () => activeMonth ?? getTodayISO().slice(0, 7)
  );
}
