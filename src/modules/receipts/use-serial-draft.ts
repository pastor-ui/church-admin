"use client";

import { useState } from "react";
import {
  currentIssueYear,
  findSerialConflict,
  formatSerialNumber,
  parseSerialNumber,
} from "./serial-number";
import type { DonationReceiptIssuance } from "./types";

/**
 * 영수증 1장의 일련번호 입력 상태
 *  - defaultSerial: 이미 발급된 영수증이면 기존 번호, 새 영수증이면 `발급 연도 최대 번호 + 1`
 *  - resetKey 가 바뀌면(다른 영수증을 열면) 입력값을 버리고 기본 번호로 돌아감
 *  - 입력하지 않은 동안에는 기본 번호를 계속 따라감 (다른 사람이 먼저 발급해도 다음 번호로 갱신)
 */
export function useSerialDraft(
  defaultSerial: string,
  resetKey: string,
  records: DonationReceiptIssuance[],
  excludeId?: string
) {
  const [state, setState] = useState<{ key: string; input: string | null }>({
    key: resetKey,
    input: null,
  });
  const input = state.key === resetKey ? state.input : null;

  const base = parseSerialNumber(defaultSerial) ?? { year: currentIssueYear(), seq: 1 };
  const baseSerial = formatSerialNumber(base.year, base.seq);
  const seqInput = input ?? String(base.seq);
  const seqNum = Number(seqInput);
  const serialNumber =
    seqInput !== "" && Number.isFinite(seqNum) && seqNum >= 1
      ? formatSerialNumber(base.year, seqNum)
      : baseSerial;
  const conflict = Boolean(findSerialConflict(records, serialNumber, excludeId));

  return {
    year: base.year,
    seqInput,
    setSeqInput: (next: string) => setState({ key: resetKey, input: next }),
    serialNumber,
    baseSerial,
    changed: serialNumber !== baseSerial,
    reset: () => setState({ key: resetKey, input: null }),
    conflict,
  };
}
