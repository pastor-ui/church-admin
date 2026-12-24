import type { CellGroupColor } from "@/modules/groups/types";

/**
 * 직분 — 교회 설정(settings.memberRoles)에서 추가·삭제·순서 변경 가능한 자유 문자열
 * (기본 목록은 roles.ts DEFAULT_MEMBER_ROLE_ITEMS: 목사·사모·강도사·전도사·장로·권사·안수집사·서리집사·성도·청년·새가족)
 */
export type MemberRole = string;

export type MemberStatus =
  | "출석"
  | "새가족"
  | "장결자"
  | "해외·기타"
  | "소천"
  | "이명/휴적"
  | "미정착(방문종료)";

/**
 * 해외·기타 (해외 체류·지방 파견 등 연 1~2회 방문 성도)
 *  - 재적(활동 + 장결자 + 해외·기타)에 포함, 주일 출석률 분모·연속 결석 알림·일반 목장 출석부에서는 제외
 *  - 헌금 입력·기부금 영수증·목회노트 검색에서는 일반 성도와 같이 검색·기록
 */
export const OVERSEAS_STATUS = "해외·기타" as const;

/**
 * 장결자의 소속 목장 ID — 장결자는 cellGroupId를 비우고 previousGroupId에 소속 목장을 보관
 * (목장 출석률 분모·리더 재적 판정은 cellGroupId 기준이라 그대로 보호됨)
 */
export function getAbsenteeGroupId(
  m: Pick<Member, "status" | "previousGroupId">
): string {
  return m.status === "장결자" ? m.previousGroupId ?? "" : "";
}

export type NewcomerStage = "진행중" | "보류·중단";

export type Gender = "남" | "여";
export type CalendarType = "양력" | "음력";
export type BaptismType = "미세례" | "유아세례" | "입교" | "세례";
export type FamilyRelation =
  | "배우자"
  | "자녀"
  | "부친"
  | "모친"
  | "형제/자매"
  | "조부/조모"
  | "기타";

export interface FamilyLink {
  memberId: string;
  relation: FamilyRelation;
}

/** 안 다니는 가족(미등록·타교회·비신자) — 가계도·가족 카드 표시용, 성도 객체 안 JSON 배열로 저장 */
export type ExternalFamilyRelation =
  | "손자"
  | "손녀"
  | "외손자"
  | "외손녀"
  | "아들"
  | "딸"
  | "배우자"
  | "부친"
  | "모친"
  | "사위"
  | "며느리"
  | "형제/자매"
  | "기타";

export type ExternalFaithStatus = "미등록" | "타교회" | "미출석" | "비신자";

export interface ExternalFamilyMember {
  id: string;
  name: string;
  relation: ExternalFamilyRelation;
  faith: ExternalFaithStatus;
  /**
   * 연결 기준 부모 (선택) — `member:<성도ID>` 또는 `ext:<안 다니는 가족ID>`
   * 중간 세대가 안 다녀도 손주를 바로 그 부모 아래에 연결
   */
  parentRef?: string;
  birthYear?: number;
  memo?: string;
}

export const EXTERNAL_FAMILY_RELATIONS: ExternalFamilyRelation[] = [
  "손자",
  "손녀",
  "외손자",
  "외손녀",
  "아들",
  "딸",
  "배우자",
  "부친",
  "모친",
  "사위",
  "며느리",
  "형제/자매",
  "기타",
];

export const EXTERNAL_FAITH_STATUSES: ExternalFaithStatus[] = [
  "타교회",
  "미출석",
  "비신자",
  "미등록",
];

/** 가계도 배지 원클릭 변경 선택지 */
export const TREE_QUICK_FAITH_STATUSES: ExternalFaithStatus[] = ["타교회", "미출석", "비신자"];

/**
 * 가계도에서 '안 다니는 가족'처럼 점선 카드로 보일 성도의 배지
 *  - 이명/휴적 → 기본 타교회, 미정착(방문종료) → 기본 미출석 (familyTreeStatus로 바꾼 값 우선)
 *  - 그 외(출석·새가족·장결자·소천)는 null → 기존 실선 카드
 */
export function getMemberTreeFaith(
  m: Pick<Member, "status" | "familyTreeStatus">
): ExternalFaithStatus | null {
  if (m.status === "이명/휴적") return m.familyTreeStatus ?? "타교회";
  if (m.status === "미정착(방문종료)") return m.familyTreeStatus ?? "미출석";
  return null;
}

export interface ManualTrainingRecord {
  id: string;
  title: string;
  year: string;
  note?: string;
}

export interface MemberGroupHistoryEntry {
  year: number;
  groupName: string;
  leaderName: string;
  color?: CellGroupColor;
}

