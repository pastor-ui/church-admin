/**
 * 주기별 고정 지출 템플릿
 *
 *  - weekly  : 매주
 *  - monthly : 매월 N주 (1~4주, 5 = 마지막 주)
 *  - months  : 지정 월(분기 3·6·9·12월 등) N주
 *
 * 주차 = 교회 주간(월요일~주일) 기준: 그 달의 N번째 주일로 끝나는 주.
 * 저장은 기존 `recurring_expense_templates`(JSON 행) 컬렉션 그대로 — 예전 템플릿(dayOfMonth만 있음)은
 * 불러올 때 `매월 N주`로 자동 해석(normalizeRecurringTemplate)하고, 수정할 때만 새 필드로 다시 저장됨.
 */
import type {
  ExpenseRecord,
  RecurringExpenseCycle,
  RecurringExpenseTemplate,
} from "./types";
import { getExpenseSubItem, normalizeExpenseText, sanitizeExpenseMemo } from "./memo";

export const RECURRING_LAST_WEEK = 5;
export const QUARTER_MONTHS = [3, 6, 9, 12];

export const RECURRING_CYCLE_LABELS: Record<RecurringExpenseCycle, string> = {
  weekly: "매주",
  monthly: "매월",
  months: "분기 · 지정 월",
};

export const WEEK_OF_MONTH_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: "1주" },
  { value: 2, label: "2주" },
  { value: 3, label: "3주" },
  { value: 4, label: "4주" },
  { value: RECURRING_LAST_WEEK, label: "마지막 주" },
];

function clampWeek(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return v > RECURRING_LAST_WEEK ? RECURRING_LAST_WEEK : v;
}

