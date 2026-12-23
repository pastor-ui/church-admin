import { PROGRAM_SERVICE } from "./types";

/**
 * 방문자 출석 — 교적(성도 명단)에 넣지 않고 출석 쪽에만 따로 남기는 기록
 *  - 이름을 적은 방문자는 한 사람당 한 줄(count 1), 무명은 날짜·예배마다 한 줄에 인원수만 저장
 *  - 출석 `인원`에는 더하고, 출석률(%)·목장별 집계·개인 출석표·연속 결석에는 넣지 않음
 */
export type VisitorService = "morning" | "afternoon";

export interface AttendanceVisitor {
  id: string;
  kind: "visitor";
  date: string; // YYYY-MM-DD
  service: VisitorService;
  /** 무명 인원이면 빈 문자열 */
  name: string;
  count: number;
}

export const VISITOR_NAME_MAX = 20;
export const ANONYMOUS_VISITOR_MAX = 999;

const byId = (a: AttendanceVisitor, b: AttendanceVisitor) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** `김철수, 이영희` 처럼 쉼표·줄바꿈으로 여러 명을 한 번에 입력 (같은 이름은 한 번만) */
export function parseVisitorNames(text: string): string[] {
  const names = text
    .split(/[,，、;\n]+/)
    .map((n) => n.replace(/\s+/g, " ").trim().slice(0, VISITOR_NAME_MAX))
    .filter(Boolean);
  return Array.from(new Set(names));
}

export function visitorsOn(
  visitors: AttendanceVisitor[],
  date: string,
  service: VisitorService
): AttendanceVisitor[] {
  return visitors.filter((v) => v.date === date && v.service === service).sort(byId);
}

export function countVisitors(
  visitors: AttendanceVisitor[],
  date: string,
  service: VisitorService
): number {
  return visitors.reduce(
    (sum, v) => (v.date === date && v.service === service ? sum + v.count : sum),
    0
  );
}

/** 보고서용 한 줄: `김철수, 이영희, 무명 3명` */
export function describeVisitors(list: AttendanceVisitor[]): string {
  const anonymous = list.reduce((sum, v) => (v.name ? sum : sum + v.count), 0);
  return [
    ...list.filter((v) => v.name).map((v) => v.name),
    ...(anonymous > 0 ? [`무명 ${anonymous}명`] : []),
  ].join(", ");
}

export function buildNamedVisitors(input: {
  date: string;
  service: VisitorService;
  names: string[];
}): AttendanceVisitor[] {
  const { date, service, names } = input;
  const stamp = Date.now().toString(36);
  const salt = Math.random().toString(36).slice(2, 6);
  return names.map((name, i) => ({
    id: `visitor-${service}-${date}-n-${stamp}-${String(i).padStart(2, "0")}-${salt}`,
    kind: "visitor",
    date,
    service,
    name,
    count: 1,
  }));
}

/** 무명 인원 — 결정적 ID라 여러 기기에서 고쳐도 하루 한 예배에 한 줄 */
export function buildAnonymousVisitor(
  date: string,
  service: VisitorService,
  count: number
): AttendanceVisitor {
  return { id: `visitor-${service}-${date}-anon`, kind: "visitor", date, service, name: "", count };
}

export function clampVisitorCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(ANONYMOUS_VISITOR_MAX, Math.max(0, Math.floor(value)));
}

export function isVisitorRow(raw: unknown): boolean {
  return (raw as { kind?: unknown } | null | undefined)?.kind === "visitor";
}

/**
 * `afternoon_sessions` 테이블에 함께 저장할 때의 모양 (SQL 추가 실행이 필요 없도록 같은 테이블을 씀)
 *  - `memberIds: []` 와 `serviceType: "program"` 은 방문자 기능이 없는 이전 버전 화면이 아직 열려 있을 때를 위한 값:
 *    예배 출석 집계에도, 그날 오후 출석을 고칠 때의 정리 대상에도 들어가지 않아 지워지지 않음
 */
export function toVisitorRow(v: AttendanceVisitor) {
  return { ...v, type: "visitor", serviceType: PROGRAM_SERVICE, memberIds: [] as string[] };
}

/** 저장된 값 → 화면용 기록 (모양이 다른 줄은 버리고, 같은 id 는 하나만) */
export function normalizeAttendanceVisitors(...sources: unknown[]): AttendanceVisitor[] {
  const out = new Map<string, AttendanceVisitor>();
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const raw of source as Partial<AttendanceVisitor>[]) {
      if (!isVisitorRow(raw)) continue;
      if (typeof raw.id !== "string" || typeof raw.date !== "string") continue;
      if (raw.service !== "morning" && raw.service !== "afternoon") continue;
      const name = typeof raw.name === "string" ? raw.name : "";
      const count = name ? 1 : clampVisitorCount(Number(raw.count));
      if (count === 0) continue;
      out.set(raw.id, { id: raw.id, kind: "visitor", date: raw.date, service: raw.service, name, count });
    }
  }
  return Array.from(out.values());
}
