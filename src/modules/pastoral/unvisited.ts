import type { Member } from "@/modules/members/types";
import type { VisitationRecord } from "./types";

/** 미심방 판정 기간: 3개월 = 90일, 6개월 = 180일 */
export const UNVISITED_DAYS: Record<3 | 6, number> = { 3: 90, 6: 180 };

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function shiftISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

export interface UnvisitedItem {
  member: Member;
  /** 마지막 심방일 (없으면 null) */
  lastDate: string | null;
  /** 판정 기준일 = [마지막 심방일, 유효한 등록일, 새로 집계 기준일] 중 가장 최근 (없으면 null) */
  referenceDate: string | null;
}

/**
 * 장기 미심방 성도 계산 (심방 관리·다른 화면 공용 — 숫자가 항상 일치하도록 한 곳에서 계산)
 *  - 대상: 출석 성도 + 진행 중 새가족
 *  - 기준일: 마지막 심방일 · 유효한 교적 등록일(오늘 이전) · settings.unvisitedBaselineDate 중 가장 최근
 *  - 기준일로부터 90일(3개월) / 180일(6개월)이 지났거나 기준일이 전혀 없으면 미심방
 *  - 정렬: 기준일 없음 → 오래된 순 → 이름순
 *  기존 심방 기록은 건드리지 않습니다 (기준일만 조회 시 반영).
 */
export function computeUnvisitedMembers(
  members: Member[],
  visitations: Pick<VisitationRecord, "memberId" | "date">[],
  months: 3 | 6,
  baselineDate: string | undefined,
  todayISO: string
): UnvisitedItem[] {
  const cutoffISO = shiftISO(todayISO, -UNVISITED_DAYS[months]);
  const baseline =
    baselineDate && ISO_RE.test(baselineDate) && baselineDate <= todayISO
      ? baselineDate
      : null;

  const latestByMember = new Map<string, string>();
  for (const v of visitations) {
    if (!v.date) continue;
    const cur = latestByMember.get(v.memberId);
    if (!cur || v.date > cur) latestByMember.set(v.memberId, v.date);
  }

  const activePool = members.filter(
    (m) =>
      m.status === "출석" ||
      (m.status === "새가족" && m.newcomerStage !== "보류·중단")
  );

  return activePool
    .map((m) => {
      const lastDate = latestByMember.get(m.id) ?? null;
      const registered =
        m.registeredDate && ISO_RE.test(m.registeredDate) && m.registeredDate <= todayISO
          ? m.registeredDate
          : null;
      const referenceDate =
        [lastDate, registered, baseline]
          .filter((d): d is string => Boolean(d))
          .sort()
          .pop() ?? null;
      return { member: m, lastDate, referenceDate };
    })
    .filter((item) => !item.referenceDate || item.referenceDate <= cutoffISO)
    .sort((a, b) => {
      if (!a.referenceDate && !b.referenceDate) {
        return a.member.name.localeCompare(b.member.name, "ko");
      }
      if (!a.referenceDate) return -1;
      if (!b.referenceDate) return 1;
      const d = a.referenceDate.localeCompare(b.referenceDate);
      return d !== 0 ? d : a.member.name.localeCompare(b.member.name, "ko");
    });
}
