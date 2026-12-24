import { percentOf, tallyMember, type AttendanceDay, type AttendanceTally } from "@/modules/attendance/attendance-days";
import type { SundayMorningAttendance } from "@/modules/attendance/types";
import { getMemberAffiliation, type MemberAffiliation } from "@/modules/groups/affiliation";
import { isCellRosterMember } from "@/modules/groups/roster";
import type { CellGroup } from "@/modules/groups/types";
import {
  formatMemberRole,
  getMemberRoleRank,
  isClergyRole,
  PASTOR_FAMILY_LABEL,
  UNASSIGNED_GROUP_LABEL,
} from "@/modules/members/roles";
import type { Member } from "@/modules/members/types";
import type { LabelText } from "@/modules/settings/church-labels";
import type { ChurchSettings } from "@/modules/settings/types";

/** 주일 출석 현황(날짜별 도장표)의 조회 조건과 집계 — 화면·그룹 팝업·인쇄·CSV 공용 */

export type SundayPeriod = "monthly" | "quarterly" | "h1" | "h2" | "annual";
export type SundayService = "morning" | "afternoon" | "both";
export type SundaySort = "name" | "group" | "role" | "rate_desc" | "rate_asc";

export interface SundayView {
  period: SundayPeriod;
  year: number;
  month: number;
  quarter: 1 | 2 | 3 | 4;
  service: SundayService;
  filter: string;
  query: string;
  sort: SundaySort;
}

/** 대상 필터 값 */
export const FILTER_ALL = "all";
export const FILTER_CLERGY = "clergy";
export const FILTER_NEWCOMER = "newcomer";
export const FILTER_UNASSIGNED = "unassigned";
export const groupFilter = (groupId: string) => `group:${groupId}`;
/** 새가족 전용 그룹의 섬김이 + 진행중 새가족 (주간 현황의 그 줄과 같은 명단) */
export const newcomerTeamFilter = (groupId: string) => `team:${groupId}`;
export const roleFilter = (role: string) => `role:${role}`;

type RoleSettings = Pick<ChurchSettings, "memberRoles">;

/** 현역 활동 재적: 출석 + 진행중 새가족 (통계 화면 공통) */
export function isActiveRosterMember(m: Member): boolean {
  return m.status === "출석" || (m.status === "새가족" && m.newcomerStage !== "보류·중단");
}

export function matchesSundayFilter(
  m: Member,
  filter: string,
  cellGroups: CellGroup[],
  settings: RoleSettings
): boolean {
  if (filter === FILTER_ALL) return true;
  if (filter === FILTER_CLERGY) return m.status === "출석" && isClergyRole(m.role, settings);
  if (filter === FILTER_NEWCOMER) return m.status === "새가족";
  if (filter === FILTER_UNASSIGNED) {
    return getMemberAffiliation(m, cellGroups, settings).key === "unassigned";
  }
  const value = filter.slice(filter.indexOf(":") + 1);
  if (filter.startsWith("role:")) return (m.role ?? "").trim() === value;
  return (
    isCellRosterMember(m, value, settings) ||
    (filter.startsWith("team:") && m.status === "새가족")
  );
}

export function sundayFilterLabel(filter: string, cellGroups: CellGroup[]): string {
  if (filter === FILTER_ALL) return "전체 성도";
  if (filter === FILTER_CLERGY) return PASTOR_FAMILY_LABEL;
  if (filter === FILTER_NEWCOMER) return "새가족 (진행중)";
  if (filter === FILTER_UNASSIGNED) return UNASSIGNED_GROUP_LABEL;
  const value = filter.slice(filter.indexOf(":") + 1);
  if (filter.startsWith("role:")) return value || "직분 미지정";
  const name = cellGroups.find((g) => g.id === value)?.name ?? "";
  return filter.startsWith("team:") ? `${name} · 새가족` : name;
}

/** 저장된 필터가 가리키는 그룹이 지워졌으면 전체로 */
export function safeSundayFilter(filter: string, cellGroups: CellGroup[]): string {
  if (!filter.startsWith("group:") && !filter.startsWith("team:")) return filter;
  const id = filter.slice(filter.indexOf(":") + 1);
  return cellGroups.some((g) => g.id === id) ? filter : FILTER_ALL;
}

export function sundayPeriodRange(
  view: Pick<SundayView, "period" | "month" | "quarter">
): { startMonth: number; endMonth: number; label: string } {
  switch (view.period) {
    case "monthly":
      return { startMonth: view.month, endMonth: view.month, label: `${view.month}월` };
    case "quarterly":
      return {
        startMonth: view.quarter * 3 - 2,
        endMonth: view.quarter * 3,
        label: `${view.quarter}분기`,
      };
    case "h1":
      return { startMonth: 1, endMonth: 6, label: "상반기" };
    case "h2":
      return { startMonth: 7, endMonth: 12, label: "하반기" };
    default:
      return { startMonth: 1, endMonth: 12, label: "연간" };
  }
}

