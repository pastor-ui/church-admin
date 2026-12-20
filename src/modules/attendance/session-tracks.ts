import {
  getSessionService,
  PROGRAM_SERVICE,
  SECONDARY_SERVICE,
  type AfternoonAttendanceSession,
} from "./types";

/**
 * 보조 예배 · 양육 과정 출석을 다루는 방식
 *  - integrated : 기본값. 하루에 한 기록(일반 예배 또는 몇 강) — 예배 출석과 과정 도장이 함께 남음
 *  - service    : 분리 운영의 보조 예배 탭. 예배 출석만 다룸
 *  - program    : 분리 운영의 양육 과정 탭. 과정마다 따로, 요일 상관없이 기록
 */
export type AttendanceTrack = "integrated" | "service" | "program";

/**
 * 통합으로 기록된 하루(몇 강 = 예배 출석)를 예배 기록과 과정 기록 두 줄로 나눔.
 * 분리 운영에서 그 날짜를 처음 고칠 때만 사용 → 명단은 양쪽에 그대로 남고, 이후 서로 덮어쓰지 않음
 */
export function splitIntegratedDay(
  sessions: AfternoonAttendanceSession[],
  date: string
): AfternoonAttendanceSession[] {
  const legacy = sessions.filter(
    (s) => s.date === date && s.type === "program" && getSessionService(s) !== PROGRAM_SERVICE
  );
  if (legacy.length === 0) return sessions;
  const general = sessions.find(
    (s) => s.date === date && s.type === "general" && getSessionService(s) !== PROGRAM_SERVICE
  );
  const memberIds = Array.from(
    new Set([...(general?.memberIds ?? []), ...legacy.flatMap((s) => s.memberIds)])
  );
  const service: AfternoonAttendanceSession = general
    ? { ...general, memberIds }
    : {
        id: `af-gen-${date}-split`,
        date,
        type: "general",
        title: "일반 오후예배",
        memberIds,
      };
  return [
    ...sessions
      .filter((s) => s !== general)
      .map((s) => (legacy.includes(s) ? { ...s, serviceType: PROGRAM_SERVICE } : s)),
    ...(memberIds.length > 0 ? [service] : []),
  ];
}

/** 이 방식에서 고칠 그날 기록(day)과 절대 건드리지 않을 나머지(rest) */
export function takeTrackDay(
  sessions: AfternoonAttendanceSession[],
  date: string,
  track: AttendanceTrack,
  programId?: string
): { day: AfternoonAttendanceSession[]; rest: AfternoonAttendanceSession[] } {
  const base = track === "integrated" ? sessions : splitIntegratedDay(sessions, date);
  const inTrack = (s: AfternoonAttendanceSession) =>
    s.date === date &&
    (track === "program"
      ? getSessionService(s) === PROGRAM_SERVICE && s.programId === programId
      : getSessionService(s) !== PROGRAM_SERVICE);
  return { day: base.filter(inTrack), rest: base.filter((s) => !inTrack(s)) };
}

/** 출석 체크 화면에서 이 방식으로 보여 줄 기록만 골라냄 (저장된 기록은 그대로) */
export function projectTrackSessions(
  sessions: AfternoonAttendanceSession[],
  track: AttendanceTrack,
  programId?: string
): AfternoonAttendanceSession[] {
  if (track === "program") {
    return sessions.filter((s) => s.type === "program" && s.programId === programId);
  }
  const service = sessions.filter((s) => getSessionService(s) !== PROGRAM_SERVICE);
  if (track === "integrated") return service;
  // 통합 시절의 "몇 강" 기록도 예배 탭에서는 예배 출석으로 보여 줌
  return service.map((s) =>
    s.type === "program"
      ? { ...s, type: "general" as const, title: undefined, programId: undefined, lessonNumber: undefined }
      : s
  );
}

/**
 * 출석 완료(잠금)에 쓰는 예배 구분 키 — 과정 출석은 과정마다 따로 완료.
 * 통합 시절에 함께 완료한 날짜의 과정 기록은 나뉘기 전까지 그 완료를 그대로 따름
 */
export function trackLockService(
  track: AttendanceTrack,
  sessions: AfternoonAttendanceSession[],
  date: string,
  programId?: string
): string {
  if (track !== "program") return SECONDARY_SERVICE;
  const legacy = sessions.some(
    (s) =>
      s.date === date &&
      s.type === "program" &&
      s.programId === programId &&
      getSessionService(s) !== PROGRAM_SERVICE
  );
  return legacy ? SECONDARY_SERVICE : `${PROGRAM_SERVICE}-${programId ?? ""}`;
}
