/**
 * 목장 리더(목자) 판별 — CellGroup.leaderName(자유 입력)과 성도 이름을 비교합니다.
 *  - `김철수`, `김철수 집사`, `김철수·이영희`(부부 리더) 모두 지원
 */

const ROLE_SUFFIX =
  /(목사|강도사|전도사|사모|장로|권사|안수집사|시무집사|서리집사|집사|성도|청년|목자|리더|님)$/;

export function getLeaderNameTokens(leaderName: string | undefined | null): string[] {
  if (!leaderName) return [];
  return leaderName
    .split(/[·・,/&+\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      const stripped = t.replace(ROLE_SUFFIX, "");
      return stripped.length >= 2 ? stripped : t;
    });
}

/** 이 목장의 리더(목자) 여부 */
export function isCellGroupLeader(
  memberName: string,
  leaderName: string | undefined | null
): boolean {
  const name = memberName.trim();
  if (!name) return false;
  return getLeaderNameTokens(leaderName).includes(name);
}

/** 리더를 맨 앞으로 (리더 이름 순서 유지), 나머지는 기존 순서 그대로 */
export function putLeadersFirst<T extends { name: string }>(
  list: T[],
  leaderName: string | undefined | null
): T[] {
  const tokens = getLeaderNameTokens(leaderName);
  if (tokens.length === 0) return list;
  const leaders: T[] = [];
  for (const t of tokens) {
    for (const m of list) {
      if (m.name.trim() === t && !leaders.includes(m)) leaders.push(m);
    }
  }
  if (leaders.length === 0) return list;
  return [...leaders, ...list.filter((m) => !leaders.includes(m))];
}