/** 처음 열 때: 가장 최근에 기록된 주일이 있는 분기 */
export function defaultSundayView(
  records: SundayMorningAttendance[],
  todayISO: string
): SundayView {
  const latest = records.reduce(
    (max, r) => (r.memberIds.length > 0 && r.date <= todayISO && r.date > max ? r.date : max),
    ""
  );
  const base = latest || todayISO;
  const month = Number(base.slice(5, 7));
  return {
    period: "quarterly",
    year: Number(base.slice(0, 4)),
    month,
    quarter: Math.ceil(month / 3) as SundayView["quarter"],
    service: "morning",
    filter: FILTER_ALL,
    query: "",
    sort: "name",
  };
}

export interface SundayBlock {
  key: string;
  label: string;
  days: AttendanceDay[];
}

/** 연간은 상반기·하반기 표 두 개로 나눔 (그 외 기간은 표 하나) */
export function splitSundayBlocks(
  days: AttendanceDay[],
  period: SundayPeriod,
  label: string
): SundayBlock[] {
  if (period !== "annual") return [{ key: period, label, days }];
  return [
    { key: "h1", label: "상반기", days: days.filter((d) => d.month <= 6) },
    { key: "h2", label: "하반기", days: days.filter((d) => d.month >= 7) },
  ];
}

export interface SundayRow {
  member: Member;
  affiliation: MemberAffiliation;
  /** 선택한 기간 전체 집계 */
  tally: AttendanceTally;
}

export function buildSundayRows(params: {
  members: Member[];
  cellGroups: CellGroup[];
  settings: RoleSettings;
  days: AttendanceDay[];
  filter: string;
  query?: string;
  sort: SundaySort;
  service: SundayService;
}): SundayRow[] {
  const { members, cellGroups, settings, days, filter, sort, service } = params;
  const query = (params.query ?? "").trim();
  const rateOf = (r: SundayRow) =>
    service === "afternoon" ? r.tally.afternoonRate : r.tally.morningRate;
  const byName = (a: SundayRow, b: SundayRow) =>
    a.member.name.localeCompare(b.member.name, "ko");
  const byRole = (a: SundayRow, b: SundayRow) =>
    getMemberRoleRank(a.member, settings) - getMemberRoleRank(b.member, settings);
  return members
    .filter(
      (m) =>
        isActiveRosterMember(m) &&
        matchesSundayFilter(m, filter, cellGroups, settings) &&
        (!query || m.name.includes(query))
    )
    .map((member) => ({
      member,
      affiliation: getMemberAffiliation(member, cellGroups, settings),
      tally: tallyMember(days, member.id),
    }))
    .sort((a, b) => {
      let diff = 0;
      if (sort === "group") diff = a.affiliation.rank - b.affiliation.rank || byRole(a, b);
      else if (sort === "role") diff = byRole(a, b);
      else if (sort === "rate_desc") diff = rateOf(b) - rateOf(a);
      else if (sort === "rate_asc") diff = rateOf(a) - rateOf(b);
      return diff || byName(a, b);
    });
}

export interface SundayDayTotal {
  morning: number;
  afternoon: number;
}

/**
 * 날짜별 총 출석 인원
 *  - 전체 성도를 볼 때는 그날 기록 전체 + 방문자(통계 화면의 출석 인원과 같은 수), 걸러 볼 때는 표시된 성도만
 *  - outside: 전체 합계에는 들어가지만 명단에는 없는 출석(장결자·해외 성도 등) 건수
 */
export function sumSundayDays(
  days: AttendanceDay[],
  rows: SundayRow[],
  wholeChurch: boolean,
  service: SundayService
): { totals: SundayDayTotal[]; outside: number } {
  let outside = 0;
  const totals = days.map((d) => {
    let morning = 0;
    let afternoon = 0;
    for (const r of rows) {
      if (d.morning.has(r.member.id)) morning += 1;
      if (d.afternoon.has(r.member.id)) afternoon += 1;
    }
    if (!wholeChurch) return { morning, afternoon };
    if (service !== "afternoon") outside += d.morning.size - morning;
    if (service !== "morning") outside += d.afternoon.size - afternoon;
    return {
      morning: d.morning.size + d.visitors.morning,
      afternoon: d.afternoon.size + d.visitors.afternoon,
    };
  });
  return { totals, outside };
}

/** 고른 예배에 방문자 기록이 하나라도 있는지 (방문자 줄을 보여 줄지) */
export function hasSundayVisitors(days: AttendanceDay[], service: SundayService): boolean {
  return days.some(
    (d) =>
      (service !== "afternoon" && d.visitors.morning > 0) ||
      (service !== "morning" && d.visitors.afternoon > 0)
  );
}

