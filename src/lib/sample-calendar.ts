import { addDaysISO, defaultChurchSunday, latestSundayOnOrBefore, parseISO } from "./church-week";

/* ------------------------------------------------------------------ */
/* 체험용 샘플의 달력 — 로컬 체험 모드 전용                                  */
/*  - 샘플은 언제 열어도 `가장 최근 주일`까지의 자료로 보입니다.              */
/*  - `people-seed.ts`에 적힌 날짜는 기준 주일(2026-12-20)에 맞춘 것이며,     */
/*    그때부터 지난 날수만큼(항상 7의 배수) 뒤로 옮겨 씁니다.                */
/* ------------------------------------------------------------------ */

/** 샘플을 적은 기준 주일 */
export const SAMPLE_BASE_SUNDAY = "2026-12-20";

/** 체험 화면에 보일 마지막 주일 = 오늘 이하의 가장 최근 주일 (기준 주일보다 앞서지 않음) */
export function sampleLastSunday(todayISO?: string): string {
  const sunday = defaultChurchSunday(todayISO);
  return sunday > SAMPLE_BASE_SUNDAY ? sunday : SAMPLE_BASE_SUNDAY;
}

/** 기준 주일부터 마지막 주일까지의 날수 (7의 배수) */
export function sampleShiftDays(lastSunday: string): number {
  return Math.round((parseISO(lastSunday).getTime() - parseISO(SAMPLE_BASE_SUNDAY).getTime()) / 86_400_000);
}

/** 그해의 모든 주일 */
export function sundaysOfYear(year: number): string[] {
  const out: string[] = [];
  for (
    let d = latestSundayOnOrBefore(`${year}-01-07`);
    d <= `${year}-12-31`;
    d = addDaysISO(d, 7)
  ) {
    out.push(d);
  }
  return out;
}

/** 그 날짜에서 가장 가까운 주일 */
export function nearestSunday(iso: string): string {
  return latestSundayOnOrBefore(addDaysISO(iso, 3));
}

/** 부활주일 (그레고리력 계산식) */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/** 설날 · 추석 (표에 없는 해는 어림한 날짜) */
const HOLIDAYS: Record<number, [seollal: string, chuseok: string]> = {
  2026: ["02-17", "09-25"],
  2027: ["02-07", "09-15"],
  2028: ["01-27", "10-03"],
  2029: ["02-13", "09-22"],
  2030: ["02-03", "09-12"],
  2031: ["01-23", "10-01"],
  2032: ["02-11", "09-19"],
  2033: ["01-31", "09-08"],
  2034: ["02-19", "09-27"],
  2035: ["02-08", "09-16"],
};

/** 헌금 · 지출 샘플이 쓰는 그해의 절기와 명절 */
export function sampleSeasons(year: number) {
  const sundays = sundaysOfYear(year);
  const inMonth = (month: string) => sundays.filter((d) => d.slice(5, 7) === month);
  const [seollal, chuseok] = HOLIDAYS[year] ?? ["02-10", "09-20"];
  return {
    sundays,
    firstSunday: sundays[0],
    easter: easterSunday(year),
    /** 맥추감사주일 (7월 첫 주일) */
    barley: inMonth("07")[0],
    /** 추수감사주일 (11월 셋째 주일) */
    harvest: inMonth("11")[2],
    /** 성탄 앞 주일 */
    beforeChristmas: latestSundayOnOrBefore(`${year}-12-24`),
    seollal: `${year}-${seollal}`,
    chuseok: `${year}-${chuseok}`,
  };
}
