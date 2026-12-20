export type ReceiptIssueStatus =
  | "미발급"
  | "홈택스 전자발급 완료"
  | "PDF 발급 완료";

export type IssuedReceiptChannel =
  | "홈택스 전자발급 완료"
  | "PDF 발급 완료";

/** 발급 구분: 일반(장부 집계 그대로) / 직접수정(출력 직전 수정본) / 수기(장부 기록 없는 단건) */
export type ReceiptIssuanceKind = "standard" | "edited" | "manual";

export const RECEIPT_KIND_LABELS: Record<ReceiptIssuanceKind, string> = {
  standard: "일반",
  edited: "직접수정",
  manual: "수기",
};

/** 기부금 영수증 기부유형 선택지 (법정 서식 ③ 기부내용) */
export const RECEIPT_DONATION_TYPES = [
  "종교단체 기부금",
  "지정기부금",
  "법정기부금",
] as const;

/**
 * 발급대장에 저장되는 기부 형태 값. 이미 발급된 기록과 이어지도록 저장값은 바꾸지 않고,
 * 화면 · 발급대장에는 contributionFormLabel 로 `헌물`이라고 표시
 */
export type ReceiptContributionForm = "현금" | "현물";

export function contributionFormLabel(form: ReceiptContributionForm | undefined): string {
  return form === "현물" ? "헌물" : "현금";
}

/**
 * 발급본에 실제로 찍힌 최종 내용 (직접수정·수기 발급 시 보관).
 * 원본 헌금 장부·교적은 바꾸지 않고 발급대장에만 남김.
 */
export interface ReceiptFinalContent {
  donorName: string;
  residentId?: string;
  address: string;
  donationType: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  amount: number;
  contributionForm?: ReceiptContributionForm;
  itemDescription?: string; // 품목·적요 (수기)
  note?: string; // 비고 / 수정 사유
}

export interface DonationReceiptIssuance {
  id: string;
  year: number;
  donorKey: string; // e.g., "member:m-01" | "external:ext-01" | "name:홍길동"
  donorType: "member" | "external";
  memberId?: string;
  externalDonorId?: string;
  donorName: string;
  serialNumber: string; // e.g., "2026-0001"
  channel: IssuedReceiptChannel;
  issuedAt: string; // ISO timestamp
  emailedTo?: string;
  attachedDocNames?: string[];
  totalAmountSnapshot: number; // 최종 발급 금액 (직접수정·수기는 수정된 금액)
  /** 없으면 일반 발급 */
  kind?: ReceiptIssuanceKind;
  /** 직접수정·수기 발급본의 최종 내용 (residentId 원문은 클라우드에서 donor_identities 로 분리 저장) */
  finalContent?: ReceiptFinalContent;
  /** 직접수정 시 원본 장부 집계 (참고용) */
  originalDonorName?: string;
  originalAmount?: number;
  /** 수기 영수증이 교적/외부 주소록에서 불러온 경우 연결 정보 */
  linkedDonorKey?: string;
}

export interface AggregatedReceiptDonor {
  donorKey: string;
  donorType: "member" | "external";
  memberId?: string;
  externalDonorId?: string;
  donorName: string;
  email: string;
  phone: string;
  address: string;
  residentId?: string; // 교적 저장 식별번호 (영수증 법정 서식 인쇄·홈택스 CSV 에서만 원문 사용, 화면은 마스킹)
  offeringCount: number;
  totalAmount: number;
  categoryBreakdown: { categoryName: string; amount: number; count: number }[];
  monthlyBreakdown: { month: number; amount: number; count: number }[];
  earliestDate: string;
  latestDate: string;
  issuance?: DonationReceiptIssuance;
  /** 이 영수증 금액에 포함된 헌금 기록 id (헌금목록 대조용) */
  offeringIds?: string[];
  /** 수기 영수증 행 (헌금 장부 집계가 아닌 발급대장 단건) */
  isManual?: boolean;
}

export interface DonationReceipt {
  id: string;
  year: number;
  memberId: string;
  donorName: string;
  totalAmount: number;
  issuedAt?: string;
  status: "대기" | "발급완료";
}
