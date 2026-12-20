import type { FinanceAuditChange, FinanceAuditLog } from "@/modules/finance/audit";
import { normalizeResidentId } from "@/modules/members/resident-id";
import { contributionFormLabel, RECEIPT_KIND_LABELS, type DonationReceiptIssuance } from "./types";

/**
 * 기부금 영수증 직접수정·수기 발급/삭제 감사 로그 항목 생성.
 * ⚠️ 주민등록번호 원문은 절대 넣지 않음 (입력 여부·변경 여부만 표시)
 */
type AuditEntry = Omit<
  FinanceAuditLog,
  "id" | "at" | "actorId" | "actorName" | "actorEmail" | "actorRole"
>;

function won(n: number | undefined): string {
  return `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
}

export function needsReceiptAudit(r: Pick<DonationReceiptIssuance, "kind">): boolean {
  return r.kind === "edited" || r.kind === "manual";
}

export function buildReceiptAuditEntry(
  record: DonationReceiptIssuance,
  action: "issue" | "cancel",
  options: { originalResidentId?: string } = {}
): AuditEntry {
  const kind = record.kind ?? "standard";
  const kindLabel = RECEIPT_KIND_LABELS[kind];
  const final = record.finalContent;
  const finalName = final?.donorName ?? record.donorName;
  const finalAmount = final?.amount ?? record.totalAmountSnapshot;

  const changes: FinanceAuditChange[] = [
    { field: "kind", label: "발급 구분", before: "", after: kindLabel },
    {
      field: "serialNumber",
      label: "일련번호",
      before: "",
      after: record.serialNumber,
    },
  ];
  if (kind === "edited") {
    if (record.originalDonorName && record.originalDonorName !== finalName) {
      changes.push({
        field: "donorName",
        label: "성명",
        before: record.originalDonorName,
        after: finalName,
      });
    }
    if (
      typeof record.originalAmount === "number" &&
      record.originalAmount !== finalAmount
    ) {
      changes.push({
        field: "amount",
        label: "금액",
        before: won(record.originalAmount),
        after: won(finalAmount),
      });
    }
    const before = normalizeResidentId(options.originalResidentId);
    const after = normalizeResidentId(final?.residentId);
    if (before !== after) {
      // 원문 대신 변경 사실만 기록
      changes.push({
        field: "residentId",
        label: "주민등록번호",
        before: before ? "저장된 번호" : "미입력",
        after: after ? "직접 입력한 번호" : "빈칸 출력",
      });
    }
  } else {
    changes.push({
      field: "amount",
      label: "금액",
      before: "",
      after: `${won(finalAmount)}${
        final?.contributionForm ? ` (${contributionFormLabel(final.contributionForm)})` : ""
      }`,
    });
  }
  if (final?.periodStart || final?.periodEnd) {
    changes.push({
      field: "period",
      label: "기부기간",
      before: "",
      after: `${final?.periodStart ?? ""} ~ ${final?.periodEnd ?? ""}`,
    });
  }
  if (final?.note?.trim()) {
    changes.push({
      field: "note",
      label: kind === "manual" ? "품목·적요/사유" : "수정 사유",
      before: "",
      after: final.note.trim(),
    });
  } else if (final?.itemDescription?.trim()) {
    changes.push({
      field: "item",
      label: "품목·적요",
      before: "",
      after: final.itemDescription.trim(),
    });
  }

  const head = action === "issue" ? `[${kindLabel}] 발급` : `[${kindLabel}] 발급 취소·삭제`;
  return {
    area: "receipt",
    action,
    targetId: record.id,
    targetDate:
      final?.periodEnd && /^\d{4}-\d{2}-\d{2}$/.test(final.periodEnd)
        ? final.periodEnd
        : `${record.year}-12-31`,
    summary: `${head} · ${record.year}년 귀속 No.${record.serialNumber} · ${finalName} · ${won(
      finalAmount
    )}${
      kind === "edited" &&
      typeof record.originalAmount === "number" &&
      record.originalAmount !== finalAmount
        ? ` (원본 ${won(record.originalAmount)})`
        : ""
    }`,
    changes,
  };
}
