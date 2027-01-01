import type { WeekBasis } from "@/lib/church-week";
import type { MemberRoleItem } from "@/modules/members/roles";

export interface SupportingDocumentSlot {
  id: string;
  label: string;
  fileName?: string;
  fileSize?: number;
  uploadedAt?: string;
  /** 쪽마다 저장한 그림의 id (receipts/receipt-docs.ts). 영수증 뒤에 이 순서로 붙음 */
  pageIds?: string[];
  /** 등록은 했지만 영수증 뒤에 넣지 않을 쪽의 id */
  excludedPageIds?: string[];
  /** 예전 버전에서 등록한 사진 원본 (새로 등록하면 pageIds 로 바뀜) */
  previewDataUrl?: string;
}

export interface BankAccount {
  id: string;
  name: string;
  bankName?: string;
  accountNumber?: string;
  initialBalance: number;
  isDefault?: boolean;
  isBuildingFund?: boolean; // 별도 운영 건축기금 통장 여부 (운영 잔액 미합산, 반기·연간 결산 별도 표기)
}

export type OfferingCategoryKind = "general" | "non_donation" | "sacred_item";

export const OFFERING_CATEGORY_KIND_LABELS: Record<OfferingCategoryKind, string> = {
  general: "일반 헌금 (영수증 포함)",
  sacred_item: "성물헌금 (금액 선택·헌물 가능)",
  non_donation: "헌금 외 수입·회비 (영수증 제외)",
};

/**
 * 헌금 입력 화면 노출 방식 (확정 수입 계정 21개 구조)
 *  - lump_sum     : 상단 총액 1건 전용 (이름 검색 없이 금액만 → 무명·전체 합산 내부 헌금)
 *  - regular      : 개인별 상시 노출 버튼
 *  - seasonal     : 절기헌금 (입력 날짜의 월에 맞는 1개만 자동 노출 + 절기 변경)
 *  - more         : 비정기 특별헌금 (`+ 특별헌금` 펼치기 안에 배치)
 *  - non_offering : 비헌금 수입 (기타 수입 입력 탭 · 기부금 영수증 자동 제외)
 */
export type OfferingInputMode =
  | "lump_sum"
  | "regular"
  | "seasonal"
  | "more"
  | "non_offering";

export const OFFERING_INPUT_MODE_LABELS: Record<OfferingInputMode, string> = {
  lump_sum: "상단 총액",
  regular: "상시 버튼",
  seasonal: "절기",
  more: "특별헌금",
  non_offering: "비헌금 수입",
};

export interface OfferingCategoryItem {
  id: string;
  name: string;
  kind?: OfferingCategoryKind;
  includeInReceipt?: boolean; // kind !== "non_donation" 자동 연동
  annualBudget?: number;
  inputMode?: OfferingInputMode; // 헌금 입력 화면 노출 방식 (미지정 시 이름·성격으로 자동 추정)
  seasonMonths?: number[]; // 절기 자동 노출 월 (1~12, inputMode === "seasonal")
  isHidden?: boolean; // 숨김: 입력 화면·예산 편성에서 숨기고 과거 보고서에서만 집계
}

export type ExpenseTaxType = "일반" | "과세" | "비과세";

export interface ExpenseCategoryItem {
  id: string;
  groupName: string; // 대분류 (예: 예배·교육, 선교·구제, 인건비·사례)
  name: string; // 중분류 항목 (예: 목회자 사례비, 임대료·공과금)
  taxType: ExpenseTaxType;
  annualBudget?: number;
  autoKeywords?: string[]; // 내용 기반 자동 분류 키워드 (예: ["전기세", "가스비", "월세"])
  isHidden?: boolean; // 숨김: 지출 입력·자동분류·차기 예산 편성에서 숨김, 과거 결산·검색에는 실제 금액이 있으면 원래 이름으로 집계
}

/** 교적부 명칭 (미설정 시 `{짧은 이름} 교적부`) — 공식 단체명(officialName)과 분리 */
export function getRegistryName(
  settings: Pick<ChurchSettings, "shortName" | "registryName">
): string {
  const custom = settings.registryName?.trim();
  if (custom) return custom;
  return `${settings.shortName?.trim() || "교회"} 교적부`;
}

export const DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE =
  "{이름} {직분}님, 생신을 진심으로 축하드립니다! 하나님의 은혜와 평강이 가득한 한 해 되시길 축복합니다. - {교회명}";