export function sundayServiceLabel(service: SundayService, tx: LabelText): string {
  if (service === "morning") return "주일 오전";
  if (service === "afternoon") return tx("오후예배");
  return `오전 · ${tx("오후")} 함께`;
}

/** 엑셀용 표 — 날짜는 `12월 13일`로 적어 12.20 이 12.2 로 바뀌지 않게 함 */
export function buildSundayCsv(params: {
  title: string;
  meta: string[];
  days: AttendanceDay[];
  rows: SundayRow[];
  totals: SundayDayTotal[];
  /** 전체 성도를 볼 때만 방문자 줄을 넣음 (걸러 볼 때는 총 출석 인원에도 없음) */
  wholeChurch: boolean;
  service: SundayService;
  tx: LabelText;
}): string {
  const { title, meta, days, rows, totals, wholeChurch, service, tx } = params;
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const am = service !== "afternoon";
  const pm = service !== "morning";
  const both = am && pm;
  const dateLabel = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;
  const afternoonName = tx("오후예배");
  const perDay = (
    d: AttendanceDay,
    morning: string | number,
    afternoon: string | number
  ): (string | number)[] => [
    ...(am ? [morning] : []),
    ...(pm ? [d.afternoonOff === null ? afternoon : "휴회"] : []),
  ];
  const lines: (string | number)[][] = [
    [title, ...meta],
    [],
    [
      "이름",
      "직분",
      tx("소속 목장"),
      ...days.flatMap((d) => [
        ...(am ? [`${dateLabel(d.date)}${both ? " 오전" : ""}`] : []),
        ...(pm ? [`${dateLabel(d.date)}${both ? ` ${tx("오후")}` : ""}`] : []),
      ]),
      ...(am ? ["주일 오전 출석(회)", "오전 총 주수", "오전 출석률(%)"] : []),
      ...(pm
        ? [`${afternoonName} 출석(회)`, `${afternoonName} 총 주수`, `${afternoonName} 출석률(%)`]
        : []),
    ],
    ...rows.map((r) => [
      r.member.name,
      formatMemberRole(r.member),
      r.affiliation.name,
      ...days.flatMap((d) =>
        perDay(
          d,
          d.morning.has(r.member.id) ? "O" : "X",
          d.afternoon.has(r.member.id) ? "O" : "X"
        )
      ),
      ...(am ? [r.tally.morning, r.tally.morningTotal, `${r.tally.morningRate}%`] : []),
      ...(pm ? [r.tally.afternoon, r.tally.afternoonTotal, `${r.tally.afternoonRate}%`] : []),
    ]),
    ...(wholeChurch && hasSundayVisitors(days, service)
      ? [
          [
            "방문자",
            "",
            "",
            ...days.flatMap((d) => perDay(d, d.visitors.morning, d.visitors.afternoon)),
          ],
        ]
      : []),
    [
      "총 출석 인원",
      "",
      "",
      ...days.flatMap((d, i) => perDay(d, totals[i].morning, totals[i].afternoon)),
    ],
  ];
  return `\uFEFF${lines.map((line) => line.map(esc).join(",")).join("\n")}`;
}

export interface ComparisonRow {
  key: string;
  name: string;
  sub?: string;
  color: string;
  headcount: number;
  avgMorning: number;
  rate: number;
  /** undefined = 표시 안 함, null = 기간 내내 휴회 */
  avgAfternoon?: number | null;
}

/** 직분별 출석 비교 — 현역 활동 재적 기준, 교회 설정의 직분 순서 (재적 0명인 직분은 제외) */
export function buildRoleComparison(
  activeMembers: Member[],
  days: AttendanceDay[],
  roleNames: string[],
  secondaryOn: boolean
): ComparisonRow[] {
  const held = days.filter((d) => d.afternoonOff === null);
  const avg = (sum: number, count: number) => (count > 0 ? Math.round((sum / count) * 10) / 10 : 0);
  return [...roleNames, ""].flatMap((role) => {
    const list = activeMembers.filter((m) => (m.role ?? "").trim() === role);
    if (list.length === 0) return [];
    const count = (range: AttendanceDay[], key: "morning" | "afternoon") =>
      range.reduce((sum, d) => sum + list.filter((m) => d[key].has(m.id)).length, 0);
    const morning = count(days, "morning");
    return [
      {
        key: roleFilter(role),
        name: role || "직분 미지정",
        color: "teal",
        headcount: list.length,
        avgMorning: avg(morning, days.length),
        rate: percentOf(morning, days.length * list.length),
        avgAfternoon: !secondaryOn
          ? undefined
          : days.length > 0 && held.length === 0
          ? null
          : avg(count(held, "afternoon"), held.length),
      },
    ];
  });
}
