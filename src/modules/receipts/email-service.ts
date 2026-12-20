import type { ChurchSettings, SupportingDocumentSlot } from "@/modules/settings/types";
import type { AggregatedReceiptDonor } from "./types";

export interface ReceiptEmailDraft {
  to: string;
  subject: string;
  body: string;
  attachedDocuments: SupportingDocumentSlot[];
}

export interface ReceiptEmailSendResult {
  ok: boolean;
  mode: "mailto-local" | "cloud-api";
  sentAt: string;
  mailtoUrl?: string;
  message: string;
}

export function buildReceiptEmailDraft(params: {
  donor: AggregatedReceiptDonor;
  year: number;
  serialNumber: string;
  settings: ChurchSettings;
  selectedDocs: SupportingDocumentSlot[];
}): ReceiptEmailDraft {
  const { donor, year, serialNumber, settings, selectedDocs } = params;
  const formattedAmount = `${donor.totalAmount.toLocaleString("ko-KR")}원`;
  const docListText =
    selectedDocs.length > 0
      ? selectedDocs
          .map(
            (d, i) =>
              `  ${i + 1}. ${d.label}${d.fileName ? ` (${d.fileName})` : ""}`
          )
          .join("\n")
      : "  (첨부 증빙 서류 없음)";

  const subject = `[${settings.shortName}] ${year}년 귀속 기부금 영수증 안내 (${donor.donorName} 성도님)`;
  const body = [
    `평안하신지요, ${donor.donorName} 성도님.`,
    `${settings.officialName} 재정부입니다.`,
    "",
    `${year}년 한 해 동안 교회를 위해 귀한 헌금으로 섬겨 주심에 깊이 감사드립니다.`,
    `연말정산 소득공제용 ${year}년 귀속 기부금 영수증(일련번호: ${serialNumber})을 아래와 같이 안내드립니다.`,
    "",
    `■ 기부금 영수증 요약`,
    `  - 기부자명: ${donor.donorName}`,
    `  - 기부유형: 종교단체 기부금 (코드 ${settings.donationCode || "41"})`,
    `  - 귀속연도: ${year}년 (총 ${donor.offeringCount}건)`,
    `  - 연간 합계: ${formattedAmount}`,
    `  - 발행단체: ${settings.officialName} (고유번호 ${settings.registrationNumber})`,
    "",
    `■ 함께 첨부되는 교회 증빙 서류`,
    docListText,
    "",
    `※ 참고: 국세청 홈택스 전자기부금영수증으로 이미 제출된 경우 중복 공제되지 않도록 유의해 주시기 바랍니다.`,
    "",
    `${settings.officialName} 드림`,
    `대표자 ${settings.representativeName} ${settings.representativeTitle}`,
  ].join("\n");

  return {
    to: donor.email || "",
    subject,
    body,
    attachedDocuments: selectedDocs,
  };
}

/**
 * 4단계 클라우드(Supabase Edge Function / Resend 등) 연동 시
 * 이 함수 내부만 실제 메일 발송 API 호출로 교체하면 UI 변경 없이 자동 발송으로 전환됩니다.
 */
export async function dispatchReceiptEmail(
  draft: ReceiptEmailDraft,
  mode: "mailto-local" | "record-only" = "mailto-local"
): Promise<ReceiptEmailSendResult> {
  const sentAt = new Date().toISOString();
  const mailtoUrl = `mailto:${encodeURIComponent(
    draft.to
  )}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(
    draft.body
  )}`;

  if (mode === "mailto-local" && typeof window !== "undefined" && draft.to) {
    window.open(mailtoUrl, "_blank", "noopener,noreferrer");
  }

  return {
    ok: true,
    mode: "mailto-local",
    sentAt,
    mailtoUrl,
    message: draft.to
      ? `${draft.to} 주소로 메일 발송 초안을 열고 'PDF 발급 완료'로 기록했습니다.`
      : "'PDF 발급 완료' 상태로 기록했습니다.",
  };
}
