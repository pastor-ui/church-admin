/**
 * 연도별 예산 보관
 *
 * - 항목마다 들고 있는 `annualBudget` = "현재 예산 연도(settings.budgetYear)"의 예산 (기존 동작 그대로)
 * - 그 밖의 연도 예산은 `settings.budgetsByYear["YYYY"]`에 항목 ID별 금액으로 보관
 * - 결산표·재정 현황·주계표는 보고서 연도에 맞는 예산을 `getYearBudget`으로 가져옴
 *
 * 연도별 예산 결정 규칙
 *  1) 현재 예산 연도         → 항목의 annualBudget (숨김 항목도 편성된 금액 그대로 — 4-2.41, 모든 화면 예산 합계 일치)
 *  2) 보관된 연도            → budgetsByYear[연도] 값 (그해에 쓰던 항목이면 지금 숨김이어도 그대로)
 *  3) 현재 예산 연도 이후인데
 *     아직 편성 안 된 연도    → 현재 예산을 이어서 사용(이월 · 숨김 항목은 새해에 쓰지 않으므로 0, `getEffectiveBudget`)
 *  4) 그 밖의 과거 연도       → 예산 기록 없음(0)
 */
import { getEffectiveBudget } from "./account-structure";
import type {
  ChurchSettings,
  ExpenseCategoryItem,
  OfferingCategoryItem,
} from "./types";

export type BudgetKind = "offering" | "expense";

export interface YearBudgetSnapshot {
  offering: Record<string, number>;
  expense: Record<string, number>;
  updatedAt?: string;
}

export type BudgetSource = "current" | "saved" | "carryover" | "none";

/** budgetYear 필드가 없던 기존(2026년에 만든) 저장소의 예산 연도 */
export const LEGACY_BUDGET_YEAR = 2026;

type BudgetSettings = Pick<
  ChurchSettings,
  "offeringCategories" | "expenseCategories" | "budgetYear" | "budgetsByYear"
>;

type BudgetCat = { id: string; annualBudget?: number; isHidden?: boolean };

export function isValidBudgetYear(y: unknown): y is number {
  return (
    typeof y === "number" && Number.isInteger(y) && y >= 1990 && y <= 2100
  );
}

export function getBudgetYear(settings: Pick<ChurchSettings, "budgetYear">): number {
  return isValidBudgetYear(settings.budgetYear)
    ? settings.budgetYear
    : LEGACY_BUDGET_YEAR;
}

function getSnapshot(
  settings: Pick<ChurchSettings, "budgetsByYear">,
  year: number
): YearBudgetSnapshot | undefined {
  return settings.budgetsByYear?.[String(year)];
}

export function getBudgetSource(settings: BudgetSettings, year: number): BudgetSource {
  const current = getBudgetYear(settings);
  if (year === current) return "current";
  if (getSnapshot(settings, year)) return "saved";
  if (year > current) return "carryover";
  return "none";
}

/** 특정 연도의 항목 예산 */
export function getYearBudget(
  settings: BudgetSettings,
  kind: BudgetKind,
  cat: BudgetCat | undefined | null,
  year: number
): number {
  if (!cat) return 0;
  const source = getBudgetSource(settings, year);
  if (source === "current") return cat.annualBudget ?? 0;
  if (source === "carryover") return getEffectiveBudget(cat);
  if (source === "saved") {
    const v = getSnapshot(settings, year)?.[kind]?.[cat.id];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  }
  return 0;
}

/** 특정 연도의 전체 항목 예산표 (ID → 금액) */
export function getYearBudgetMap(
  settings: BudgetSettings,
  kind: BudgetKind,
  year: number
): Record<string, number> {
  const cats: BudgetCat[] =
    kind === "offering" ? settings.offeringCategories : settings.expenseCategories;
  const map: Record<string, number> = {};
  for (const c of cats) map[c.id] = getYearBudget(settings, kind, c, year);
  // 보관된 연도에만 있는(지금은 삭제된) 항목 ID도 보존
  const snap = getSnapshot(settings, year)?.[kind];
  if (snap && getBudgetSource(settings, year) === "saved") {
    for (const [id, v] of Object.entries(snap)) {
      if (!(id in map)) map[id] = v;
    }
  }
  return map;
}

export function sumYearBudget(
  settings: BudgetSettings,
  kind: BudgetKind,
  cats: BudgetCat[],
  year: number
): number {
  return cats.reduce((s, c) => s + getYearBudget(settings, kind, c, year), 0);
}

export function getBudgetSourceLabel(
  settings: BudgetSettings,
  year: number
): string {
  const source = getBudgetSource(settings, year);
  const current = getBudgetYear(settings);
  switch (source) {
    case "current":
      return `${year}년 예산 (현재 예산 연도)`;
    case "saved":
      return `${year}년 예산 (연도별 보관본)`;
    case "carryover":
      return `${year}년 예산 미편성 · ${current}년 예산을 이어서 표시`;
    default:
      return `${year}년 예산 기록 없음`;
  }
}

function sanitizeAmountMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = typeof v === "number" ? v : Number(v);
    if (id && Number.isFinite(n)) out[id] = Math.round(n);
  }
  return out;
}

