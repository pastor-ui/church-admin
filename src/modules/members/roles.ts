/**
 * 직분 목록 · 교역자(목회자) 구분 공통 규칙
 *
 *  - 직분 목록은 교회 설정(settings.memberRoles)에 순서대로 저장되며, 교회 설정 > 직분 관리에서
 *    추가·수정·삭제·순서 변경할 수 있습니다. (church_meta settings JSONB → SQL 패치 불필요)
 *  - isClergy 가 켜진 직분(기본: 목사 · 사모 · 강도사 · 전도사)은 일반 목장에 배정하지 않고
 *    '목회자'로 따로 묶어 출석 체크·교적 정렬에 표시합니다.
 */

export interface MemberRoleItem {
  name: string;
  /** 교역자 직분 — 목장 대신 '목회자'로 관리 */
  isClergy?: boolean;
}

export const PASTOR_FAMILY_LABEL = "목회자";
/**
 * 앱이 자동으로 쓰는 직분 이름 (새 성도의 기본 직분 · 새가족 정착 시 성도로 전환)
 * — 이름을 바꾸면 새로 등록하는 성도와 어긋나므로 교회 설정에서 이름 수정만 막음
 */
export const FIXED_ROLE_NAMES: ReadonlySet<string> = new Set(["성도", "새가족"]);
export const UNASSIGNED_GROUP_LABEL = "미배정";

/**
 * 직분 목록 1회 정리 버전
 *  - 1: 기존 교역자 직분 이관
 *  - 2: 학생 · 어린이 직분 보강 (청년 다음, 없으면 새가족 앞)
 */
export const MEMBER_ROLE_VERSION = 2;

export const DEFAULT_MEMBER_ROLE_ITEMS: MemberRoleItem[] = [
  { name: "목사", isClergy: true },
  { name: "사모", isClergy: true },
  { name: "강도사", isClergy: true },
  { name: "전도사", isClergy: true },
  { name: "장로" },
  { name: "권사" },
  { name: "안수집사" },
  { name: "서리집사" },
  { name: "성도" },
  { name: "청년" },
  { name: "학생" },
  { name: "어린이" },
  { name: "새가족" },
];

/**
 * 저장된 직분 목록에 학생 · 어린이가 없으면 보강 (기존 순서·교역자 설정 유지)
 *  - 청년 바로 다음 → 없으면 새가족 바로 앞 → 둘 다 없으면 맨 뒤
 */
export function ensureYouthRoles(items: MemberRoleItem[]): MemberRoleItem[] {
  const out = [...items];
  const missing = ["학생", "어린이"].filter((n) => !out.some((i) => i.name === n));
  if (missing.length === 0) return out;
  // 이미 있는 학생 뒤에 어린이, 또는 청년 뒤
  let insertAt = -1;
  const studentIdx = out.findIndex((i) => i.name === "학생");
  const youthIdx = out.findIndex((i) => i.name === "청년");
  const newcomerIdx = out.findIndex((i) => i.name === "새가족");
  if (studentIdx >= 0) insertAt = studentIdx + 1;
  else if (youthIdx >= 0) insertAt = youthIdx + 1;
  else if (newcomerIdx >= 0) insertAt = newcomerIdx;
  else insertAt = out.length;
  out.splice(insertAt, 0, ...missing.map((name) => ({ name })));
  return out;
}

const DEFAULT_CLERGY_NAMES = new Set(
  DEFAULT_MEMBER_ROLE_ITEMS.filter((r) => r.isClergy).map((r) => r.name)
);

type RoleSettings = { memberRoles?: MemberRoleItem[] } | null | undefined;

/** 저장된 직분 목록 정규화 (빈 이름·중복 제거) */
export function normalizeMemberRoleItems(raw: unknown): MemberRoleItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: MemberRoleItem[] = [];
  for (const item of raw) {
    const name =
      typeof item === "string"
        ? item.trim()
        : item && typeof item === "object" && typeof (item as MemberRoleItem).name === "string"
        ? (item as MemberRoleItem).name.trim()
        : "";
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const isClergy =
      typeof item === "object" && item !== null
        ? (item as MemberRoleItem).isClergy === true
        : DEFAULT_CLERGY_NAMES.has(name);
    out.push(isClergy ? { name, isClergy: true } : { name });
  }
  return out.length > 0 ? out : undefined;
}

/** 교회 설정의 직분 목록 (없으면 기본 목록) */
export function getMemberRoleItems(settings: RoleSettings): MemberRoleItem[] {
  const items = normalizeMemberRoleItems(settings?.memberRoles);
  return items ?? DEFAULT_MEMBER_ROLE_ITEMS;
}

/** 직분 선택지 — 설정 목록 + 교적에서 쓰이지만 목록에 없는 직분(뒤에 덧붙임) */
export function getMemberRoleOptions(
  settings: RoleSettings,
  members?: { role: string }[]
): string[] {
  const names = getMemberRoleItems(settings).map((r) => r.name);
  if (members) {
    const extra = new Set<string>();
    for (const m of members) {
      const r = (m.role ?? "").trim();
      if (r && !names.includes(r)) extra.add(r);
    }
    names.push(...Array.from(extra).sort((a, b) => a.localeCompare(b, "ko")));
  }
  return names;
}

/** 교역자 직분 여부 (목사 · 사모 · 강도사 · 전도사 등) */
export function isClergyRole(role: string | undefined, settings?: RoleSettings): boolean {
  const r = (role ?? "").trim();
  if (!r) return false;
  const item = getMemberRoleItems(settings).find((i) => i.name === r);
  if (item) return item.isClergy === true;
  return DEFAULT_CLERGY_NAMES.has(r) || r.endsWith("목사") || r.endsWith("전도사");
}

/** 직분 정렬 순위 (설정 목록 순서, 목록에 없으면 맨 뒤) */
export function getRoleRank(role: string | undefined, settings?: RoleSettings): number {
  const items = getMemberRoleItems(settings);
  const idx = items.findIndex((i) => i.name === (role ?? "").trim());
  return idx >= 0 ? idx : items.length + 1;
}

/**
 * 옛 교적 프로그램(목회21) 직분 표기 → 앱 직분 (교역자만)
 *  담임·부·원로·은퇴목사 → 목사 / 전임·교육전도사 → 전도사 / 사모 · 강도사는 그대로
 */
export function mapLegacyClergyTitle(title: string | undefined): string | null {
  const t = (title ?? "").trim();
  if (!t) return null;
  if (t === "사모") return "사모";
  if (t === "강도사") return "강도사";
  if (t.endsWith("목사")) return "목사";
  if (t.endsWith("전도사")) return "전도사";
  return null;
}

/** 목회 노트의 '목회21 직분: ○○' 표기에서 교역자 직분 추출 */
export function extractLegacyClergyRole(pastoralNote: string | undefined): string | null {
  const m = /목회21 직분:\s*([^\s/]+)/.exec(pastoralNote ?? "");
  return m ? mapLegacyClergyTitle(m[1]) : null;
}
