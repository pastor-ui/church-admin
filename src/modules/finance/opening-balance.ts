/**
 * 연도별 연초 확정 이월금 (주통장) — 4-2.9단계
 *
 * 기본 동작: 통장 기초잔액(initialBalance) + 그 이후 모든 수입·지출 = 잔액 (전년도 말 잔액이 다음 해로 자동 이월)
 * 확정 이월금: settings.yearlyOpeningBalances["YYYY"] 에 그해 1월 1일 시작 잔액을 직접 확정해 두면,
 *   그해(및 다음 확정 연도 전까지의 이후 연도) 잔액은 "확정 이월금 + 그해 1/1 이후 수입·지출"로만 계산하고
 *   그 이전 연도 장부의 오차는 끌어오지 않는다.
 *   확정값이 없는 연도는 가장 가까운 이전 확정 연도(없으면 기초잔액)에서 자동 이월된다.
 */

export type YearlyOpeningBalances = Record<string, number>;

interface FlowRecord {
  date: string; // YYYY-MM-DD
  amount: number;
  accountId: string;
}

export function isValidOpeningYear(y: unknown): y is number {
  return typeof y === "number" && Number.isInteger(y) && y >= 1990 && y <= 2100;
}

/** 저장값 정규화: 잘못된 연도·금액 제거, 정수(원) 반올림 */
export function normalizeYearlyOpeningBalances(raw: unknown): YearlyOpeningBalances {
  const out: YearlyOpeningBalances = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    const y = Number(key);
    const n = typeof v === "number" ? v : Number(v);
    if (!isValidOpeningYear(y) || typeof v === "boolean" || v === null || v === "" || !Number.isFinite(n)) {
      continue;
    }
    out[String(y)] = Math.round(n);
  }
  return out;
}

/** 확정된 연도 목록 (오름차순) */
export function getConfirmedOpeningYears(map: YearlyOpeningBalances | undefined): number[] {
  return Object.keys(map ?? {})
    .map(Number)
    .filter(isValidOpeningYear)
    .sort((a, b) => a - b);
}

/** limitISO 시점까지 시작된 가장 최근 확정 연도 (그해 1/1 <= limitISO) */
export function findOpeningAnchor(
  map: YearlyOpeningBalances | undefined,
  limitISO: string
): { year: number; amount: number } | null {
  const years = getConfirmedOpeningYears(map);
  let found: { year: number; amount: number } | null = null;
  for (const y of years) {
    if (`${y}-01-01` <= limitISO) found = { year: y, amount: map![String(y)] };
  }
  return found;
}

const FAR_FUTURE = "9999-12-31";

/**
 * 운영 잔액 계산
 *  - incomeBefore / expenseBefore : 이 날짜 '전'까지의 수입·지출만 반영 (미지정 = 전체)
 *  - anchorLimit : 이 날짜까지 시작된 확정 이월금만 기준점으로 사용 (미지정 = incomeBefore)
 *  - include : 잔액에 포함할 통장 판정 (예: 건축기금 통장 제외)
 */
export function computeOperatingBalance(args: {
  initialBalance: number;
  yearlyOpeningBalances?: YearlyOpeningBalances;
  offerings: FlowRecord[];
  expenses: FlowRecord[];
  include: (accountId: string) => boolean;
  incomeBefore?: string;
  expenseBefore?: string;
  anchorLimit?: string;
}): { balance: number; anchorYear: number | null } {
  const incomeBefore = args.incomeBefore ?? FAR_FUTURE;
  const expenseBefore = args.expenseBefore ?? incomeBefore;
  const anchor = findOpeningAnchor(
    args.yearlyOpeningBalances,
    args.anchorLimit ?? (incomeBefore === FAR_FUTURE ? FAR_FUTURE : incomeBefore)
  );

  // 기준점(start) ~ 마감(cutoff) 사이의 부호 있는 합: start <= d < cutoff 는 +, cutoff <= d < start 는 −
  const signedSum = (list: FlowRecord[], start: string | null, cutoff: string) => {
    let s = 0;
    for (const r of list) {
      if (!args.include(r.accountId)) continue;
      if (start === null) {
        if (r.date < cutoff) s += r.amount;
      } else if (r.date >= start && r.date < cutoff) {
        s += r.amount;
      } else if (r.date >= cutoff && r.date < start) {
        s -= r.amount;
      }
    }
    return s;
  };

  if (anchor) {
    const start = `${anchor.year}-01-01`;
    return {
      balance:
        anchor.amount +
        signedSum(args.offerings, start, incomeBefore) -
        signedSum(args.expenses, start, expenseBefore),
      anchorYear: anchor.year,
    };
  }
  return {
    balance:
      args.initialBalance +
      signedSum(args.offerings, null, incomeBefore) -
      signedSum(args.expenses, null, expenseBefore),
    anchorYear: null,
  };
}

/** 확정값을 쓰지 않았을 때 해당 연도 1월 1일의 자동 이월 계산값 (그 이전 확정 연도 또는 기초잔액 기준) */
export function computeAutoOpeningForYear(args: {
  year: number;
  initialBalance: number;
  yearlyOpeningBalances?: YearlyOpeningBalances;
  offerings: FlowRecord[];
  expenses: FlowRecord[];
  include: (accountId: string) => boolean;
}): number {
  const start = `${args.year}-01-01`;
  return computeOperatingBalance({
    ...args,
    incomeBefore: start,
    expenseBefore: start,
    anchorLimit: `${args.year - 1}-12-31`,
  }).balance;
}

export function todayISOForBalance(): string {
  return kstTodayISO();
}
import { kstTodayISO } from "@/lib/church-week";
