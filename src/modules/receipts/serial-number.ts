import { kstTodayISO } from "@/lib/church-week";
import type { DonationReceiptIssuance } from "./types";

/**
 * 기부금 영수증 일련번호 `YYYY-NNNN`
 *  - 앞 4자리: 발급 연도(한국 날짜 기준). 귀속 연도가 아니라 실제로 발급한 해이므로 매년 자동으로 바뀜
 *  - 뒤 숫자: 그 해 발급대장에 저장된 번호 중 가장 큰 값 + 1 (사용자가 직접 고치면 그 다음 번호부터 이어짐)
 *  - 화면·인쇄·발급대장·CSV 모두 4자리(0001)로 맞춰 저장 (1만 이상은 자릿수 그대로)
 */

export const SERIAL_SEQ_DIGITS = 4;
/** 뒤 숫자 입력칸 최대 자릿수 */
export const SERIAL_SEQ_MAX_LENGTH = 6;

/** 오늘(한국 날짜)의 발급 연도 */
export function currentIssueYear(): number {
  return Number(kstTodayISO().slice(0, 4));
}

export function formatSerialNumber(year: number, seq: number): string {
  return `${year}-${String(Math.max(0, Math.floor(seq))).padStart(SERIAL_SEQ_DIGITS, "0")}`;
}

/** `2026-0011` → { year: 2026, seq: 11 } (형식이 다르면 null) */
export function parseSerialNumber(
  serial: string | undefined | null
): { year: number; seq: number } | null {
  const m = String(serial ?? "").trim().match(/^(\d{4})-(\d+)$/);
  if (!m) return null;
  return { year: Number(m[1]), seq: Number(m[2]) };
}

/** 입력칸 값 정리: 숫자만 남기고 최대 6자리 */
export function sanitizeSerialSeqInput(text: string): string {
  return text.replace(/\D/g, "").slice(0, SERIAL_SEQ_MAX_LENGTH);
}

/** 해당 발급 연도 번호(앞 4자리가 year) 중 가장 큰 뒤 숫자 (없으면 0) */
export function maxSerialSeq(
  records: Pick<DonationReceiptIssuance, "serialNumber">[],
  year: number
): number {
  return records.reduce((acc, r) => {
    const p = parseSerialNumber(r.serialNumber);
    return p && p.year === year ? Math.max(acc, p.seq) : acc;
  }, 0);
}

/** 새 영수증에 제안할 다음 일련번호 (해당 연도 최대 번호 + 1, 기록이 없으면 0001) */
export function nextSerialNumber(
  records: Pick<DonationReceiptIssuance, "serialNumber">[],
  year: number = currentIssueYear()
): string {
  return formatSerialNumber(year, maxSerialSeq(records, year) + 1);
}

/** 같은 번호를 이미 쓰고 있는 다른 발급 기록 (excludeId: 지금 고치고 있는 기록) */
export function findSerialConflict(
  records: DonationReceiptIssuance[],
  serial: string,
  excludeId?: string
): DonationReceiptIssuance | undefined {
  const target = parseSerialNumber(serial);
  if (!target) return undefined;
  return records.find((r) => {
    if (excludeId && r.id === excludeId) return false;
    const p = parseSerialNumber(r.serialNumber);
    return Boolean(p && p.year === target.year && p.seq === target.seq);
  });
}
