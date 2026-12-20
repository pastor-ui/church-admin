import { isClergyRole } from "@/modules/members/roles";
import type { MemberRoleItem } from "@/modules/members/roles";

type RosterMember = { status: string; cellGroupId?: string; role: string };

/**
 * 목장 재적(출석 카드·통계·편성 공통): 출석 중이고 그 목장 소속이며 교역자가 아닌 성도
 *  - 교역자(목회자 직분)는 어느 목장의 리더로 지정되어 있어도 '목회자'로만 집계 → 목장 인원·출석률에 중복 합산하지 않음
 */
export function isCellRosterMember(
  m: RosterMember,
  groupId: string,
  settings?: { memberRoles?: MemberRoleItem[] } | null
): boolean {
  return (
    m.status === "출석" &&
    m.cellGroupId === groupId &&
    !isClergyRole(m.role, settings)
  );
}