/** 불러오기·백업 복원 시 템플릿 정규화 (예전 dayOfMonth 템플릿 → 매월 N주, 사용 여부 기본 활성) */
export function normalizeRecurringTemplate(
  t: RecurringExpenseTemplate
): RecurringExpenseTemplate {
  const day = Math.max(1, Math.min(31, Math.round(Number(t.dayOfMonth) || 1)));
  const cycle: RecurringExpenseCycle =
    t.cycle === "weekly" || t.cycle === "months" ? t.cycle : "monthly";
  const months = Array.from(
    new Set(
      (Array.isArray(t.months) ? t.months : [])
        .map((m) => Math.round(Number(m)))
        .filter((m) => m >= 1 && m <= 12)
    )
  ).sort((a, b) => a - b);
  const out: RecurringExpenseTemplate = {
    ...t,
    title: typeof t.title === "string" ? t.title : "",
    memo: typeof t.memo === "string" ? t.memo : "",
    amount: Math.max(0, Math.round(Number(t.amount) || 0)),
    dayOfMonth: Math.min(28, day),
    cycle,
    weekOfMonth:
      t.weekOfMonth !== undefined
        ? clampWeek(t.weekOfMonth)
        : Math.min(4, Math.ceil(day / 7)),
    isActive: t.isActive !== false,
  };
  if (cycle === "months") out.months = months.length ? months : [...QUARTER_MONTHS];
  else if (months.length) out.months = months;
  else delete out.months;
  return out;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export interface SundayWeekInfo {
  sundayISO: string;
  yearMonth: string; // YYYY-MM (주일 기준)
  month: number; // 1~12
  week: number; // 그 달의 N번째 주일
  isLast: boolean; // 그 달 마지막 주일
}

export function getSundayWeekInfo(sundayISO: string): SundayWeekInfo {
  const day = Number(sundayISO.slice(8, 10)) || 1;
  const yearMonth = sundayISO.slice(0, 7);
  return {
    sundayISO,
    yearMonth,
    month: Number(sundayISO.slice(5, 7)) || 1,
    week: Math.ceil(day / 7),
    isLast: addDaysISO(sundayISO, 7).slice(0, 7) !== yearMonth,
  };
}

export function formatWeekInfoLabel(info: SundayWeekInfo): string {
  return `${info.month}월 ${info.week}주차${info.isLast && info.week >= 4 ? "(마지막 주)" : ""}`;
}

/** 그 달(YYYY-MM)의 모든 주일 */
export function listMonthSundays(yearMonth: string): string[] {
  const [y, m] = yearMonth.split("-").map(Number);
  const first = new Date(y, (m || 1) - 1, 1);
  const offset = (7 - first.getDay()) % 7;
  const out: string[] = [];
  for (let d = 1 + offset; d <= 31; d += 7) {
    const dt = new Date(y, (m || 1) - 1, d);
    if (dt.getMonth() !== (m || 1) - 1) break;
    out.push(`${y}-${pad2(m)}-${pad2(d)}`);
  }
  return out;
}

export function templateMatchesWeek(
  tpl: RecurringExpenseTemplate,
  info: SundayWeekInfo
): boolean {
  const cycle = tpl.cycle ?? "monthly";
  if (cycle === "weekly") return true;
  if (cycle === "months" && !(tpl.months ?? []).includes(info.month)) return false;
  const w = tpl.weekOfMonth ?? 1;
  if (w === RECURRING_LAST_WEEK) return info.isLast;
  return info.week === w;
}

function monthsLabel(months: number[]): string {
  const sorted = [...months].sort((a, b) => a - b);
  if (sorted.join(",") === QUARTER_MONTHS.join(",")) return "분기(3·6·9·12월)";
  return `${sorted.join("·")}월`;
}

export function weekOfMonthLabel(w: number | undefined): string {
  return w === RECURRING_LAST_WEEK ? "마지막 주" : `${w ?? 1}주`;
}

/** 주기 설명: `매주` · `매월 1주` · `분기(3·6·9·12월) · 1주` · `1·7월 · 마지막 주` */
export function describeRecurringCycle(tpl: RecurringExpenseTemplate): string {
  const cycle = tpl.cycle ?? "monthly";
  if (cycle === "weekly") return "매주";
  if (cycle === "monthly") return `매월 ${weekOfMonthLabel(tpl.weekOfMonth)}`;
  return `${monthsLabel(tpl.months ?? QUARTER_MONTHS)} · ${weekOfMonthLabel(tpl.weekOfMonth)}`;
}

export interface RecurringOccurrence {
  key: string; // `${템플릿ID}@${주일}`
  template: RecurringExpenseTemplate;
  sundayISO: string;
  week: SundayWeekInfo;
  /** 이미 같은 중분류·소항목으로 입력된 지출 (중복 방지) */
  registered?: ExpenseRecord;
}

type CategoryLookup = (id: string) => { name: string } | undefined;

function matchKey(categoryId: string, sub: string) {
  return `${categoryId}::${normalizeExpenseText(sub)}`;
}

/**
 * 그 달의 활성 템플릿 발생 목록 + 이미 입력된 지출 연결
 *  - 매주 템플릿: 같은 교회 주간 안의 같은 중분류·소항목 지출
 *  - 매월·지정 월 템플릿: 같은 달(주일 기준) 안의 같은 중분류·소항목 지출
 *  같은 지출은 한 발생에만 연결(주간이 같은 것 우선)
 */
export function buildMonthOccurrences(
  templates: RecurringExpenseTemplate[],
  yearMonth: string,
  expenses: ExpenseRecord[],
  getCategory: CategoryLookup,
  getSundayOf: (dateISO: string) => string
): RecurringOccurrence[] {
  const sundays = listMonthSundays(yearMonth).map(getSundayWeekInfo);
  const occ: RecurringOccurrence[] = [];
  for (const tpl of templates) {
    if (tpl.isActive === false) continue;
    for (const info of sundays) {
      if (!templateMatchesWeek(tpl, info)) continue;
      occ.push({ key: `${tpl.id}@${info.sundayISO}`, template: tpl, sundayISO: info.sundayISO, week: info });
    }
  }
  occ.sort((a, b) => a.sundayISO.localeCompare(b.sundayISO));

  // 그 달(주일 기준) 지출을 중분류·소항목 키로 묶기
  const pool = new Map<string, { ex: ExpenseRecord; sunday: string }[]>();
  for (const ex of expenses) {
    const sunday = getSundayOf(ex.date);
    if (sunday.slice(0, 7) !== yearMonth) continue;
    const k = matchKey(ex.categoryId, getExpenseSubItem(ex));
    const list = pool.get(k) ?? [];
    list.push({ ex, sunday });
    pool.set(k, list);
  }
  const used = new Set<string>();
  const take = (o: RecurringOccurrence, sameWeekOnly: boolean) => {
    const catName = getCategory(o.template.categoryId)?.name ?? "";
    const k = matchKey(o.template.categoryId, sanitizeExpenseMemo(o.template.memo, catName));
    const list = pool.get(k) ?? [];
    const hit =
      list.find((c) => !used.has(c.ex.id) && c.sunday === o.sundayISO) ??
      (sameWeekOnly ? undefined : list.find((c) => !used.has(c.ex.id)));
    if (hit) {
      used.add(hit.ex.id);
      o.registered = hit.ex;
    }
  };
  // 1차: 같은 주간 우선 연결 → 2차: 매월·지정 월은 같은 달 안 다른 주간도 인정
  occ.forEach((o) => take(o, true));
  occ.forEach((o) => {
    if (!o.registered && (o.template.cycle ?? "monthly") !== "weekly") take(o, false);
  });
  return occ;
}

/** 템플릿 표시 이름: 소항목(메모)이 있으면 `중분류 · 소항목`, 없으면 중분류 이름 */
export function getTemplateLabel(
  tpl: RecurringExpenseTemplate,
  categoryName: string | undefined
): string {
  const name = (categoryName ?? "").trim() || tpl.title || "고정 지출";
  const sub = sanitizeExpenseMemo(tpl.memo, name);
  return sub ? `${name} · ${sub}` : name;
}

export function shiftSundayISO(iso: string, days: number) {
  return addDaysISO(iso, days);
}
