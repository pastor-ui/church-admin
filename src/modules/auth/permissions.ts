import type { UserRole } from "./types";

/**
 * 권한별 접근 규칙 (클라이언트 UI 계층).
 * 서버 계층의 최종 보안은 supabase/install.sql 의 RLS 정책이 담당합니다.
 *
 * 겸직: 한 계정이 여러 권한을 가질 수 있으므로 모든 판별은 권한 "합집합" 기준입니다.
 *  - 함수들은 단일 권한(UserRole) 또는 권한 목록(UserRole[]) 을 모두 받습니다.
 *  - 단일 권한일 때의 동작은 4-2.32 까지와 100% 같습니다.
 */

export type RoleInput = UserRole | readonly UserRole[];

export function toRoles(input: RoleInput): UserRole[] {
  return typeof input === "string" ? [input] : Array.from(input);
}

export function hasRole(input: RoleInput, role: UserRole): boolean {
  return toRoles(input).includes(role);
}

/** 재정 구역 라우트 (재정 담당자 허용 범위) */
const FINANCE_PATHS = ["/finance", "/finance-reports", "/tax-receipts"];

/** 목장 리더 겸직자 전용 `내 목장` 화면 (목장 리더 단독 계정은 전용 간편 셸 사용) */
export const LEADER_PATH = "/my-group";

function matchesPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isFinancePath(pathname: string): boolean {
  return FINANCE_PATHS.some((p) => matchesPath(pathname, p));
}

/** 목장 리더 단독 계정인지 (→ 전체 메뉴 없는 간편 셸) */
export function isLeaderOnly(input: RoleInput): boolean {
  const roles = toRoles(input);
  return roles.length === 1 && roles[0] === "leader";
}

export function getHomePath(input: RoleInput): string {
  const roles = toRoles(input);
  if (roles.includes("pastor") || roles.includes("viewer")) return "/";
  if (roles.includes("finance")) return "/finance";
  if (roles.includes("leader")) return roles.length === 1 ? "/" : LEADER_PATH;
  return "/";
}

export function canAccessPath(input: RoleInput, pathname: string): boolean {
  const roles = toRoles(input);
  // 목장 리더 단독: 전용 간편 화면 하나만 사용 (어떤 경로든 동일 화면)
  if (isLeaderOnly(roles)) return true;
  // `내 목장`은 목장 리더(겸직)만
  if (matchesPath(pathname, LEADER_PATH)) return roles.includes("leader");
  return roles.some((role) => {
    switch (role) {
      case "pastor":
      case "viewer":
        return true;
      case "finance":
        // 구 /reports 는 쿼리별로 재정 경로로 리다이렉트되므로 허용 (이후 경로 재검사)
        return pathname === "/reports" || pathname === "/login" || isFinancePath(pathname);
      case "leader":
        return pathname === "/login";
      default:
        return false;
    }
  });
}

/** `교회 설정` 화면을 열 수 있는 계정인지 (재정 담당자·목장 리더 단독 계정은 불가) */
export function canOpenSettings(input: RoleInput): boolean {
  return !isLeaderOnly(input) && canAccessPath(input, "/settings");
}

/**
 * 현재 화면에서 입력·수정·삭제 버튼을 쓸 수 있는지 (화면 단위 열람 전용 판별)
 *  - 단일 권한: 열람 전용만 전부 잠금 (기존 동작)
 *  - 겸직(담임목사 제외): 재정 담당자 → 재정 3개 메뉴, 목장 리더 → `내 목장` 화면에서만 쓰기
 *    (예: 열람 전용 + 재정 = 전체 메뉴 열람, 교적·출석은 읽기 전용, 재정 메뉴만 입력 가능)
 */
export function canWritePath(input: RoleInput, pathname: string): boolean {
  const roles = toRoles(input);
  if (roles.includes("pastor")) return true;
  if (roles.length === 1) return roles[0] !== "viewer";
  return roles.some(
    (r) =>
      (r === "finance" && isFinancePath(pathname)) ||
      (r === "leader" && matchesPath(pathname, LEADER_PATH))
  );
}

/** 현재 화면에 적용 중인 권한 요약 (스토어가 계산해 `useChurchStore().access` 로 제공) */
export interface AccessInfo {
  /** 기본(대표) 권한 — 표시용. 판별은 roles 를 쓸 것 */
  role: UserRole;
  /** 기본 권한 + 겸직 합집합 */
  roles: UserRole[];
  /** 목장 리더(기본·겸직) 담당 목장 ID */
  leaderGroupId: string | null;
  /** 권한 미리보기(담임목사가 다른 권한 화면 확인) 중인지 */
  isPreviewing: boolean;
  /** 어떤 화면에서도 쓰기가 불가한 순수 열람 전용 계정인지 */
  isReadOnly: boolean;
  /** 목회 노트·심방 기록 열람 가능 여부 */
  canViewPastoral: boolean;
  /** 교회 설정(전체)·사용자 관리 가능 여부 */
  isAdmin: boolean;
  /** 목장 리더 단독 계정 (전용 간편 셸) */
  isLeaderOnly: boolean;
}

