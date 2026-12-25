import {
  computeOperatingBalance,
  type YearlyOpeningBalances,
} from "@/modules/finance/opening-balance";
import { getExpenseSubItem } from "@/modules/expenses/memo";
import type { ExpenseRecord } from "@/modules/expenses/types";
import type { OfferingRecord } from "@/modules/offerings/types";

/**
 * 일계표 계산 — 하루치 `전일 이월금 + 수입 - 지출 = 금일 잔액`
 *
 *  - 주계표와 같은 자료를 같은 방법으로 셉니다. 별도 적립 통장(건축기금)은 빼고, 날짜는 전표에 적힌 날짜 그대로입니다.
 *    그래서 한 주간의 일계표 수입·지출을 모두 더하면 그 주 주계표의 금주 수입·지출과 같습니다.
 *  - 주간 기준(월~주일 등)은 쓰지 않습니다. 주간 기준이 바뀌어도 일계표는 달라지지 않습니다.
 *  - 이월금 기준점은 그날까지 시작된 연초 확정 이월금입니다. 12월 31일은 그해 결산의 마지막 날로,
 *    1월 1일은 새해 확정 이월금(있으면)에서 시작하는 첫날로 계산합니다.
 */

export interface DailyIncomeRow {
  id: string;
  name: string;
  count: number;
  sanctuary: number;
  account: number;
  total: number;
}

export interface DailyExpenseRow {
  id: string;
  categoryName: string;
  detail: string;
  amount: number;
}

export interface DailyLedger {
  openingBalance: number;
  incomeRows: DailyIncomeRow[];
  incomeCount: number;
  sanctuaryTotal: number;
  accountTotal: number;
  income: number;
  expenseRows: DailyExpenseRow[];
  expense: number;
  net: number;
  closingBalance: number;
}

interface DailyLedgerInput {
  dateISO: string;
  offerings: OfferingRecord[];
  expenses: ExpenseRecord[];
  offeringCategories: { id: string; name: string }[];
  expenseCategories: { id: string; name: string; groupName: string }[];
  initialBalance: number;
  yearlyOpeningBalances?: YearlyOpeningBalances;
  /** 별도 적립 통장(건축기금) — 주계표처럼 계산에서 뺌 */
  buildingFundAccountId?: string;
}

export function buildDailyLedger(input: DailyLedgerInput): DailyLedger {
  const { dateISO } = input;
  const include = (accountId: string) => accountId !== input.buildingFundAccountId;

  const openingBalance = computeOperatingBalance({
    initialBalance: input.initialBalance,
    yearlyOpeningBalances: input.yearlyOpeningBalances,
    offerings: input.offerings,
    expenses: input.expenses,
    include,
    incomeBefore: dateISO,
    expenseBefore: dateISO,
    anchorLimit: dateISO,
  }).balance;

  // 수입: 항목별 합계 (항목 순서는 교회 설정 순, 지워진 항목은 맨 뒤)
  const offeringOrder = new Map(input.offeringCategories.map((c, i) => [c.id, i]));
  const incomeMap = new Map<string, DailyIncomeRow>();
  for (const o of input.offerings) {
    if (o.date !== dateISO || !include(o.accountId)) continue;
    const order = offeringOrder.get(o.categoryId);
    const row = incomeMap.get(o.categoryId) ?? {
      id: o.categoryId,
      name:
        order === undefined
          ? o.categoryName?.trim() || "(구) 기타헌금"
          : input.offeringCategories[order].name,
      count: 0,
      sanctuary: 0,
      account: 0,
      total: 0,
    };
    row.count += 1;
    if (o.method === "계좌") row.account += o.amount;
    else row.sanctuary += o.amount;
    row.total += o.amount;
    incomeMap.set(o.categoryId, row);
  }
  const rank = (order: Map<string, number>, id: string) => order.get(id) ?? order.size;
  const incomeRows = Array.from(incomeMap.values()).sort(
    (a, b) => rank(offeringOrder, a.id) - rank(offeringOrder, b.id)
  );

  // 지출: 한 건씩 (주계표의 대분류·중분류 순서대로)
  const groupNames = Array.from(new Set(input.expenseCategories.map((c) => c.groupName)));
  const expenseOrder = new Map(
    groupNames
      .flatMap((g) => input.expenseCategories.filter((c) => c.groupName === g))
      .map((c, i) => [c.id, i])
  );
  const expenseNames = new Map(input.expenseCategories.map((c) => [c.id, c.name]));
  const expenseRows = input.expenses
    .filter((e) => e.date === dateISO && include(e.accountId))
    .sort((a, b) => rank(expenseOrder, a.categoryId) - rank(expenseOrder, b.categoryId))
    .map((e) => ({
      id: e.id,
      categoryName: expenseNames.get(e.categoryId) ?? (e.categoryName || "(구) 기타지출"),
      detail: getExpenseSubItem(e),
      amount: e.amount,
    }));

  const income = incomeRows.reduce((s, r) => s + r.total, 0);
  const expense = expenseRows.reduce((s, r) => s + r.amount, 0);
  return {
    openingBalance,
    incomeRows,
    incomeCount: incomeRows.reduce((s, r) => s + r.count, 0),
    sanctuaryTotal: incomeRows.reduce((s, r) => s + r.sanctuary, 0),
    accountTotal: incomeRows.reduce((s, r) => s + r.account, 0),
    income,
    expenseRows,
    expense,
    net: income - expense,
    closingBalance: openingBalance + income - expense,
  };
}

/** 수입이나 지출이 적힌 날짜 (최신순) — 날짜 단추와 처음 보여 줄 날에 씀 */
export function datesWithEntries(
  offerings: OfferingRecord[],
  expenses: ExpenseRecord[],
  todayISO: string
): string[] {
  const set = new Set<string>();
  for (const r of [...offerings, ...expenses]) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= todayISO) set.add(r.date);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
