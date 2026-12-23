import {
  getAfternoonOffMap,
  secondaryServiceSessions,
  type AfternoonAttendanceSession,
  type SundayMorningAttendance,
} from "./types";
import type { AttendanceVisitor } from "./visitors";

/**
 * 기록된 주일 한 칸 — 출석 통계·주일 출석 현황·개인 연간 출석표가 함께 쓰는 집계 단위
 *  - 오전 출석을 한 명이라도 체크한 날만 `기록된 주일`로 봄 (아직 시작 전인 주일 제외)
 *  - 보조 예배는 같은 날짜의 일반 예배·과정 출석을 합친 명단 (따로 기록한 양육 과정은 제외)
 */
export interface AttendanceDay {
  date: string;
  month: number;
  morning: ReadonlySet<string>;
  afternoon: ReadonlySet<string>;
  /** 보조 예배 없음(휴회)이면 사유(빈 문자열 가능), 열린 주일이면 null */
  afternoonOff: string | null;
  /** 교적에 없는 방문자 인원 — 총 출석 인원에만 더함 (출석률·성도별 집계 제외) */
  visitors: { morning: number; afternoon: number };
}

export function buildAttendanceDays(
  morningRecords: SundayMorningAttendance[],
  sessions: AfternoonAttendanceSession[],
  options: {
    year: number;
    startMonth?: number;
    endMonth?: number;
    secondaryOn: boolean;
    /** 총 출석 인원을 보여 주는 화면에서만 넘김 */
    visitors?: AttendanceVisitor[];
  }
): AttendanceDay[] {
  const { year, startMonth = 1, endMonth = 12, secondaryOn } = options;
  const prefix = `${year}-`;
  const service = secondaryOn ? secondaryServiceSessions(sessions) : [];
  const afternoonByDate = new Map<string, Set<string>>();
  for (const s of service) {
    if (!s.date.startsWith(prefix)) continue;
    const bucket = afternoonByDate.get(s.date) ?? new Set<string>();
    for (const id of s.memberIds) bucket.add(id);
    afternoonByDate.set(s.date, bucket);
  }
  const offMap = getAfternoonOffMap(service);
  const visitorCount = new Map<string, number>();
  for (const v of options.visitors ?? []) {
    const key = `${v.service}|${v.date}`;
    visitorCount.set(key, (visitorCount.get(key) ?? 0) + v.count);
  }
  return morningRecords
    .filter((r) => r.date.startsWith(prefix) && r.memberIds.length > 0)
    .map((r) => ({
      date: r.date,
      month: Number(r.date.slice(5, 7)),
      morning: new Set(r.memberIds),
      afternoon: afternoonByDate.get(r.date) ?? new Set<string>(),
      afternoonOff: offMap.get(r.date) ?? null,
      visitors: {
        morning: visitorCount.get(`morning|${r.date}`) ?? 0,
        afternoon:
          secondaryOn && !offMap.has(r.date) ? visitorCount.get(`afternoon|${r.date}`) ?? 0 : 0,
      },
    }))
    .filter((d) => d.month >= startMonth && d.month <= endMonth)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface AttendanceTally {
  morning: number;
  morningTotal: number;
  morningRate: number;
  afternoon: number;
  /** 휴회 주일을 뺀 주 수 */
  afternoonTotal: number;
  afternoonRate: number;
}

/** 백분율 (소수 첫째 자리) */
export function percentOf(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
}

export function tallyMember(days: AttendanceDay[], memberId: string): AttendanceTally {
  let morning = 0;
  let afternoon = 0;
  let afternoonTotal = 0;
  for (const d of days) {
    if (d.morning.has(memberId)) morning += 1;
    if (d.afternoon.has(memberId)) afternoon += 1;
    if (d.afternoonOff === null) afternoonTotal += 1;
  }
  return {
    morning,
    morningTotal: days.length,
    morningRate: percentOf(morning, days.length),
    afternoon,
    afternoonTotal,
    afternoonRate: percentOf(afternoon, afternoonTotal),
  };
}

/** 출석 기록이 있는 연도 (최신순, 미래 연도 제외). 기록이 없으면 올해만 */
export function recordedAttendanceYears(
  morningRecords: SundayMorningAttendance[],
  currentYear: number
): number[] {
  const set = new Set<number>();
  for (const r of morningRecords) {
    const y = Number(r.date.slice(0, 4));
    if (r.memberIds.length > 0 && y >= 2000 && y <= currentYear) set.add(y);
  }
  if (set.size === 0) set.add(currentYear);
  return Array.from(set).sort((a, b) => b - a);
}

/** 그 달의 몇째 주 칸인지 (1~7일 = 0, 8~14일 = 1 … 29~31일 = 4) */
export function weekSlotOf(date: string): number {
  return Math.min(4, Math.floor((Number(date.slice(8, 10)) - 1) / 7));
}
