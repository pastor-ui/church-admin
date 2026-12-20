import {
  isClergyRole,
  PASTOR_FAMILY_LABEL,
  UNASSIGNED_GROUP_LABEL,
  type MemberRoleItem,
} from "@/modules/members/roles";
import type { Member } from "@/modules/members/types";
import type { CellGroup } from "./types";

export interface MemberAffiliation {
  /** 목회자 `clergy` · 새가족 `newcomer` · 미배정 `unassigned` · 그 외 소그룹 ID */
  key: string;
  name: string;
  color: string;
  /** 소그룹순 정렬: 목회자 → 교회 설정의 소그룹 순서 → 새가족 → 미배정 */
  rank: number;
}

/** 출석표에 표시할 소속 (교역자는 소그룹 대신 `목회자`, 장결자는 보관 중인 소속 그룹) */
export function getMemberAffiliation(
  member: Pick<Member, "status" | "role" | "cellGroupId" | "previousGroupId">,
  cellGroups: CellGroup[],
  settings?: { memberRoles?: MemberRoleItem[] } | null
): MemberAffiliation {
  if (member.status === "새가족") {
    return { key: "newcomer", name: "새가족", color: "emerald", rank: cellGroups.length + 1 };
  }
  if (isClergyRole(member.role, settings)) {
    return { key: "clergy", name: PASTOR_FAMILY_LABEL, color: "slate", rank: -1 };
  }
  const groupId = member.cellGroupId || member.previousGroupId;
  const index = cellGroups.findIndex((g) => g.id === groupId);
  if (index < 0) {
    return {
      key: "unassigned",
      name: UNASSIGNED_GROUP_LABEL,
      color: "slate",
      rank: cellGroups.length + 2,
    };
  }
  const group = cellGroups[index];
  return { key: group.id, name: group.name, color: group.color, rank: index };
}