export function buildAccessInfo(params: {
  roles: readonly UserRole[];
  leaderGroupId: string | null;
  isPreviewing: boolean;
  viewerPastoralAccess: boolean;
}): AccessInfo {
  const roles: UserRole[] = params.roles.length > 0 ? Array.from(params.roles) : ["viewer"];
  return {
    role: roles[0],
    roles,
    leaderGroupId: roles.includes("leader") ? params.leaderGroupId : null,
    isPreviewing: params.isPreviewing,
    isReadOnly: isReadOnlyRole(roles),
    canViewPastoral: canViewPastoral(roles, params.viewerPastoralAccess),
    isAdmin: roles.includes("pastor"),
    isLeaderOnly: isLeaderOnly(roles),
  };
}

/**
 * 기부금 영수증 민감 작업(주민등록번호 조회·수정·출력, 출력 직전 직접 수정, 수기 영수증) 가능 여부
 * — 담임목사·재정 담당자(겸직 포함)만 (열람 전용·목장 리더 차단)
 */
export function canManageDonationReceipts(input: RoleInput): boolean {
  const roles = toRoles(input);
  return roles.includes("pastor") || roles.includes("finance");
}

/** 보기 전용(어떤 화면에서도 쓰기 불가) 권한인지 */
export function isReadOnlyRole(input: RoleInput): boolean {
  const roles = toRoles(input);
  return roles.length > 0 && roles.every((r) => r === "viewer");
}

/** 목회 노트·심방 기록 열람 가능 여부 */
export function canViewPastoral(input: RoleInput, viewerPastoralAccess: boolean): boolean {
  const roles = toRoles(input);
  if (roles.includes("pastor")) return true;
  if (roles.includes("viewer")) return viewerPastoralAccess;
  return false;
}

const ROLE_WRITABLE_COLLECTIONS: Record<Exclude<UserRole, "pastor">, readonly string[]> = {
  viewer: [],
  finance: [
    "externalDonors",
    "offerings",
    "deletedOfferings",
    "expenses",
    "deletedExpenses",
    "recurringExpenseTemplates",
    "receiptIssuances",
    "verifiedOfferingDates",
    "settings",
  ],
  leader: ["sundayMorningAttendance", "leaderReports", "attendanceLocks"],
};

/**
 * 권한별 쓰기 허용 컬렉션 (ChurchStoreData 키). 담임목사는 전체 허용(null)
 *  - 겸직이면 각 권한 범위의 합집합. pathname 을 넘기면 그 화면에서 쓰기 가능한 권한만 합산
 *    (열람 전용 + 재정 계정이 교회 설정·교적 화면에서 재정 설정을 바꾸지 못하도록)
 */
export function getWritableCollections(
  input: RoleInput,
  pathname?: string
): ReadonlySet<string> | null {
  const roles = toRoles(input);
  if (roles.includes("pastor")) return null;
  const combo = roles.length > 1;
  const out = new Set<string>();
  roles.forEach((role) => {
    if (role === "pastor") return;
    if (combo && pathname !== undefined) {
      const allowedHere =
        (role === "finance" && isFinancePath(pathname)) ||
        (role === "leader" && matchesPath(pathname, LEADER_PATH));
      if (!allowedHere) return;
    }
    ROLE_WRITABLE_COLLECTIONS[role].forEach((key) => out.add(key));
  });
  return out;
}

/** 열람 전용 화면에서 숨길 쓰기성 버튼 라벨/제목 패턴 (최선 노력 UI 보조 — 실제 차단은 스토어·RLS) */
export const READ_ONLY_WRITE_PATTERN =
  /(추가|등록|수정|삭제|저장|편집|복원|초기화|비우기|일괄|배정|지정|업로드|발송|발급|완료 처리|핀 고정|핀 해제|정착 완료|검산|복구|가져오기|붙여넣기|반영|적용|이명|휴적 처리|연동 해제|사진 변경|사진 삭제)/;

/** 위 패턴과 함께 쓰여도 보존해야 하는 조회·출력성 라벨 */
export const READ_ONLY_SAFE_PATTERN =
  /(인쇄|CSV|엑셀|검색|조회|보기|닫기|취소|필터|미리보기|다운로드|내려받기|펼치기|접기|복사)/;
