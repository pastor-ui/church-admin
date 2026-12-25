/**
 * 교회 주간 기준 (앱 공통)
 *  - 한 주에는 주일이 꼭 하루 들어 있고, 주간은 그 주일 S의 날짜로 부릅니다.
 *    · `mon-sun` 월요일 ~ 주일 (기본): S-6 ~ S  → `2026.12.20 주간 (12.14~12.20)`
 *    · `sun-sat` 주일 ~ 토요일        : S ~ S+6 → `2026.12.20 주간 (12.20~12.26)`
 *  - 재정(수입·지출)은 교회 설정의 `financeWeekBasis`를 `getFinanceWeekBasis(settings)`로 읽어 넘깁니다.
 *    출석 보고서의 심방 기간은 주일에 지난 한 주를 돌아보는 것이라 늘 `mon-sun`입니다.
 *  - 주일에 적은 내역은 두 기준에서 같은 주간입니다. 월~토에 적은 내역만
 *    `mon-sun`은 다가오는 주일, `sun-sat`은 지난 주일의 주간에 들어갑니다.
 *  - 기본(최근) 선택 주일 = 오늘 이하의 가장 최근 주일 (2026-12-18(금) → 2026-12-13)
 *  - 전표(헌금·지출)의 날짜는 바꾸지 않고 계산·표시만 이 기준을 씁니다. 기준을 되돌리면 숫자도 되돌아옵니다.
 *  - `오늘`은 기기 설정과 관계없이 항상 한국 시간(KST) 날짜입니다.
 *    토요일 23:59까지는 지난 주일, 주일 00:00부터 새 주일이 기본 주일
 * 날짜는 모두 YYYY-MM-DD 문자열로 다룹니다(시간대 밀림 방지).
 */

export type WeekBasis = "mon-sun" | "sun-sat";

export const WEEK_BASIS_LABELS: Record<WeekBasis, string> = {
  "mon-sun": "월요일~주일",
  "sun-sat": "주일~토요일",
};

/** 교회 설정의 재정 주간 기준 (값이 없는 교회는 지금까지와 같은 월요일~주일) */
export function getFinanceWeekBasis(settings: { financeWeekBasis?: WeekBasis }): WeekBasis {
  return settings.financeWeekBasis === "sun-sat" ? "sun-sat" : "mon-sun";
}

/** 시각 → 한국 시간 `YYYY-MM-DDTHH:mm:ss.sssZ` 꼴 (한국은 서머타임이 없어 항상 +9시간) */
function shiftToKST(ms: number): string {
  return new Date(ms + 9 * 3_600_000).toISOString();
}

/** 오늘 날짜 (한국 시간) */
export function kstTodayISO(): string {
  return shiftToKST(Date.now()).slice(0, 10);
}

/** 저장된 시각(UTC) → 한국 날짜 `YYYY-MM-DD` */
export function kstDateOf(timestamp: string): string {
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? timestamp.slice(0, 10) : shiftToKST(ms).slice(0, 10);
}

