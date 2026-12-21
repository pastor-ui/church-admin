import { normalizeResidentId } from "@/modules/members/resident-id";
import type {
  AggregatedReceiptDonor,
  ReceiptFinalContent,
} from "./types";

/**
 * 기부금 영수증 "실제 출력 내용" 계산 유틸
 *  - 장부 집계(원본) → 기본 출력 내용
 *  - 직접수정·수기 발급본 → 발급대장에 보관된 최종 내용
 */

export const RECEIPT_DONATION_TYPE_OPTIONS: { label: string; code?: string }[] = [
  { label: "종교단체 기부금" }, // 교회 설정의 기부금 코드(기본 41)
  { label: "일반기부금(지정기부금)", code: "40" },
  { label: "특례기부금(법정기부금)", code: "10" },
];

export const DEFAULT_DONATION_TYPE = "종교단체 기부금";

export function donationTypeCode(type: string, churchCode: string): string {
  const opt = RECEIPT_DONATION_TYPE_OPTIONS.find((o) => o.label === type);
  return opt?.code ?? (churchCode || "41");
}

export function formatPeriod(start: string, end: string): string {
  const dot = (d: string) => (d ? d.replace(/-/g, ".") : "");
  return `${dot(start)} ~ ${dot(end)}`;
}

/** 장부 집계 그대로의 출력 내용 */
export function buildBaseContent(
  donor: AggregatedReceiptDonor,
  year: number
): ReceiptFinalContent {
  return {
    donorName: donor.donorName,
    residentId: normalizeResidentId(donor.residentId),
    address: donor.address ?? "",
    donationType: DEFAULT_DONATION_TYPE,
    periodStart: `${year}-01-01`,
    periodEnd: `${year}-12-31`,
    amount: donor.totalAmount,
    note: "",
  };
}

/** 발급대장에 보관된 최종 내용이 있으면 그것, 없으면 장부 집계 */
export function getEffectiveContent(
  donor: AggregatedReceiptDonor,
  year: number
): ReceiptFinalContent {
  return donor.issuance?.finalContent ?? buildBaseContent(donor, year);
}

/** 장부 집계와 달라진 출력 내용인지 (비고·사유만 적어도 직접수정으로 봄) */
export function isContentModified(
  draft: ReceiptFinalContent,
  base: ReceiptFinalContent
): boolean {
  return (
    draft.donorName.trim() !== base.donorName.trim() ||
    (normalizeResidentId(draft.residentId) ?? "") !==
      (normalizeResidentId(base.residentId) ?? "") ||
    draft.address.trim() !== base.address.trim() ||
    draft.donationType !== base.donationType ||
    draft.periodStart !== base.periodStart ||
    draft.periodEnd !== base.periodEnd ||
    draft.amount !== base.amount ||
    (draft.note ?? "").trim() !== (base.note ?? "").trim()
  );
}

export function csvEscape(v: string | number | undefined | null): string {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export function downloadCsv(fileName: string, header: string[], rows: (string | number)[][]) {
  const bom = "﻿";
  const body = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([bom + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 근거법령 표기: 종교단체 기본 근거법령(「법인세법 시행령」 제39조제1항제1호마목)에
 * 서식 작성방법의 코드 `(405)`가 빠져 있으면 화면·인쇄에서만 붙여 보여 줌 (저장값은 그대로)
 */
export function formatLegalBasis(text: string | undefined): string {
  const t = (text ?? "").trim();
  if (!t || /\(\s*\d{3}\s*\)/.test(t)) return t;
  return t.replace(/\s+/g, "").includes("제39조제1항제1호마목") ? `${t} (405)` : t;
}
