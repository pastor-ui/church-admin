import type { Program } from "@/modules/programs/types";
import type { AfternoonAttendanceSession } from "./types";

/** 오후예배에서 지금 체크할 대상 (양육 과정 몇 강 / 일반 오후예배) */
export interface AfternoonTarget {
  mode: "program" | "general";
  programId: string;
  lesson: number;
}

/** 아직 기록이 없는 다음 강의 번호 (없으면 undefined) */
export function nextOpenLesson(
  program: Program | undefined,
  sessions: AfternoonAttendanceSession[],
  afterLesson = 0
): number | undefined {
  if (!program) return undefined;
  const recorded = new Set(
    sessions
      .filter((s) => s.type === "program" && s.programId === program.id && s.memberIds.length > 0)
      .map((s) => s.lessonNumber)
  );
  for (let n = afterLesson + 1; n <= program.totalLessons; n += 1) {
    if (!recorded.has(n)) return n;
  }
  return undefined;
}

/**
 * 날짜별 기본 체크 대상
 *  - 그날 기록이 있으면 그 기록 그대로
 *  - 없으면 실제로 진행된 가장 최근 주일에 이어서(오후예배 없음·기록 없는 주일은 건너뜀): 같은 과정의 다음 강의, 일반 오후예배였거나 과정이 끝났으면 일반 오후예배
 *    (지난 강의를 그대로 두면 새 주일 출석이 지난 강의로 잘못 기록됨)
 *  - allSessions: 이미 기록된 강의를 건너뛸 때 볼 전체 기록 (따로 기록한 과정 출석 포함)
 */
export function defaultAfternoonTarget(
  date: string,
  sessions: AfternoonAttendanceSession[],
  programs: Program[],
  allSessions: AfternoonAttendanceSession[] = sessions
): AfternoonTarget {
  const held = sessions
    .filter((s) => s.memberIds.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const sameDay = held.filter((s) => s.date === date);
  const sameDayProgram = sameDay.find((s) => s.type === "program");
  if (sameDayProgram?.programId && sameDayProgram.lessonNumber) {
    return {
      mode: "program",
      programId: sameDayProgram.programId,
      lesson: sameDayProgram.lessonNumber,
    };
  }

  const earlier = held.filter((s) => s.date < date);
  const lastProgram = earlier.find((s) => s.type === "program");
  const program = programs.find((p) => p.id === lastProgram?.programId) ?? programs[0];
  const lastLesson = program?.id === lastProgram?.programId ? lastProgram?.lessonNumber ?? 0 : 0;
  const next = nextOpenLesson(program, allSessions, lastLesson);
  const general =
    sameDay.length > 0 || earlier[0]?.type === "general" || next === undefined;
  return {
    mode: general ? "general" : "program",
    programId: program?.id ?? "",
    lesson: next ?? program?.totalLessons ?? 1,
  };
}
