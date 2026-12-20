export interface SundayMorningAttendance {
  date: string; // YYYY-MM-DD
  memberIds: string[];
}

/** "none" = 오후예배 없음(휴회). title 에 사유, memberIds 는 항상 빈 배열 */
export type AfternoonSessionType = "general" | "program" | "none";

export interface AfternoonAttendanceSession {
  id: string;
  date: string; // YYYY-MM-DD
  type: AfternoonSessionType;
  /**
   * 예배 구분 키 — 없으면 `afternoon`(보조 예배, 기존 기록 전부).
   * `program` = 예배와 따로 기록한 양육 과정 출석. 수요예배(`wednesday`)·금요기도회(`friday`) 등
   * 새 예배는 DB 변경 없이 새 문자열 키로 추가할 수 있음 (data jsonb 안에 저장)
   */
  serviceType?: string;
  programId?: string;
  lessonNumber?: number;
  title?: string;
  memberIds: string[];
}

/** 주일 오전예배 다음의 보조 예배(오후예배) 기본 키 */
export const SECONDARY_SERVICE = "afternoon";
/** 보조 예배와 따로 기록한 양육 과정 출석 키 */
export const PROGRAM_SERVICE = "program";

export function getSessionService(session: Pick<AfternoonAttendanceSession, "serviceType">): string {
  return session.serviceType || SECONDARY_SERVICE;
}

/** 보조 예배(오후예배) 통계에 들어가는 기록만 — 따로 기록한 양육 과정·다른 예배는 제외 */
export function secondaryServiceSessions(
  sessions: AfternoonAttendanceSession[]
): AfternoonAttendanceSession[] {
  return sessions.some((s) => getSessionService(s) !== SECONDARY_SERVICE)
    ? sessions.filter((s) => getSessionService(s) === SECONDARY_SERVICE)
    : sessions;
}

/**
 * 오후예배 없음(휴회) — 새 테이블 없이 afternoonSessions 에 type "none" 한 줄로 저장
 *  → 클라우드 동기화·권한·JSON 백업/복원이 오후예배 출석과 똑같이 적용됨
 */
export const AFTERNOON_OFF_LABEL = "오후예배 없음";
export const AFTERNOON_OFF_REASONS = [
  "공동의회",
  "성탄·절기",
  "명절",
  "야외예배",
  "특별행사",
] as const;

export function buildAfternoonOff(date: string, reason = ""): AfternoonAttendanceSession {
  return {
    id: `af-none-${date}`, // 결정적 ID: 여러 기기에서 눌러도 하루에 한 줄
    date,
    type: "none",
    title: reason.trim() || undefined,
    memberIds: [],
  };
}

/** 오후예배 없음으로 기록된 날짜 → 사유. 같은 날 출석 체크된 성도가 있으면 출석 기록이 우선 */
export function getAfternoonOffMap(
  allSessions: AfternoonAttendanceSession[]
): Map<string, string> {
  const sessions = secondaryServiceSessions(allSessions);
  const held = new Set(sessions.filter((s) => s.memberIds.length > 0).map((s) => s.date));
  return new Map(
    sessions
      .filter((s) => s.type === "none" && !held.has(s.date))
      .map((s) => [s.date, s.title?.trim() ?? ""])
  );
}

/** 화면 보조 줄: "공동의회 · 휴회" / 사유가 없으면 "오후예배 휴회" */
export function afternoonOffNote(reason: string): string {
  return reason ? `${reason} · 휴회` : "오후예배 휴회";
}

/**
 * 목장 리더 → 담임목사 단방향 보고
 * - absence: 해당 주일 결석 사유 1줄 (memberId 필수)
 * - prayer: 목장 기도제목 1줄 (목장 단위, memberId 없음)
 */
export type LeaderReportKind = "absence" | "prayer";

export interface LeaderReport {
  id: string; // 결정적 ID: lr-{kind}-{date}-{memberId | groupId}
  date: string; // 기준 주일 YYYY-MM-DD
  groupId: string; // 보고한 목장
  memberId?: string; // 결석 사유일 때 대상 성도
  kind: LeaderReportKind;
  text: string; // 한 줄 내용
  authorName: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export function buildLeaderReportId(input: {
  kind: LeaderReportKind;
  date: string;
  groupId: string;
  memberId?: string;
}): string {
  return `lr-${input.kind}-${input.date}-${
    input.kind === "absence" ? input.memberId ?? input.groupId : input.groupId
  }`;
}

/**
 * 출석 완료 — 날짜·예배별로 출석 명단을 확정 보기(읽기 전용)로 바꿈 (4-2.43, 4-2.44)
 *  - scope "church": 담임목사 화면의 완료. 목장 리더의 본인 목장 입력은 막지 않음
 *  - scope "group" : 목장 리더 화면의 본인 목장 주일 오전 완료. 담임목사 입력은 막지 않음
 *  - 저장: 새 테이블 없이 `leader_reports`(group_id 별 권한)에 kind "lock" 행으로 저장
 */
/** `morning` · `afternoon` 외의 예배(수요예배·과정 출석 등)도 문자열 키로 확장 가능 */
export type AttendanceService = "morning" | "afternoon" | (string & {});

export interface AttendanceLock {
  id: string; // 결정적 ID: lock-{service}-{date}-{scope}-{groupId}
  kind: "lock";
  date: string; // YYYY-MM-DD
  service: AttendanceService;
  scope: "church" | "group";
  groupId: string;
  lockedAt: string; // ISO
  lockedBy: string;
}

/** 교회 전체 완료 행의 groupId (실제 목장이 아님) */
const CHURCH_LOCK_GROUP = "_church";

export function buildAttendanceLock(input: {
  date: string;
  service: AttendanceService;
  /** 있으면 그 목장만, 없으면 교회 전체 */
  groupId?: string;
  lockedBy: string;
}): AttendanceLock {
  const { date, service, groupId, lockedBy } = input;
  const scope = groupId ? "group" : "church";
  const gid = groupId ?? CHURCH_LOCK_GROUP;
  return {
    id: `lock-${service}-${date}-${scope}-${gid}`,
    kind: "lock",
    date,
    service,
    scope,
    groupId: gid,
    lockedAt: new Date().toISOString(),
    lockedBy,
  };
}

/**
 * 출석 완료 여부 — 담임목사와 목장 리더의 완료는 서로 독립
 *  - groupId 없음(null): 담임목사 화면의 예배 전체 완료만
 *  - groupId 있음: 그 목장 리더가 누른 완료만
 */
export function isAttendanceLocked(
  locks: AttendanceLock[],
  date: string,
  service: AttendanceService,
  groupId?: string | null
): boolean {
  return locks.some(
    (l) =>
      l.date === date &&
      l.service === service &&
      (groupId == null
        ? l.scope === "church"
        : l.scope === "group" && l.groupId === groupId)
  );
}

export function normalizeAttendanceLocks(raw: unknown): AttendanceLock[] {
  if (!Array.isArray(raw)) return [];
  return (raw as AttendanceLock[]).filter(
    (l) =>
      l &&
      l.kind === "lock" &&
      typeof l.id === "string" &&
      typeof l.date === "string" &&
      typeof l.groupId === "string" &&
      typeof l.service === "string" &&
      l.service !== "" &&
      (l.scope === "church" || l.scope === "group")
  );
}