/** 저장소 정규화: 잘못된 값 제거, 현재 예산 연도 키는 항목 annualBudget이 기준이므로 제외 */
export function normalizeBudgetsByYear(
  raw: unknown,
  budgetYear: number
): Record<string, YearBudgetSnapshot> {
  const out: Record<string, YearBudgetSnapshot> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, snap] of Object.entries(raw as Record<string, unknown>)) {
    const y = Number(key);
    if (!isValidBudgetYear(y) || y === budgetYear) continue;
    if (!snap || typeof snap !== "object") continue;
    const s = snap as Record<string, unknown>;
    out[String(y)] = {
      offering: sanitizeAmountMap(s.offering),
      expense: sanitizeAmountMap(s.expense),
      ...(typeof s.updatedAt === "string" ? { updatedAt: s.updatedAt } : {}),
    };
  }
  return out;
}

/** 현재 예산 연도를 보관본으로 넘길 때의 항목별 예산 — 지금 숨김인 항목도 그해 실제 편성액 그대로 보관 */
function archiveMap(cats: BudgetCat[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const c of cats) map[c.id] = c.annualBudget ?? 0;
  return map;
}

/**
 * 특정 연도 예산을 쓴다 (항목 일부만 넘겨도 됨).
 *  - 현재 예산 연도 → 항목 annualBudget 수정 (기존 동작)
 *  - 과거 연도      → budgetsByYear[연도]에 보관
 *  - 미래 연도      → 현재 예산을 budgetsByYear[현재 연도]로 보관한 뒤 그 연도를 새 현재 예산 연도로 전환
 *                     (그 연도 보관본이 있으면 그것을, 없으면 현재 예산을 이어받아 시작)
 */
export function writeYearBudgets<
  S extends BudgetSettings & {
    offeringCategories: OfferingCategoryItem[];
    expenseCategories: ExpenseCategoryItem[];
  }
>(
  settings: S,
  year: number,
  patch: { offering?: Record<string, number>; expense?: Record<string, number> },
  nowISO: string = new Date().toISOString()
): S {
  if (!isValidBudgetYear(year)) return settings;
  const current = getBudgetYear(settings);
  const offPatch = patch.offering ?? {};
  const expPatch = patch.expense ?? {};
  const byYear: Record<string, YearBudgetSnapshot> = {
    ...(settings.budgetsByYear ?? {}),
  };

  if (year === current) {
    return {
      ...settings,
      offeringCategories: settings.offeringCategories.map((c) =>
        c.id in offPatch ? { ...c, annualBudget: offPatch[c.id] } : c
      ),
      expenseCategories: settings.expenseCategories.map((c) =>
        c.id in expPatch ? { ...c, annualBudget: expPatch[c.id] } : c
      ),
    };
  }

  if (year < current) {
    const prev = byYear[String(year)] ?? { offering: {}, expense: {} };
    byYear[String(year)] = {
      offering: { ...prev.offering, ...offPatch },
      expense: { ...prev.expense, ...expPatch },
      updatedAt: nowISO,
    };
    return { ...settings, budgetsByYear: byYear };
  }

  // year > current : 현재 예산 보관 후 새 예산 연도로 전환
  byYear[String(current)] = {
    offering: archiveMap(settings.offeringCategories),
    expense: archiveMap(settings.expenseCategories),
    updatedAt: nowISO,
  };
  const target = byYear[String(year)];
  delete byYear[String(year)];
  const pick = (
    c: BudgetCat,
    kind: BudgetKind,
    p: Record<string, number>
  ): number | undefined => {
    if (c.id in p) return p[c.id];
    if (target) return target[kind][c.id] ?? 0;
    if (c.isHidden) return 0; // 숨김 항목의 지난 예산은 새 연도로 넘기지 않음 (위 보관본에만 남김)
    return c.annualBudget; // 편성 전 연도 → 현재 예산 이어받기
  };
  return {
    ...settings,
    budgetYear: year,
    budgetsByYear: byYear,
    offeringCategories: settings.offeringCategories.map((c) => ({
      ...c,
      annualBudget: pick(c, "offering", offPatch),
    })),
    expenseCategories: settings.expenseCategories.map((c) => ({
      ...c,
      annualBudget: pick(c, "expense", expPatch),
    })),
  };
}

/** 연도 선택 목록: 데이터가 있는 연도 + 예산 보관 연도 + 올해 앞뒤 1년 (최신 연도 먼저) */
export function collectBudgetYears(
  settings: BudgetSettings,
  dates: Iterable<string> = [],
  today: Date = new Date()
): number[] {
  const set = new Set<number>();
  const thisYear = today.getFullYear();
  set.add(thisYear - 1);
  set.add(thisYear);
  set.add(thisYear + 1);
  set.add(getBudgetYear(settings));
  for (const key of Object.keys(settings.budgetsByYear ?? {})) {
    const y = Number(key);
    if (isValidBudgetYear(y)) set.add(y);
  }
  for (const d of dates) {
    const y = Number(String(d).slice(0, 4));
    if (isValidBudgetYear(y)) set.add(y);
  }
  return Array.from(set).sort((a, b) => b - a);
}
