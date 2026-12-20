/**
 * 교회 주간 기준 (앱 공통, 4-2.39~): 월요일(월) ~ 주일(일) 7일
 *  - 주간은 끝나는 주일 날짜로 부릅니다. 기준 주일 S → 기간 S-6(월) ~ S(주일)
 *    · `2026.12.13 주간 (12.07~12.13)` = 2026-12-07 ~ 2026-12-13
 *    · `2026.12.20 주간 (12.14~12.20)` = 2026-12-14 ~ 2026-12-20
 *  - 어떤 날짜가 속한 주의 주일 = 그날이 주일이면 그대로, 월~토면 다가오는 주일
 *    (2026-12-18(금) → 2026.12.20 주간)
 *  - 기본(최근) 선택 주일 = 오늘 이하의 가장 최근 주일 (2026-12-18(금) → 2026-12-13)
 *  - 전표(헌금·지출)는 주일 날짜로 입력되어 있으므로 DB 데이터는 바꾸지 않고 계산·표시만 이 기준을 씁니다.
 *  - `오늘`은 기기 설정과 관계없이 항상 한국 시간(KST) 날짜입니다.
 *    토요일 23:59까지는 지난 주일, 주일 00:00부터 새 주일이 기본 주일
 * 날짜는 모두 YYYY-MM-DD 문자열로 다룹니다(시간대 밀림 방지).
 */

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

/** 그 날짜가 속한 교회 주간(월~주일)의 주일 — 주일이면 그대로, 월~토면 다가오는 주일 */
export function sundayOfChurchWeek(anyISO: string): string {
  const dt = parseISO(anyISO);
  dt.setDate(dt.getDate() + ((7 - dt.getDay()) % 7));
  return toLocalISO(dt);
}

/** 그 날짜가 속한 교회 주간의 월요일 (시작일) */
export function mondayOfChurchWeek(anyISO: string): string {
  return addDaysISO(sundayOfChurchWeek(anyISO), -6);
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

/** 오늘이 속한 주간의 주일(다가오는 주일, `이번 주`) — 2026-12-18(금) → 2026-12-20, 주일이면 오늘 */
export function upcomingChurchSunday(todayISO: string = kstTodayISO()): string {
  return sundayOfChurchWeek(todayISO);
}

const mmdd = (iso: string) => `${iso.slice(5, 7)}.${iso.slice(8, 10)}`;
const mdSlash = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

export interface ChurchWeek {
  /** 기준 주일 = 끝날 (주간 이름) */
  sundayISO: string;
  /** 월요일 = 시작일 (S-6) */
  startISO: string;
  /** 주일 = 끝날 (S) */
  endISO: string;
  /** `12.07~12.13` */
  shortRange: string;
  /** `12/7~12/13` */
  slashRange: string;
  /** `2026.12.13 주간 (12.07~12.13)` */
  label: string;
}

export function getChurchWeek(anyISO: string): ChurchWeek {
  const sundayISO = sundayOfChurchWeek(anyISO);
  const startISO = addDaysISO(sundayISO, -6);
  return {
    sundayISO,
    startISO,
    endISO: sundayISO,
    shortRange: `${mmdd(startISO)}~${mmdd(sundayISO)}`,
    slashRange: `${mdSlash(startISO)}~${mdSlash(sundayISO)}`,
    label: `${sundayISO.slice(0, 4)}.${mmdd(sundayISO)} 주간 (${mmdd(startISO)}~${mmdd(sundayISO)})`,
  };
}

/** 날짜가 그 주(월요일~주일) 안에 있는지 — 연·월·일까지 비교 */
export function isInChurchWeek(dateISO: string, week: Pick<ChurchWeek, "startISO" | "endISO">): boolean {
  return dateISO >= week.startISO && dateISO <= week.endISO;
}

/** anchor 이하의 가장 최근 주일부터 과거로 연속 n개 주일 (오래된 순) */
export function recentChurchSundays(anchorISO: string, n: number): string[] {
  const last = latestSundayOnOrBefore(anchorISO);
  return Array.from({ length: n }, (_, i) => addDaysISO(last, -7 * (n - 1 - i)));
}

/**
 * 주간 선택 목록 (최신순): 다가오는 주일(`이번 주`, 오늘이 주일이 아닐 때만) + 기본 주일부터 과거 pastCount주
 *  - 2026-12-18(금), pastCount 16 → 12.20, 12.13, 12.06, … (17개)
 */
export function churchWeekSundayOptions(
  pastCount: number,
  todayISO: string = kstTodayISO()
): string[] {
  const upcoming = upcomingChurchSunday(todayISO);
  const base = defaultChurchSunday(todayISO);
  const list = upcoming !== base ? [upcoming] : [];
  for (let i = 0; i < pastCount; i += 1) list.push(addDaysISO(base, -7 * i));
  return list;
}

/**
 * 기록 날짜들 → 고를 수 있는 기준 주일 목록 (최신순, 중복 제거)
 *  - 각 날짜는 그 날짜가 속한 주간(월~주일)의 주일로 묶음
 *  - 다가오는 주일(이번 주) 이후의 미래 주간은 제외, 기본 주일은 항상 포함
 */
export function churchSundaysFromDates(
  dates: Iterable<string>,
  todayISO: string = kstTodayISO()
): string[] {
  const upcoming = upcomingChurchSunday(todayISO);
  const set = new Set<string>([defaultChurchSunday(todayISO)]);
  for (const d of dates) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const s = sundayOfChurchWeek(d);
    if (s <= upcoming) set.add(s);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
