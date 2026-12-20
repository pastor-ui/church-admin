import type { Member } from "@/modules/members/types";

/**
 * 공동명의(부부·가족) 헌금자 표기 해석 공용 헬퍼
 *  - `김영희, 홍길동` · `홍길동·김영희` · `홍길동/김영희` · `홍길동 김영희` · `홍길동 가정`
 *    처럼 두 사람 이상을 적은 문자열을 교적 성도와 대조해 내부 성도 공동명의로 연결
 *  - 부부(배우자 연결)면 표기는 항상 `남편·아내` 순 (성별 정보가 없으면 입력·선택 순서 유지)
 *  - 일치하는 성도가 하나라도 있으면 외부 후원자로 자동 등록하지 않음
 */

const EXPLICIT_SEPARATOR = /[,，·・/&+]/;
const ANY_SEPARATOR = /[,，·・/&+]|\s+/;

const isLiving = (m: Member) => m.status !== "소천";

/** 배우자로 연결된(살아 있는) 성도 */
export function findSpouse(member: Member, members: Member[]): Member | undefined {
  const link = member.familyLinks.find((fl) => fl.relation === "배우자");
  if (!link) return undefined;
  return members.find((m) => m.id === link.memberId && isLiving(m));
}

export function areSpouses(a: Member, b: Member): boolean {
  return (
    a.familyLinks.some((fl) => fl.relation === "배우자" && fl.memberId === b.id) ||
    b.familyLinks.some((fl) => fl.relation === "배우자" && fl.memberId === a.id)
  );
}

/** 부부 표기 순서: 남편 → 아내 (성별이 같거나 알 수 없으면 주어진 순서 유지) */
export function orderCouple(first: Member, second: Member): [Member, Member] {
  if (first.gender === "여" && second.gender === "남") return [second, first];
  return [first, second];
}

/** 선택한 성도 기준 부부 공동명의 표기 (`남편·아내`) — 배우자가 없으면 null */
export function getCoupleLabel(
  member: Member,
  members: Member[]
): { label: string; husband: Member; wife: Member; spouse: Member } | null {
  const spouse = findSpouse(member, members);
  if (!spouse) return null;
  const [a, b] = orderCouple(member, spouse);
  return { label: `${a.name}·${b.name}`, husband: a, wife: b, spouse };
}

export interface JointDonorResolution {
  /** 대표 헌금자(영수증 귀속 1인) */
  primary: Member;
  /** 주보·공동명의 표기 (예: 홍길동·김영희) */
  bulletinName: string;
  /** 연결된 내부 성도 ID (표기 순서) */
  memberIds: string[];
}

/**
 * 여러 사람을 적은 헌금자 문자열 → 내부 성도 공동명의 해석
 *  - 쉼표·가운뎃점·슬래시 등 명시적 구분자: 한 명이라도 성도와 일치하면 내부 성도로 연결
 *  - 공백만으로 나눈 경우: 모든 이름이 성도와 일치할 때만 (외부 단체명 `OO 교회` 보호)
 *  - 한 사람 + `가정`: 그 성도로 연결, 표기는 입력 그대로
 *  - 해석할 수 없으면 null
 */
export function resolveJointMembers(
  raw: string,
  members: Member[]
): JointDonorResolution | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const householdSuffix = /\s*가정$/.test(trimmed);
  const body = trimmed.replace(/\s*가정$/, "").trim();
  const hasExplicit = EXPLICIT_SEPARATOR.test(body);
  const tokens = body
    .split(ANY_SEPARATOR)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length < 2) {
    if (!householdSuffix || tokens.length === 0) return null;
    const single = members.find((m) => m.name === tokens[0] && isLiving(m));
    return single
      ? { primary: single, bulletinName: trimmed, memberIds: [single.id] }
      : null;
  }

  // 같은 이름이 여럿이면 함께 적힌 다른 이름과 배우자로 연결된 성도를 우선
  const candidatesByToken = tokens.map((t) =>
    members.filter((m) => m.name === t && isLiving(m))
  );
  const matched: (Member | undefined)[] = candidatesByToken.map((list, idx) => {
    if (list.length <= 1) return list[0];
    const others = candidatesByToken.flatMap((l, j) => (j === idx ? [] : l));
    return list.find((m) => others.some((o) => areSpouses(m, o))) ?? list[0];
  });

  const matchedCount = matched.filter(Boolean).length;
  if (matchedCount === 0) return null;
  if (!hasExplicit && matchedCount !== tokens.length) return null;

  // 두 사람이 모두 성도이고 부부면 `남편·아내` 순으로 정규화
  if (tokens.length === 2 && matched[0] && matched[1] && areSpouses(matched[0], matched[1])) {
    const [h, w] = orderCouple(matched[0], matched[1]);
    return {
      primary: h,
      bulletinName: householdSuffix ? `${h.name}·${w.name} 가정` : `${h.name}·${w.name}`,
      memberIds: [h.id, w.id],
    };
  }

  const primary = matched.find(Boolean) as Member;
  const label = tokens.join("·");
  return {
    primary,
    bulletinName: householdSuffix ? `${label} 가정` : label,
    memberIds: matched.filter((m): m is Member => Boolean(m)).map((m) => m.id),
  };
}

/** 부부 공동명의가 기본값인 헌금 항목 (십일조·감사헌금) — 확정 계정 ID 또는 이름으로 판정 */
const COUPLE_DEFAULT_CATEGORY_IDS = new Set(["off-tithe", "off-thanks"]);
const COUPLE_DEFAULT_CATEGORY_NAMES = new Set(["십일조", "감사헌금"]);

export function isCoupleDefaultOfferingCategory(
  cat: { id: string; name: string } | undefined | null
): boolean {
  if (!cat) return false;
  return (
    COUPLE_DEFAULT_CATEGORY_IDS.has(cat.id) ||
    COUPLE_DEFAULT_CATEGORY_NAMES.has(cat.name.trim())
  );
}