export interface Member {
  id: string;
  // 기본 정보
  name: string;
  gender: Gender;
  phone: string;
  role: MemberRole;
  /**
   * 직분에서 은퇴함 — 체크한 성도만 true, 체크하지 않은 성도는 값 자체를 두지 않음(기존 자료 그대로)
   *  - 직분(role)은 바꾸지 않고, 화면 표시는 roles.ts 의 formatMemberRole()이 '은퇴장로'처럼 만듦
   */
  isRetired?: true;
  registeredDate: string; // YYYY-MM-DD
  referrer?: string; // 인도자 (기존 성도 이름 또는 '직접 방문', '인터넷 검색' 등 자유 입력)
  status: MemberStatus;
  newcomerStage?: NewcomerStage; // 새가족 상태일 때 정착 단계 (진행중 / 보류·중단)
  cellGroupId: string; // 출석 상태일 때 소속 목장 ID (1~4목장 또는 새가족팀)
  previousGroupId?: string; // 장결자: 소속 목장(목장 카드 하단 표시) · 해외·기타/소천/이명: 기존 소속 목장 보관
  ministryTeamIds: string[];
  // 상세 정보
  birthDate?: string; // YYYY-MM-DD
  birthCalendar?: CalendarType;
  email?: string;
  address?: string;
  /**
   * 주민등록번호 (기부금 영수증·홈택스 일괄발급 전용, `XXXXXX-XXXXXXX` 형식)
   *  - 화면에는 항상 `maskResidentId()`로 뒷자리를 가려 표시
   *  - 클라우드 모드에서는 members 테이블이 아닌 `member_identities`(담임목사·재정 담당자 전용)에 분리 저장
   */
  residentId?: string;
  baptismType?: BaptismType;
  baptismDate?: string; // "2015" 또는 "2015-04-12" 유연 허용
  familyLinks: FamilyLink[];
  /** 안 다니는 가족 (손주·자녀·배우자 등, 별도 테이블 없이 members JSON에 포함) */
  externalFamily?: ExternalFamilyMember[];
  /** 가계도 배지 (이명/휴적·미정착 성도만 사용: 타교회·미출석·비신자) — 교적 상태와 별개 */
  familyTreeStatus?: ExternalFaithStatus;
  manualTrainings: ManualTrainingRecord[];
  groupHistory?: MemberGroupHistoryEntry[];
  // 소천 정보
  deceasedDate?: string; // YYYY-MM-DD
  // 프로필 사진 (자동 리사이즈·압축된 JPEG data URL)
  photoDataUrl?: string;
  /**
   * 모바일 요람 공개 설정 — 비어 있으면(undefined) 모두 공개(true)로 봄
   *  - 읽을 때는 반드시 getYoramVisibility()를 사용 (요람 비공개면 사진·전화번호·집주소도 비공개)
   *  - 전화번호를 비공개로 해도 본인 인증에는 그 번호를 그대로 씀
   */
  yoramVisible?: boolean;
  yoramPhotoVisible?: boolean;
  yoramPhoneVisible?: boolean;
  yoramAddressVisible?: boolean;
  // 세대 및 목회 노트
  household: string;
  pastoralNote: string;
  pastoralNoteUpdatedAt: string;
}

/** 요람 공개 여부 — 저장값이 없는 기존 성도는 모두 공개, 요람 비공개면 사진·전화번호·집주소도 비공개 */
export function getYoramVisibility(
  m: Pick<
    Member,
    | "yoramVisible"
    | "yoramPhotoVisible"
    | "yoramPhoneVisible"
    | "yoramAddressVisible"
  >
): { visible: boolean; photo: boolean; phone: boolean; address: boolean } {
  const visible = m.yoramVisible !== false;
  return {
    visible,
    photo: visible && m.yoramPhotoVisible !== false,
    phone: visible && m.yoramPhoneVisible !== false,
    address: visible && m.yoramAddressVisible !== false,
  };
}

const YORAM_STATUSES: readonly MemberStatus[] = [
  "출석",
  "새가족",
  "장결자",
  "해외·기타",
];

/** 요람 명단에 나오고 요람에 로그인할 수 있는 성도인지 (yoram_addon.sql 의 _yoram_is_member 와 같은 기준) */
export function isYoramMember(
  m: Pick<Member, "status" | "yoramVisible">
): boolean {
  return YORAM_STATUSES.includes(m.status) && getYoramVisibility(m).visible;
}

/** 기본 직분 목록 (교회 설정 목록이 없을 때) */
export const MEMBER_ROLES: MemberRole[] = [
  "목사",
  "사모",
  "강도사",
  "전도사",
  "장로",
  "권사",
  "안수집사",
  "서리집사",
  "성도",
  "청년",
  "새가족",
];

export const MEMBER_STATUSES: MemberStatus[] = [
  "출석",
  "새가족",
  "장결자",
  "해외·기타",
  "소천",
  "이명/휴적",
  "미정착(방문종료)",
];

export const NEWCOMER_STAGES: NewcomerStage[] = ["진행중", "보류·중단"];

export const BAPTISM_TYPES: BaptismType[] = [
  "미세례",
  "유아세례",
  "입교",
  "세례",
];

export const FAMILY_RELATIONS: FamilyRelation[] = [
  "배우자",
  "자녀",
  "부친",
  "모친",
  "형제/자매",
  "조부/조모",
  "기타",
];

/**
 * 화면 표시용 교적 상태 이름
 *  - 저장값 `미정착(방문종료)`는 기존 데이터 호환을 위해 그대로 두고 화면에는 `미정착`으로만 표시
 */
export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  출석: "출석",
  새가족: "새가족",
  장결자: "장결자",
  "해외·기타": "해외·기타",
  소천: "소천",
  "이명/휴적": "이명/휴적",
  "미정착(방문종료)": "미정착",
};

export function getMemberStatusLabel(status: MemberStatus | string | undefined): string {
  if (!status) return "";
  return MEMBER_STATUS_LABELS[status as MemberStatus] ?? status;
}

export const STATUS_BADGE_STYLES: Record<MemberStatus, string> = {
  출석: "bg-emerald-50 text-emerald-700 border-emerald-200",
  새가족: "bg-teal-50 text-teal-800 border-teal-200",
  장결자: "bg-amber-50 text-amber-800 border-amber-200",
  "해외·기타": "bg-sky-50 text-sky-800 border-sky-200",
  소천: "bg-slate-100 text-slate-600 border-slate-300",
  "이명/휴적": "bg-slate-100 text-slate-500 border-slate-200",
  "미정착(방문종료)": "bg-stone-100 text-stone-600 border-stone-300",
};
