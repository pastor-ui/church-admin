import type { Member } from "@/modules/members/types";
import type { CellGroup } from "./types";

/**
 * 새가족 전용 그룹(기본 이름 `새가족팀`) 판별과 `숨김(미운영)` 처리
 *
 *  - 전용 그룹은 이름이 아니라 고유 ID·전용 표시(isNewcomerTeam)로 구분 → 교회마다 이름을 자유롭게 바꿀 수 있음
 *  - 숨김이면 그룹 정보와 섬김이 배정은 저장 데이터에 그대로 두고, 화면용 데이터에서만
 *    그룹을 빼고 섬김이를 `미배정`으로 보여 줌 (모든 화면에 한 번에 적용)
 */

export const NEWCOMER_TEAM_GROUP_ID = "cg-newcomer-team";
export const DEFAULT_NEWCOMER_TEAM_NAME = "새가족팀";

export function isNewcomerTeamGroup(
  group: Pick<CellGroup, "id" | "isNewcomerTeam"> | undefined | null
): boolean {
  return Boolean(group && (group.isNewcomerTeam || group.id === NEWCOMER_TEAM_GROUP_ID));
}

/** 저장 자료에서 전용 그룹 표시 채우기 — 표시·ID가 없는 옛 자료만 기본 이름으로 찾음 */
export function markNewcomerTeam(groups: CellGroup[]): CellGroup[] {
  const known = groups.some((g) => isNewcomerTeamGroup(g));
  return groups.map((g) =>
    isNewcomerTeamGroup(g) ||
    (!known && String(g.name ?? "").trim() === DEFAULT_NEWCOMER_TEAM_NAME)
      ? { ...g, isNewcomerTeam: true }
      : g
  );
}

export function isHiddenGroup(
  group: Pick<CellGroup, "id" | "isNewcomerTeam" | "isHidden">
): boolean {
  return group.isHidden === true && isNewcomerTeamGroup(group);
}

/** 그룹을 지정하지 않았을 때의 기본 소속: 첫 일반 그룹 → 사용 중인 첫 그룹 */
export function getDefaultGroupId(groups: CellGroup[]): string {
  return (
    groups.find((g) => !isNewcomerTeamGroup(g))?.id ??
    groups.find((g) => !isHiddenGroup(g))?.id ??
    ""
  );
}

/** 화면용 데이터에서 숨긴 그룹 빼기 (숨긴 그룹이 없으면 받은 객체 그대로) */
export function withoutHiddenGroups<T extends { cellGroups: CellGroup[]; members: Member[] }>(
  data: T
): T {
  const hidden = new Set(data.cellGroups.filter(isHiddenGroup).map((g) => g.id));
  if (hidden.size === 0) return data;
  return {
    ...data,
    cellGroups: data.cellGroups.filter((g) => !hidden.has(g.id)),
    members: data.members.map((m) =>
      hidden.has(m.cellGroupId) ? { ...m, cellGroupId: "" } : m
    ),
  };
}

export interface HiddenGroupInfo {
  group: CellGroup;
  /** 보관 중인 섬김이(출석) 수 */
  memberCount: number;
}

/** 교회 설정 목록용: 숨긴 그룹과 보관 중인 섬김이 수 */
export function listHiddenGroups(data: {
  cellGroups: CellGroup[];
  members: Member[];
}): HiddenGroupInfo[] {
  return data.cellGroups.filter(isHiddenGroup).map((group) => ({
    group,
    memberCount: data.members.filter((m) => m.status === "출석" && m.cellGroupId === group.id)
      .length,
  }));
}

/**
 * 숨긴 그룹의 섬김이를 수정할 때 보관 중인 소속 지키기
 *  - 화면에는 `미배정`으로 보이므로, 전화번호만 고쳐 저장해도 빈 소속이 함께 넘어옴
 *  - 다른 그룹을 직접 고른 경우에는 그 선택을 그대로 따름
 */
export function keepHiddenAssignment(
  patch: Partial<Member>,
  current: Member,
  groups: CellGroup[]
): Partial<Member> {
  const groupId = current.cellGroupId;
  if (!groupId || !groups.some((g) => g.id === groupId && isHiddenGroup(g))) return patch;
  const next = { ...patch };
  if (next.cellGroupId === "") delete next.cellGroupId;
  if (next.previousGroupId === "") next.previousGroupId = groupId;
  return next;
}