/** 소그룹 호칭 3종 (화면 문구용 — 저장된 조직 이름에는 영향 없음) */
export interface GroupLabelSet {
  group: string; // 목장 · 구역 · 셀 …
  leader: string; // 목장 리더 · 구역장 …
  member: string; // 목원 · 구역원 …
}

/** 헌금 입력에서 성도를 골랐을 때 기본 명의 — couple: 부부(남편·아내 순) · individual: 개인 */
export type DefaultOfferingMode = "couple" | "individual";

export interface ChurchSettings {
  officialName: string; // 공적 서식·기부금 영수증·재정 보고서용 교회(단체) 공식 이름
  shortName: string;
  registryName?: string; // 교적부 명칭 (예: "우리교회 교적부") — 교적 화면·명단·연락망 출력용
  viewerPastoralAccess?: boolean; // 열람 전용(당회·장로) 권한에 목회 노트·심방 기록 공개 여부 (기본 비공개)
  registrationNumber: string;
  representativeName: string;
  representativeTitle: string;
  address: string;
  legalBasis: string;
  donationCode: string;
  fiscalYearStartMonth: number;
  birthdayMessageTemplate?: string;
  sealImageDataUrl?: string;
  sealFileName?: string;
  /** 영수증에 찍는 직인의 실제 크기(mm, 긴 변). 없으면 예전처럼 그림 전체를 15mm 칸에 넣음 */
  sealSizeMm?: number;
  /**
   * 대표자 개인 도장을 저장한 행의 id (receipts/seal-image.ts). 없으면 찍지 않음
   * 그림은 여기에 넣지 않음 — 이 설정은 목장 리더 화면에도 일부가 전달됨
   */
  personalSealPageId?: string;
  /** 대표자 도장의 실제 크기(mm, 긴 변, 없으면 15mm) */
  personalSealSizeMm?: number;
  /** 성도가 휴대폰으로 받는 완독 인증서에도 직인을 넣을지 (기본 꺼짐, yoram_get_certificate 가 읽음) */
  certificateSealOnPhone?: boolean;
  supportingDocuments: SupportingDocumentSlot[];
  bankAccounts: BankAccount[];
  offeringCategories: OfferingCategoryItem[];
  expenseCategories: ExpenseCategoryItem[];
  previousYearOfferingBudgets?: Record<string, number>;
  previousYearExpenseBudgets?: Record<string, number>;
  /** 항목별 annualBudget이 가리키는 예산 연도 (없으면 2026 — 연도별 예산 보관 이전 저장소) */
  budgetYear?: number;
  /** 현재 예산 연도 외의 연도별 예산 보관본 ("YYYY" → 항목 ID별 금액) */
  budgetsByYear?: Record<
    string,
    {
      offering: Record<string, number>;
      expense: Record<string, number>;
      updatedAt?: string;
    }
  >;
  /** 연도별 예산 확정 잠금 ("YYYY" → true/false). 없는 연도는 기본 규칙(2026년 이하·지난 연도 잠금) */
  lockedBudgetYears?: Record<string, boolean>;
  /**
   * 연도별 연초 확정 이월금 — 주통장 ("YYYY" → 그해 1월 1일 시작 잔액, 원)
   * 값이 있는 연도는 그 금액부터 결산·주계표·현재 잔액을 계산하고, 없는 연도는 전년도 말 잔액에서 자동 이월
   */
  yearlyOpeningBalances?: Record<string, number>;
  /** 재정 주간 기준 (없으면 월요일~주일). 저장된 날짜는 그대로 두고 주간별 묶음만 바꿈 */
  financeWeekBasis?: WeekBasis;
  /** 직분 목록 (순서 = 직분순 정렬 순서, isClergy = 목회자 구분, isOfficer = 제직회 포함) — 없으면 기본 목록 */
  memberRoles?: MemberRoleItem[];
  /** 직분 목록 1회 정리(기존 교역자 직분 이관) 완료 버전 */
  memberRoleVersion?: number;
  /** 지출 입력 '자주 쓰는 지출' 칩에서 사용자가 ×로 지운 항목 키 (`분류ID::정리된 내용`) */
  hiddenFrequentExpenseKeys?: string[];
  /** 자주 쓰는 지출 × 시점 기록(`분류ID::내용` → ISO 일시). 이후 새로 입력된 건만 다시 집계 */
  frequentExpenseResets?: Record<string, string>;
  /**
   * 십일조·감사헌금 입력 시 부부 공동명의 기본값을 해제하고 '개인'으로 저장한 성도 ID 목록
   * 다음에 이 성도를 고르면 개인 입력이 기본값, `+ 부부`로 다시 저장하면 목록에서 빠짐
   */
  individualOfferingMemberIds?: string[];
  /** 주요 고액·예산 초과 지출 체크 한 줄 설명 (`exp:<지출ID>` / `over:<연도>:<세부항목ID>` → 메모) */
  majorExpenseNotes?: Record<string, string>;
  /** 미심방 성도 '새로 집계' 기준일 (YYYY-MM-DD). 이 날짜 이전 공백은 미심방 기간에 넣지 않음 — 심방 기록은 그대로 */
  unvisitedBaselineDate?: string;
  /** 교회가 직접 `주일헌금`이라는 항목명을 정함 — 예전 이름으로 보고 `주정헌금`으로 바꾸지 않음 */
  keepSundayOfferingName?: boolean;
  /** (예전 버전) 새가족팀을 삭제함 — 지금은 삭제 대신 목장의 isHidden 으로 숨김. 없으면(기본) 새가족팀이 빠진 자료에 자동으로 채워 넣음 */
  newcomerTeamRemoved?: boolean;
  /** 새해 목장 미리 편성 초안 (현재 출석부와 별개, 확정 시 일괄 반영) */
  groupPlanDraft?: GroupPlanDraft;
  /** 직전 목장 편성 저장 직전 상태 (되돌리기 1단계) */
  groupPlanUndo?: GroupPlanUndo;
  /** 회의용 양식(공동의회 예산안 · 제직회 전반기 결산) 출력 설정 */
  meetingSheet?: MeetingSheetSettings;
  /** `이자수입`·`기타수입` → `이자·기타수입` 통합 기록 — 예전 항목 ID로 저장된 거래를 읽을 때도 사용 */
  miscIncomeMerge?: MiscIncomeMerge;
  /** 소그룹 호칭 (없으면 목장 / 목장 리더 / 목원) */
  groupLabels?: GroupLabelSet;
  /** 보조 예배(주일 오전 외 예배) 사용 여부 — 없으면 사용. 끄면 탭·통계만 숨기고 기록은 그대로 */
  secondaryServiceEnabled?: boolean;
  /** 보조 예배 이름 (없으면 `오후예배`) */
  secondaryServiceName?: string;
  /** 보조 예배와 양육 과정 출석을 따로 기록 (없거나 false면 지금처럼 통합 기록) */
  separateProgramAttendance?: boolean;
  /** 기본 헌금 입력 방식 (없으면 부부 기본) */
  defaultOfferingMode?: DefaultOfferingMode;
  /** `개인 기본`일 때 부부 공동명의로 저장한 성도 ID 목록 — 다음에 고르면 부부 입력이 기본값 */
  coupleOfferingMemberIds?: string[];
  accountStructureVersion?: number; // 확정 계정 구조(수입 20 · 지출 8관 60) 1회 이관 완료 표시
  dataBackend: "localStorage" | "supabase";
}

export interface MiscIncomeMerge {
  version: number;
  /** 통합 항목 ID */
  targetId: string;
  /** 합쳐져 사라진 항목 ID → 통합 항목 ID */
  aliases: Record<string, string>;
  /** 통합된 설정을 저장(클라우드 반영)한 시각 */
  savedAt?: string;
}

export interface MeetingSheetSettings {
  /** 보고자 표기 (예: "○○○ 장로") — 비우면 출력하지 않음 */
  reporter?: string;
  /** 항목 설명·특이사항 (`budget` = 예산안 공통, `half:YYYY` = 그해 전반기 결산). 없으면 기본 설명 */
  notes?: Record<string, string>;
  /** 문서 제목 직접 수정값 (`<양식>:<연도>` → 제목). 없으면 기본 제목 */
  titles?: Record<string, string>;
}

/** 목장 편성 초안: memberId → cellGroupId("" 미배정), cellGroupId → 리더명 */
export interface GroupPlanDraft {
  year: number;
  assignments: Record<string, string>;
  leaders: Record<string, string>;
  savedAt: string;
}

export interface GroupPlanUndo {
  appliedAt: string;
  label: string;
  assignments: Record<string, string>;
  leaders: Record<string, string>;
}
