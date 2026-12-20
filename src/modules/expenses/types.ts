import type { ExpenseTaxType } from "@/modules/settings/types";

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  categoryId: string;
  groupName: string; // 대분류
  categoryName: string; // 중분류 항목
  taxType: ExpenseTaxType;
  accountId: string;
  amount: number;
  memo: string; // 소항목 / 내용
  receiptImageDataUrl?: string;
  receiptFileName?: string;
  reportHighlight?: boolean;
  createdAt: string;
}

export interface DeletedExpenseRecord {
  record: ExpenseRecord;
  deletedAt: string;
  reason: string;
}

/** 고정 지출 주기: 매주 / 매월 N주 / 지정 월(분기 등) N주 */
export type RecurringExpenseCycle = "weekly" | "monthly" | "months";

export interface RecurringExpenseTemplate {
  id: string;
  title: string; // 표시 이름 (예전 템플릿 호환 — 새 템플릿은 `중분류 · 소항목`)
  dayOfMonth: number; // 1~28 (예전 템플릿 호환: cycle이 없으면 이 날짜로 매월 N주를 추정)
  categoryId: string;
  accountId: string;
  amount: number;
  memo: string; // 소항목 / 표시 메모 (비우면 중분류 단독 저장)
  cycle?: RecurringExpenseCycle; // 없으면 monthly
  weekOfMonth?: number; // 1~4, 5 = 마지막 주 (그 달 N번째 주일 기준)
  months?: number[]; // cycle === "months"일 때 대상 월 (1~12)
  isActive?: boolean; // false면 불러오기 목록에서 제외 (기본 활성)
  updatedAt?: string;
}
