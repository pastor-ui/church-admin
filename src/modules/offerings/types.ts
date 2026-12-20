export type DonorType = "member" | "external" | "anonymous";

export type OfferingMethod = "성전" | "계좌";

export interface ExternalDonor {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  /**
   * 주민등록번호(기부금 영수증 식별번호, `XXXXXX-XXXXXXX`).
   * 화면은 항상 마스킹, 원문은 영수증 법정 서식 인쇄·홈택스 CSV·발급대장 보관용 CSV에서만 사용.
   * 클라우드에서는 external_donors(열람 전용도 읽음)에 넣지 않고 donor_identities 테이블에
   * 담임목사·재정 담당자만 읽기/쓰기로 분리 저장
   */
  residentId?: string;
  memo?: string;
  /**
   * 연결된 우리 교회 성도 가족 (참고용, 4-2.38) — 예: 이 외부 헌금자가 `linkedMemberId` 성도의 자녀
   *  - 가족 관계 파악·가계도 참고 표시 전용. 헌금 합산·기부금 영수증은 절대 성도 명의로 합치지 않고
   *    외부 헌금자 본인 명의로 분리 유지 (세법상 기부자 본인 명의 원칙)
   */
  linkedMemberId?: string;
  linkedRelation?: ExternalDonorRelation;
  /** 가계도 '안 다니는 가족' 카드와 직접 연결 (없으면 같은 이름 카드와 자동 연동) */
  linkedExternalFamilyId?: string;
  /**
   * 주소록에서 이름을 바꾸기 전 이름들 — 확인 잠금된 달의 기존 기록(헌금자 표기 고정)이
   * 이름으로만 연결된 경우에도 영수증·누계 집계에서 같은 사람으로 이어지도록 보관
   */
  previousNames?: string[];
  createdAt: string;
}

/** 외부 헌금자 ↔ 성도 가족 관계 (외부 헌금자 기준: 'OOO의 자녀') */
export type ExternalDonorRelation = "자녀" | "부모" | "배우자" | "형제·자매" | "기타";

export const EXTERNAL_DONOR_RELATIONS: ExternalDonorRelation[] = [
  "자녀",
  "부모",
  "배우자",
  "형제·자매",
  "기타",
];

export interface OfferingRecord {
  id: string;
  date: string; // YYYY-MM-DD
  donorType: DonorType;
  memberId?: string;
  externalDonorId?: string;
  donorName: string; // 대표 헌금자 (통계 · 영수증 귀속 1인)
  bulletinName?: string; // 주보 표기명 (공동명의 예: 김민수·이은정)
  categoryId: string;
  categoryName: string;
  method: OfferingMethod;
  accountId: string; // 주통장 자동 귀속
  amount: number;
  tag?: string; // 하위 호환용(UI 미사용)
  memo?: string;
  reportHighlight?: boolean;
  createdAt: string;
}

export interface DeletedOfferingRecord {
  record: OfferingRecord;
  deletedAt: string; // ISO
  reason: string;
}

export const DELETE_REASONS = [
  "중복 입력",
  "금액 오기입",
  "헌금자 변경",
  "직접 입력",
] as const;
