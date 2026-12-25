import {
  getYearBudget,
  sumYearBudget,
  type BudgetKind,
} from "@/modules/settings/year-budgets";
import type { ChurchSettings } from "@/modules/settings/types";

/**
 * 상세 내역 검색의 `예산 대비` 요약 계산
 *
 *  - 고른 기간이나 검색어와 관계없이 그해 1월 1일부터 적힌 금액 전체를 1년 예산과 비교합니다.
 *    (한 달 지출이나 검색된 일부만 1년 예산과 비교하면 남은 예산이 많아 보이기 때문)
 *  - 통장을 가리지 않고 적은 날짜로 세므로 연간 결산·예산 비교표의 누계와 같습니다.
 *  - 많이 넘친 것부터 놓고, 넘치지 않은 것은 교회 설정의 항목 순서대로 둡니다.
 */

export interface LedgerBudgetRecord {
  date: string;
  kind: "income" | "expense";
  categoryKey: string; // "off:<항목 ID>" | "exp:<항목 ID>"
  groupName: string;
  categoryName: string;
  amount: number;
}

export interface LedgerBudgetRow {
  key: string;
  label: string;
  isHidden: boolean;
  budget: number;
  actual: number;
  /** 대분류 줄: 예산을 넘긴 중분류 수 */
  overCount: number;
  /** 누르면 고를 분류 (교회 설정에 없는 옛 항목은 없음) */
  filterKey?: string;
}

export interface LedgerBudget {
  kind: "income" | "expense";
  year: number;
  /** 그해 예산을 하나도 입력하지 않아 비교할 수 없음 */
  isBudgetMissing: boolean;
  total: LedgerBudgetRow | null;
  rows: LedgerBudgetRow[];
}

type LedgerBudgetSettings = Pick<
  ChurchSettings,
  "offeringCategories" | "expenseCategories" | "budgetYear" | "budgetsByYear"
>;

interface LedgerBudgetInput {
  settings: LedgerBudgetSettings;
  year: number;
  /** 전체 원장 */
  records: LedgerBudgetRecord[];
  /** 지금 화면 목록에 나온 내역 */
  foundRecords: LedgerBudgetRecord[];
  kindFilter: "all" | "income" | "expense";
  /** "all" | "off:<ID>" | "exp:<ID>" | "expgrp:<대분류>" */
  categoryFilter: string;
  hasKeyword: boolean;
}

const EXPENSE_GROUP_PREFIX = "expgrp:";

/** 예산을 넘긴 금액 (예산 없이 쓴 돈은 전액) */
export function getOverAmount(row: { budget: number; actual: number }): number {
  return Math.max(0, row.actual - Math.max(0, row.budget));
}