/** 저장된 시각(UTC) → 한국 시각 `YYYY-MM-DD HH:mm` */
export function kstDateTimeOf(timestamp: string): string {
  const ms = Date.parse(timestamp);
  return (Number.isNaN(ms) ? timestamp : shiftToKST(ms)).slice(0, 16).replace("T", " ");
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toLocalISO(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseISO(iso);
  dt.setDate(dt.getDate() + days);
  return toLocalISO(dt);
}

/** 그 날짜가 속한 교회 주간의 주일 — 주일이면 그대로, 월~토면 `mon-sun`은 다가오는 · `sun-sat`은 지난 주일 */
export function sundayOfChurchWeek(anyISO: string, basis: WeekBasis): string {
  if (basis === "sun-sat") return latestSundayOnOrBefore(anyISO);
  const dt = parseISO(anyISO);
  dt.setDate(dt.getDate() + ((7 - dt.getDay()) % 7));
  return toLocalISO(dt);
}

/** 그 날짜 이하의 가장 최근 주일 (주일이면 그대로, 월~토면 지난 주일) */
export function latestSundayOnOrBefore(anyISO: string): string {
  const dt = parseISO(anyISO);
  dt.setDate(dt.getDate() - dt.getDay());
  return toLocalISO(dt);
}

/** 기본(최근) 선택 주일 = 오늘 이하의 가장 최근 주일 — 2026-12-18(금) → 2026-12-13 */
export function defaultChurchSunday(todayISO: string = kstTodayISO()): string {
  return latestSundayOnOrBefore(todayISO);
}

/** 다가오는 주일 — 2026-12-18(금) → 2026-12-20, 주일이면 오늘 */
export function upcomingChurchSunday(todayISO: string = kstTodayISO()): string {
  return sundayOfChurchWeek(todayISO, "mon-sun");
}

const mmdd = (iso: string) => `${iso.slice(5, 7)}.${iso.slice(8, 10)}`;

export interface ChurchWeek {
  /** 기준 주일 (주간 이름) */
  sundayISO: string;
  /** 시작일 — 월요일(S-6) 또는 주일(S) */
  startISO: string;
  /** 끝날 — 주일(S) 또는 토요일(S+6) */
  endISO: string;
  /** `12.07~12.13` */
  shortRange: string;
  /** `2026.12.13 주간 (12.07~12.13)` */
  label: string;
  /** `월요일~주일` · `주일~토요일` */
  daysLabel: string;
}

export function getChurchWeek(anyISO: string, basis: WeekBasis): ChurchWeek {
  const sundayISO = sundayOfChurchWeek(anyISO, basis);
  const startISO = basis === "sun-sat" ? sundayISO : addDaysISO(sundayISO, -6);
  const endISO = addDaysISO(startISO, 6);
  const shortRange = `${mmdd(startISO)}~${mmdd(endISO)}`;
  return {
    sundayISO,
    startISO,
    endISO,
    shortRange,
    label: `${sundayISO.slice(0, 4)}.${mmdd(sundayISO)} 주간 (${shortRange})`,
    daysLabel: WEEK_BASIS_LABELS[basis],
  };
}

/** 날짜가 그 주 안에 있는지 — 연·월·일까지 비교 */
export function isInChurchWeek(dateISO: string, week: Pick<ChurchWeek, "startISO" | "endISO">): boolean {
  return dateISO >= week.startISO && dateISO <= week.endISO;
}

/** anchor 이하의 가장 최근 주일부터 과거로 연속 n개 주일 (오래된 순) */
export function recentChurchSundays(anchorISO: string, n: number): string[] {
  const last = latestSundayOnOrBefore(anchorISO);
  return Array.from({ length: n }, (_, i) => addDaysISO(last, -7 * (n - 1 - i)));
}

/**
 * 주간 선택 목록 (최신순): 오늘이 속한 주간(`이번 주`) + 기본 주일부터 과거 pastCount주
 *  - 2026-12-18(금), pastCount 16 → `mon-sun` 12.20, 12.13, 12.06, … (17개) · `sun-sat` 12.13, 12.06, … (16개)
 */
export function churchWeekSundayOptions(
  pastCount: number,
  basis: WeekBasis,
  todayISO: string = kstTodayISO()
): string[] {
  const current = sundayOfChurchWeek(todayISO, basis);
  const base = defaultChurchSunday(todayISO);
  const list = current !== base ? [current] : [];
  for (let i = 0; i < pastCount; i += 1) list.push(addDaysISO(base, -7 * i));
  return list;
}

/**
 * 기록 날짜들 → 고를 수 있는 기준 주일 목록 (최신순, 중복 제거)
 *  - 각 날짜는 그 날짜가 속한 주간의 주일로 묶음
 *  - 오늘이 속한 주간(이번 주) 이후의 미래 주간은 제외, 기본 주일은 항상 포함
 */
export function churchSundaysFromDates(
  dates: Iterable<string>,
  basis: WeekBasis,
  todayISO: string = kstTodayISO()
): string[] {
  const current = sundayOfChurchWeek(todayISO, basis);
  const set = new Set<string>([defaultChurchSunday(todayISO)]);
  for (const d of dates) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const s = sundayOfChurchWeek(d, basis);
    if (s <= current) set.add(s);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
