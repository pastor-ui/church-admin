import { getChurchWeek, type WeekBasis } from "@/lib/church-week";

interface DatedAmount {
  date: string;
  amount: number;
}

interface WeekTotals {
  income: number;
  expense: number;
}

export interface WeekBasisChangeRow {
  sundayISO: string;
  before: WeekTotals & { shortRange: string };
  after: WeekTotals & { shortRange: string };
}

/**
 * 재정 주간 기준을 바꾸면 달라지는 내용 (저장 전 확인창용 — 자료는 바꾸지 않음)
 *  - movedCount: 다른 주간으로 옮겨 묶이는 내역 수 (월~토에 적은 내역)
 *  - rows: 수입이나 지출 합계가 달라지는 주간, 최신순
 */
export function previewWeekBasisChange(
  offerings: DatedAmount[],
  expenses: DatedAmount[],
  from: WeekBasis,
  to: WeekBasis
): { movedCount: number; rows: WeekBasisChangeRow[] } {
  const totals = { [from]: new Map(), [to]: new Map() } as Record<
    WeekBasis,
    Map<string, WeekTotals>
  >;
  const add = (basis: WeekBasis, sunday: string, kind: keyof WeekTotals, amount: number) => {
    const cur = totals[basis].get(sunday) ?? { income: 0, expense: 0 };
    cur[kind] += amount;
    totals[basis].set(sunday, cur);
  };

  let movedCount = 0;
  const collect = (records: DatedAmount[], kind: keyof WeekTotals) => {
    for (const r of records) {
      const before = getChurchWeek(r.date, from).sundayISO;
      const after = getChurchWeek(r.date, to).sundayISO;
      if (before !== after) movedCount += 1;
      add(from, before, kind, r.amount);
      add(to, after, kind, r.amount);
    }
  };
  collect(offerings, "income");
  collect(expenses, "expense");

  const none: WeekTotals = { income: 0, expense: 0 };
  const rows = Array.from(new Set([...totals[from].keys(), ...totals[to].keys()]))
    .sort((a, b) => b.localeCompare(a))
    .map((sundayISO) => ({
      sundayISO,
      before: {
        ...(totals[from].get(sundayISO) ?? none),
        shortRange: getChurchWeek(sundayISO, from).shortRange,
      },
      after: {
        ...(totals[to].get(sundayISO) ?? none),
        shortRange: getChurchWeek(sundayISO, to).shortRange,
      },
    }))
    .filter((r) => r.before.income !== r.after.income || r.before.expense !== r.after.expense);

  return { movedCount, rows };
}