/** 비교할 것이 없으면 null (수입·지출을 함께 볼 때, 헌금자 이름으로 찾았을 때 등) */
export function buildLedgerBudget(input: LedgerBudgetInput): LedgerBudget | null {
  const { settings, year, kindFilter, categoryFilter, hasKeyword } = input;
  const isAllCategories = categoryFilter === "all";
  const yearRecords = input.records.filter(
    (r) => Number(r.date.slice(0, 4)) === year
  );

  const wrap = (
    kind: "income" | "expense",
    total: LedgerBudgetRow | null,
    rows: LedgerBudgetRow[]
  ): LedgerBudget => {
    const budgetKind: BudgetKind = kind === "income" ? "offering" : "expense";
    const cats =
      kind === "income" ? settings.offeringCategories : settings.expenseCategories;
    return {
      kind,
      year,
      isBudgetMissing: sumYearBudget(settings, budgetKind, cats, year) <= 0,
      total,
      rows,
    };
  };

  // 수입: 항목 하나를 골랐거나 `수입 전체`일 때 한 줄만
  if (categoryFilter.startsWith("off:") || (isAllCategories && kindFilter === "income")) {
    if (isAllCategories && hasKeyword) return null;
    const cats = settings.offeringCategories.filter(
      (c) => isAllCategories || categoryFilter === `off:${c.id}`
    );
    if (cats.length === 0) return null;
    const actual = yearRecords
      .filter(
        (r) =>
          r.kind === "income" && (isAllCategories || r.categoryKey === categoryFilter)
      )
      .reduce((s, r) => s + r.amount, 0);
    return wrap("income", null, [
      {
        key: categoryFilter,
        label: isAllCategories ? "수입 전체" : cats[0].name,
        isHidden: !isAllCategories && Boolean(cats[0].isHidden),
        budget: sumYearBudget(settings, "offering", cats, year),
        actual,
        overCount: 0,
      },
    ]);
  }

  if (isAllCategories && kindFilter === "all" && !hasKeyword) return null;

  // 지출: 중분류별 예산과 쓴 금액 (교회 설정에 없는 옛 항목은 뒤에 이어 붙임)
  const items = new Map<string, LedgerBudgetRow & { groupName: string }>();
  for (const c of settings.expenseCategories) {
    const key = `exp:${c.id}`;
    items.set(key, {
      key,
      label: c.name,
      groupName: c.groupName,
      isHidden: Boolean(c.isHidden),
      budget: getYearBudget(settings, "expense", c, year),
      actual: 0,
      overCount: 0,
      filterKey: key,
    });
  }
  for (const r of [...yearRecords, ...input.foundRecords]) {
    if (r.kind !== "expense" || items.has(r.categoryKey)) continue;
    items.set(r.categoryKey, {
      key: r.categoryKey,
      label: r.categoryName,
      groupName: r.groupName,
      isHidden: true,
      budget: 0,
      actual: 0,
      overCount: 0,
    });
  }
  for (const r of yearRecords) {
    const item = r.kind === "expense" ? items.get(r.categoryKey) : undefined;
    if (item) item.actual += r.amount;
  }
  const allItems = Array.from(items.values());
  const hasFigures = (row: LedgerBudgetRow) => row.budget !== 0 || row.actual !== 0;
  const overFirst = <T extends LedgerBudgetRow>(rows: T[]) =>
    [...rows].sort(
      (a, b) => getOverAmount(b) - getOverAmount(a) || b.overCount - a.overCount
    );
  const withPath = (row: (typeof allItems)[number]): LedgerBudgetRow => ({
    ...row,
    label: `${row.groupName} > ${row.label}`,
  });
  const sumRows = (
    label: string,
    rows: LedgerBudgetRow[],
    filterKey?: string
  ): LedgerBudgetRow => ({
    key: filterKey ?? "total",
    label,
    isHidden: false,
    budget: rows.reduce((s, r) => s + r.budget, 0),
    actual: rows.reduce((s, r) => s + r.actual, 0),
    overCount: rows.filter((r) => getOverAmount(r) > 0).length,
    filterKey,
  });

  if (categoryFilter.startsWith("exp:")) {
    const item = items.get(categoryFilter);
    return item
      ? wrap("expense", null, [{ ...withPath(item), filterKey: undefined }])
      : null;
  }

  if (categoryFilter.startsWith(EXPENSE_GROUP_PREFIX)) {
    const groupName = categoryFilter.slice(EXPENSE_GROUP_PREFIX.length);
    const rows = allItems.filter((r) => r.groupName === groupName);
    return wrap(
      "expense",
      sumRows(`${groupName} 합계`, rows),
      overFirst(rows.filter(hasFigures))
    );
  }

  if (hasKeyword) {
    const foundKeys = new Set(
      input.foundRecords.filter((r) => r.kind === "expense").map((r) => r.categoryKey)
    );
    if (foundKeys.size === 0) return null;
    return wrap(
      "expense",
      null,
      overFirst(allItems.filter((r) => foundKeys.has(r.key))).map(withPath)
    );
  }

  // 지출 전체: 대분류별
  const groupNames = Array.from(new Set(allItems.map((r) => r.groupName)));
  const settingGroups = new Set(settings.expenseCategories.map((c) => c.groupName));
  const groupRows = groupNames.map((groupName) => ({
    ...sumRows(
      groupName,
      allItems.filter((r) => r.groupName === groupName),
      `${EXPENSE_GROUP_PREFIX}${groupName}`
    ),
    ...(settingGroups.has(groupName) ? {} : { filterKey: undefined }),
  }));
  return wrap(
    "expense",
    sumRows("지출 전체", allItems),
    overFirst(groupRows.filter(hasFigures))
  );
}
