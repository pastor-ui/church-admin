/**
 * 직분 목록 · 교역자(목회자) 구분 공통 규칙
 *
 *  - 직분 목록은 교회 설정(settings.memberRoles)에 순서대로 저장되며, 교회 설정 > 직분 관리에서
 *    추가·수정·삭제·순서 변경할 수 있습니다. (church_meta settings JSONB → SQL 패치 불필요)
 *  - isClergy 가 켜진 직분(기본: 목사 · 사모 · 강도사 · 전도사)은 일반 목장에 배정하지 않고
 *    '목회자'로 따로 묶어 출석 체크·교적 정렬에 표시합니다.
 *  - isOfficer 는 '제직회 포함' 여부입니다. 값이 없으면(예전 설정) 직분 이름으로 기본값을 정합니다
 *    (목사 · 장로 · 권사 · 안수집사 · 시무집사 · 서리집사 · 집사 → 포함). 직분 관리에서 한 번 저장하면
 *    값이 직분에 함께 저장되므로 이름을 바꿔도 제직회 명부에서 빠지지 않습니다.
 */

export interface MemberRoleItem {
  name: string;
  /** 교역자 직분 — 목장 대신 '목회자'로 관리 */
  isClergy?: boolean;
  /** 제직회 포함 — 없으면 isDefaultOfficerRoleName(이름)으로 결정 */
  isOfficer?: boolean;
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

/**
 * 직분 이름으로 정하는 기본 제직 여부 (제직회 포함 값이 아직 없는 기존 설정·목록에 없는 직분용)
 *  - 포함: 목사(담임·부·협동목사 등) · 장로(시무장로 등) · 권사(시무권사 등) · 안수집사 · 시무집사 · 서리집사 · 집사
 *  - 미포함: 전도사 · 강도사 · 사모 · 성도 · 청년 · 학생 · 어린이 · 새가족 등 나머지
 */
export function isDefaultOfficerRoleName(role: string | undefined): boolean {
  const r = (role ?? "").trim();
  if (!r) return false;
  return r.includes("목사") || r.includes("장로") || r.includes("권사") || r.endsWith("집사");
}

/** 직분 항목의 제직회 포함 여부 (저장된 값 우선, 없으면 이름 기준 기본값) */
export function isOfficerRoleItem(item: MemberRoleItem): boolean {
  return typeof item.isOfficer === "boolean" ? item.isOfficer : isDefaultOfficerRoleName(item.name);
}

/** 직분 항목 만들기 — 꺼진 교역자 값은 생략, 제직회 포함 값은 지정했을 때만 저장 (설정 JSON 하위 호환) */
export function buildMemberRoleItem(
  name: string,
  opts: { isClergy?: boolean; isOfficer?: boolean } = {}
): MemberRoleItem {
  const item: MemberRoleItem = { name };
  if (opts.isClergy) item.isClergy = true;
  if (typeof opts.isOfficer === "boolean") item.isOfficer = opts.isOfficer;
  return item;
}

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
    const rawOfficer =
      typeof item === "object" && item !== null ? (item as MemberRoleItem).isOfficer : undefined;
    out.push(
      buildMemberRoleItem(name, {
        isClergy,
        isOfficer: typeof rawOfficer === "boolean" ? rawOfficer : undefined,
      })
    );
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

/**
 * 제직 여부 (제직회 명부) — 교회 설정 > 직분 관리의 '제직회 포함' 값,
 * 값이 없거나 목록에 없는 직분이면 이름 기준 기본값(안수집사 · 시무집사 등)
 */
export function isOfficerRole(role: string | undefined, settings?: RoleSettings): boolean {
  const r = (role ?? "").trim();
  if (!r) return false;
  const item = getMemberRoleItems(settings).find((i) => i.name === r);
  return item ? isOfficerRoleItem(item) : isDefaultOfficerRoleName(r);
}

/** 같은 자리로 보는 직분 이름 (교회마다 안수집사 · 시무집사 중 하나를 씀) */
const ROLE_RANK_ALIASES: Record<string, string[]> = {
  안수집사: ["시무집사"],
  시무집사: ["안수집사"],
};

/** 직분 정렬 순위 (설정 목록 순서, 목록에 없으면 같은 자리 직분 순위 → 그래도 없으면 맨 뒤) */
export function getRoleRank(role: string | undefined, settings?: RoleSettings): number {
  const items = getMemberRoleItems(settings);
  const r = (role ?? "").trim();
  const idx = items.findIndex((i) => i.name === r);
  if (idx >= 0) return idx;
  for (const alias of ROLE_RANK_ALIASES[r] ?? []) {
    const aliasIdx = items.findIndex((i) => i.name === alias);
    if (aliasIdx >= 0) return aliasIdx;
  }
  return items.length + 1;
}

// ── 은퇴 표시 ──────────────────────────────────────────────────
//  직분(role)은 '장로' 그대로 두고 성도의 isRetired 로만 은퇴를 구분합니다.
//  직분 목록·직분별 묶음·통계는 원래 직분을 쓰고, 화면에 적는 이름만 '은퇴장로'가 됩니다.
//  ※ 같은 규칙이 supabase/yoram_addon.sql 의 _yoram_position() 에도 있습니다. 함께 고쳐 주세요.

/** 은퇴라는 말을 쓰지 않는 직분 */
const NO_RETIREMENT_ROLES: ReadonlySet<string> = new Set([
  "사모",
  "성도",
  "청년",
  "학생",
  "어린이",
  "새가족",
]);

/** 이름에 이미 은퇴·예우의 뜻이 들어 있는 직분 (은퇴장로 · 원로목사 · 명예권사 등을 따로 만든 교회) */
const HONORARY_ROLE_RE = /은퇴|원로|명예|공로/;

/** 은퇴하면 떨어지는 앞말 (시무집사 · 안수집사 · 서리집사 → 은퇴집사, 시무장로 → 은퇴장로) */
const SERVING_PREFIX_RE = /^(?:시무|안수|서리|담임)\s*(?=\S)/;

/** 은퇴를 표시할 수 있는 직분 여부 */
export function canRetireFromRole(role: string | undefined): boolean {
  const r = (role ?? "").trim();
  return r !== "" && !NO_RETIREMENT_ROLES.has(r) && !HONORARY_ROLE_RE.test(r);
}

type RoleHolder = { role?: string; isRetired?: boolean };

/** 은퇴한 성도 여부 (은퇴가 없는 직분이면 표시가 남아 있어도 은퇴로 보지 않음) */
export function isRetiredMember(m: RoleHolder): boolean {
  return m.isRetired === true && canRetireFromRole(m.role);
}

/** 직분에 은퇴를 붙인 이름 — '장로' → '은퇴장로', '시무집사' → '은퇴집사' */
export function retiredRoleName(role: string): string {
  return `은퇴${role.trim().replace(SERVING_PREFIX_RE, "")}`;
}

/** 화면·명단에 적는 직분 이름 (은퇴한 성도만 '은퇴○○', 나머지는 직분 그대로) */
export function formatMemberRole(m: RoleHolder): string {
  const r = m.role ?? "";
  return isRetiredMember(m) ? retiredRoleName(r) : r;
}

/** 성도의 직분 정렬 순위 — 같은 직분 안에서는 은퇴한 성도가 뒤 */
export function getMemberRoleRank(m: RoleHolder, settings?: RoleSettings): number {
  return getRoleRank(m.role, settings) + (isRetiredMember(m) ? 0.5 : 0);
}

/** 직분을 바꿀 때 함께 저장할 값 — 은퇴가 없는 직분으로 바꾸면 은퇴 표시도 지움 */
export function retirementPatchForRole(
  m: RoleHolder,
  nextRole: string
): { isRetired?: undefined } {
  return m.isRetired && !canRetireFromRole(nextRole) ? { isRetired: undefined } : {};
}

/**
 * 가져오는 파일에 '은퇴장로'처럼 적힌 직분 풀기 — 직분 목록에 그 이름이 따로 없을 때만 사용
 *  '은퇴집사'는 목록에 있는 집사 → 시무집사 → 안수집사 → 서리집사 순서로 찾음 (없으면 null)
 */
export function parseRetiredRoleName(
  name: string,
  roleNames: ReadonlySet<string>
): string | null {
  const m = /^은퇴\s*(\S.*)$/.exec(name.trim());
  if (!m) return null;
  const base = m[1].trim();
  const found = [base, `시무${base}`, `안수${base}`, `서리${base}`].find((n) => roleNames.has(n));
  return found && canRetireFromRole(found) ? found : null;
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
