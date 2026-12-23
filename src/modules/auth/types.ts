/**
 * 4종 사용자 권한
 * - pastor  : 담임목사 (관리자) — 전체 열람·입력·수정·삭제 + 사용자·권한 관리
 * - viewer  : 열람 전용 (당회·장로) — 전체 조회만 가능 (목회 노트·심방은 설정 스위치에 따름)
 * - finance : 재정 담당자 (회계) — 재정 구역 메뉴만 열람·입력·수정·출력
 * - leader  : 목장 리더 — 본인 담당 목장 전용 간편 화면만
 */
export type UserRole = "pastor" | "viewer" | "finance" | "leader";

/** 서버(profiles.role)에는 승인 전 계정을 위한 'pending'이 추가로 존재 */
export type ProfileRole = UserRole | "pending";

/** 비밀번호 최소 길이 (사용 신청·비밀번호 변경·앱 서버 공통) */
export const PASSWORD_MIN_LENGTH = 8;

export const USER_ROLES: UserRole[] = ["pastor", "viewer", "finance", "leader"];

export const ROLE_LABELS: Record<ProfileRole, string> = {
  pastor: "담임목사",
  viewer: "열람 전용",
  finance: "재정 담당자",
  leader: "목장 리더",
  pending: "승인 대기",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  pastor:
    "관리자 · 전체 메뉴 100% 열람·입력·수정·삭제 및 사용자·권한 관리",
  viewer:
    "당회·장로 · 전체 현황·교적·출석·재정·보고서 조회만 가능 (등록·수정·삭제 차단)",
  finance:
    "회계 · 재정 구역(재정 관리·재정 보고서·기부금영수증) 열람·입력·수정·출력만 가능",
  leader:
    "목장 담당 · 본인 목장 출석 체크·목원 연락처/생일·결석 사유 보고만 가능 (다른 권한과 겸직하면 '내 목장' 메뉴로 표시)",
};

export const ROLE_BADGE_STYLES: Record<ProfileRole, string> = {
  pastor: "bg-teal-50 text-teal-800 border-teal-200",
  viewer: "bg-sky-50 text-sky-800 border-sky-200",
  finance: "bg-rose-50 text-rose-800 border-rose-200",
  leader: "bg-emerald-50 text-emerald-800 border-emerald-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
};

/**
 * 겸직(추가 권한) — profiles.extra_roles (supabase/install.sql)
 *  - 기본 역할 외에 열람 전용·재정 담당자·목장 리더를 함께 부여
 *  - 최고 관리자(담임목사)·승인 대기는 겸직 대상이 아님 (DB CHECK 제약으로도 차단)
 */
export type ExtraRole = Exclude<UserRole, "pastor">;

export const EXTRA_ROLES: ExtraRole[] = ["viewer", "finance", "leader"];

/** 조합 배지용 짧은 이름 (예: `열람 전용 + 재정`) */
export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  pastor: "담임목사",
  viewer: "열람 전용",
  finance: "재정",
  leader: "목장 리더",
};

/** 서버 값(extra_roles) → 허용 값만, 기본 역할과 겹치지 않게, 고정 순서로 정리 */
export function normalizeExtraRoles(raw: unknown, primary: ProfileRole): ExtraRole[] {
  if (primary === "pastor" || primary === "pending" || !Array.isArray(raw)) return [];
  const set = new Set(raw.filter((r): r is string => typeof r === "string"));
  return EXTRA_ROLES.filter((r) => r !== primary && set.has(r));
}

/** 기본 역할 + 겸직 → 실제 권한 합집합 (기본 역할이 맨 앞) */
export function combineRoles(primary: UserRole, extras: readonly ExtraRole[]): UserRole[] {
  if (primary === "pastor") return ["pastor"];
  return [primary, ...EXTRA_ROLES.filter((r) => r !== primary && extras.includes(r))];
}

/** 권한 조합 표시 (예: `열람 전용 + 재정`, 단일 역할은 전체 이름) */
export function formatRoleCombo(roles: readonly UserRole[]): string {
  if (roles.length === 0) return ROLE_LABELS.pending;
  if (roles.length === 1) return ROLE_LABELS[roles[0]];
  return roles.map((r) => ROLE_SHORT_LABELS[r]).join(" + ");
}

export interface AuthUser {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  /** 기본 역할 + 겸직 합집합 (단일 역할이면 [role]) */
  roles: UserRole[];
  churchName: string;
  email?: string;
  /** 목장 리더(기본·겸직)일 때 담당 목장 ID */
  leaderGroupId?: string | null;
}

/** Supabase `profiles` 테이블 1행 */
export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: ProfileRole;
  /** 겸직(추가 권한) — 승인 대기·담임목사는 항상 빈 배열 */
  extraRoles: ExtraRole[];
  leaderGroupId: string | null;
  createdAt: string;
}
