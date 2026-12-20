"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Printer,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Paperclip,
  FileCheck2,
  Send,
  ShieldAlert,
  PencilLine,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ListChecks,
} from "lucide-react";
import {
  isValidResidentIdInput,
  maskResidentId,
  normalizeResidentId,
} from "@/modules/members/resident-id";
import { ResidentIdField } from "@/modules/members/components/ResidentIdField";
import { formatKRW, getTodayISO, useChurchStore } from "@/lib/mock-store";
import { formatKoreanAmountHint } from "@/lib/amount-utils";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import { useAuth } from "@/modules/auth/AuthProvider";
import { canManageDonationReceipts } from "@/modules/auth/permissions";
import {
  buildReceiptEmailDraft,
  dispatchReceiptEmail,
} from "../email-service";
import {
  RECEIPT_DONATION_TYPE_OPTIONS,
  buildBaseContent,
  donationTypeCode,
  formatPeriod,
  getEffectiveContent,
  isContentModified,
} from "../receipt-content";
import type { AggregatedReceiptDonor, ReceiptFinalContent } from "../types";
import { SealMissingNotice } from "./ChurchInfoMissingBanner";
import { DonorOfferingListModal } from "./DonorOfferingListModal";

/** `종교단체 기부금` → [`종교단체`, `기부금`] (유형 칸 두 줄 표기 — 글자 중간이 끊기지 않게) */
function splitDonationTypeLabel(label: string): string[] {
  const m = label.trim().match(/^(.+?)\s*(기부금)$/);
  return m ? [m[1], m[2]] : [label];
}

interface ReceiptPreviewModalProps {
  donor: AggregatedReceiptDonor | null;
  year: number;
  previewSerialNumber: string;
  onClose: () => void;
  onIssued: (message: string) => void;
  /** 주민등록번호 자동 기입 (해제 시 빈칸 출력) */
  autoFillResidentId: boolean;
  onToggleAutoFill: (next: boolean) => void;
}

export function ReceiptPreviewModal({
  donor,
  year,
  previewSerialNumber,
  onClose,
  onIssued,
  autoFillResidentId,
  onToggleAutoFill,
}: ReceiptPreviewModalProps) {
  const { settings, recordReceiptIssuance } = useChurchStore();
  const { effectiveRoles } = useAuth();
  // 출력 직전 직접 수정은 담임목사·재정 담당자만
  const canEditContent = canManageDonationReceipts(effectiveRoles);

  // 장부 집계(원본) / 실제 출력 내용(직접 수정 초안)
  const baseContent = useMemo<ReceiptFinalContent | null>(
    () => (donor ? buildBaseContent(donor, year) : null),
    [donor, year]
  );
  const [draft, setDraft] = useState<ReceiptFinalContent | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [showOfferingList, setShowOfferingList] = useState(false);
  // 직인: 없거나 이미지가 깨져 있으면 `(인)` 칸을 비워 출력 (발급·인쇄는 그대로 가능)
  const [brokenSealUrl, setBrokenSealUrl] = useState<string | null>(null);
  const sealUrl =
    settings.sealImageDataUrl && settings.sealImageDataUrl !== brokenSealUrl
      ? settings.sealImageDataUrl
      : null;
  const donorKeyForDraft = donor
    ? `${donor.donorKey}|${donor.issuance?.id ?? ""}|${year}`
    : "";
  useEffect(() => {
    if (!donor) {
      setDraft(null);
      return;
    }
    const initial = getEffectiveContent(donor, year);
    setDraft({ ...initial, residentId: initial.residentId ?? "" });
    setEditOpen(donor.issuance?.kind === "edited" && canEditContent);
    setShowOfferingList(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donorKeyForDraft]);

  const [recipientEmail, setRecipientEmail] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "mailto-local" | "record-only" | null
  >(null);

  const effectiveSerial = donor?.issuance?.serialNumber ?? previewSerialNumber;
  const isManual = Boolean(donor?.isManual);
  const content: ReceiptFinalContent | null = draft ?? baseContent;
  const modified =
    !isManual && content && baseContent
      ? isContentModified(content, baseContent)
      : false;
  const draftResidentInvalid =
    Boolean(content?.residentId?.trim()) &&
    !isValidResidentIdInput(content?.residentId ?? "");
  const printedResidentId = autoFillResidentId
    ? normalizeResidentId(content?.residentId)
    : undefined;
  // 메일 초안·제목은 실제 출력 성명·금액 기준
  const emailDonor = useMemo(
    () =>
      donor && content
        ? { ...donor, donorName: content.donorName, totalAmount: content.amount }
        : donor,
    [donor, content]
  );
  const isAlreadyHometax =
    donor?.issuance?.channel === "홈택스 전자발급 완료";

  useEffect(() => {
    if (!donor || !emailDonor) return;
    setRecipientEmail(donor.email || "");
    const defaultDocIds = settings.supportingDocuments.map((d) => d.id);
    setSelectedDocIds(defaultDocIds);
    const draft = buildReceiptEmailDraft({
      donor: emailDonor,
      year,
      serialNumber: effectiveSerial,
      settings,
      selectedDocs: settings.supportingDocuments,
    });
    setEmailSubject(draft.subject);
    setEmailBody(draft.body);
    setShowDuplicateWarning(false);
    setPendingAction(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donorKeyForDraft, effectiveSerial, settings, content?.donorName, content?.amount]);

  const selectedDocs = useMemo(
    () =>
      settings.supportingDocuments.filter((d) => selectedDocIds.includes(d.id)),
    [settings.supportingDocuments, selectedDocIds]
  );

  // Sync draft body when attachments toggle
  const toggleDoc = (docId: string) => {
    if (!donor || !emailDonor) return;
    const nextIds = selectedDocIds.includes(docId)
      ? selectedDocIds.filter((id) => id !== docId)
      : [...selectedDocIds, docId];
    setSelectedDocIds(nextIds);
    const nextDocs = settings.supportingDocuments.filter((d) =>
      nextIds.includes(d.id)
    );
    const draft = buildReceiptEmailDraft({
      donor: emailDonor,
      year,
      serialNumber: effectiveSerial,
      settings,
      selectedDocs: nextDocs,
    });
    setEmailBody(draft.body);
  };

  if (!donor || !content || !baseContent) return null;

  const patchDraft = (patch: Partial<ReceiptFinalContent>) =>
    setDraft((prev) => ({ ...(prev ?? content), ...patch }));

  const validateContent = (): string | null => {
    if (!content.donorName.trim()) return "기부자 성명을 입력해 주세요.";
    if (draftResidentInvalid)
      return "주민등록번호는 숫자 13자리를 모두 입력하거나 비워 두세요.";
    if (!(content.amount > 0)) return "기부금액을 확인해 주세요.";
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(content.periodStart) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(content.periodEnd) ||
      content.periodStart > content.periodEnd
    )
      return "기부기간(시작일~종료일)을 확인해 주세요.";
    if (modified && !(content.note ?? "").trim())
      return "직접 수정해 발급하려면 비고/수정 사유를 적어 주세요.";
    return null;
  };

  const handlePrintReceipt = () => {
    if (typeof window === "undefined") return;
    document.body.classList.add("printing-receipt");
    const cleanup = () => {
      document.body.classList.remove("printing-receipt");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  const executeIssue = async (mode: "mailto-local" | "record-only") => {
    const problem = isManual ? null : validateContent();
    if (problem) {
      window.alert(problem);
      setShowDuplicateWarning(false);
      setPendingAction(null);
      return;
    }
    const result = await dispatchReceiptEmail(
      {
        to: recipientEmail.trim(),
        subject: emailSubject,
        body: emailBody,
        attachedDocuments: selectedDocs,
      },
      mode
    );
    if (isManual) {
      // 수기 영수증은 작성 시 이미 발급대장에 저장됨 → 재출력·메일만
      setShowDuplicateWarning(false);
      setPendingAction(null);
      onIssued(`[수기] ${content.donorName} — ${result.message}`);
      return;
    }
    recordReceiptIssuance({
      year,
      donorKey: donor.donorKey,
      donorType: donor.donorType,
      memberId: donor.memberId,
      externalDonorId: donor.externalDonorId,
      donorName: modified ? content.donorName.trim() : donor.donorName,
      channel: "PDF 발급 완료",
      totalAmountSnapshot: donor.totalAmount,
      emailedTo: recipientEmail.trim() || undefined,
      attachedDocNames: selectedDocs.map((d) =>
        d.fileName ? `${d.label}(${d.fileName})` : d.label
      ),
      ...(modified
        ? {
            kind: "edited" as const,
            finalContent: {
              ...content,
              donorName: content.donorName.trim(),
              address: content.address.trim(),
              note: (content.note ?? "").trim(),
              residentId: normalizeResidentId(content.residentId),
            },
            originalDonorName: donor.donorName,
            originalAmount: donor.totalAmount,
            originalResidentId: donor.residentId,
          }
        : {}),
    });
    setShowDuplicateWarning(false);
    setPendingAction(null);
    onIssued(
      `${content.donorName} 성도님 — ${result.message}${
        modified ? " (직접수정 발급본으로 발급대장에 보관)" : ""
      }`
    );
  };

  const handleRequestIssue = (mode: "mailto-local" | "record-only") => {
    if (isAlreadyHometax) {
      setPendingAction(mode);
      setShowDuplicateWarning(true);
      return;
    }
    void executeIssue(mode);
  };

  const today = getTodayISO();
  const [tYear, tMonth, tDay] = today.split("-");
  const koreanHint = formatKoreanAmountHint(content.amount);
  const typeCode = donationTypeCode(content.donationType, settings.donationCode);
  // 법정 서식의 구분란은 "금전 또는 현물"로 적도록 정해져 있어 인쇄본에서만 `현물` 표기를 유지 (수기 헌물 기부 외에는 모두 금전)
  const isInKind = isManual && content.contributionForm === "현물";
  const inKindItem = isInKind ? content.itemDescription?.trim() ?? "" : "";
  const remarkText = [
    isInKind ? "" : content.itemDescription?.trim() ?? "",
    content.note?.trim() ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
    {showOfferingList && (
      <DonorOfferingListModal
        donor={donor}
        year={year}
        onClose={() => setShowOfferingList(false)}
      />
    )}
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/55 backdrop-blur-xs receipt-modal-backdrop">
      <div className="w-full max-w-6xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-h-[94vh] flex flex-col receipt-modal-shell">
        {/* Modal Top Bar (hidden on print) */}
        <div className="no-print bg-white px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                기부금 영수증 미리보기 · 발송 ({content.donorName})
                {isManual && (
                  <span className="ml-1.5 align-middle text-[11px] font-bold px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200">
                    수기
                  </span>
                )}
                {modified && (
                  <span className="ml-1.5 align-middle text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300">
                    직접수정
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500">
                종교단체 법정 서식 (기부금 코드 {settings.donationCode || "41"})
                · 일련번호 <span className="tabular-nums font-bold">{effectiveSerial}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFillResidentId}
                onChange={(e) => onToggleAutoFill(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
              />
              주민등록번호 자동 기입
            </label>
            {!isManual && (
              <button
                type="button"
                onClick={() => setShowOfferingList(true)}
                title="이 영수증 금액에 포함된 헌금 내역 확인 (인쇄되지 않음)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-xs font-bold text-teal-800"
              >
                <ListChecks className="w-3.5 h-3.5" />
                헌금목록
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              <Printer className="w-3.5 h-3.5" />
              영수증 인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Duplicate Issuance Warning Banner */}
        {isAlreadyHometax && (
          <div className="no-print bg-rose-50 border-b border-rose-200 px-5 py-3 flex items-start gap-2.5 text-xs text-rose-900 shrink-0">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                이중 제출로 인한 중복 공제 주의 — 이미 &apos;홈택스 전자발급
                완료&apos;된 대상자입니다.
              </p>
              <p className="text-rose-800 mt-0.5">
                홈택스 전자기부금영수증과 종이/PDF 영수증을 이중 제출하면
                연말정산 중복 공제 가산세가 발생할 수 있습니다. 단순 확인용
                출력이 아니라면 중복 발급에 각별히 주의하세요.
              </p>
            </div>
          </div>
        )}

        {!sealUrl && (
          <SealMissingNotice className="bg-white border-b border-slate-200 px-5 py-2 shrink-0" />
        )}

        {/* Body Split: Left Statutory Form Preview / Right Email Dispatch Panel */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-5 receipt-modal-body">
          {/* LEFT: Formal Statutory Receipt (Printable Area) */}
          <div className="lg:col-span-7 receipt-print-sheet">
            <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 text-slate-900 space-y-5 print:border-0 print:shadow-none print:p-0">
              {/* Statutory Form Header */}
              <div className="flex items-start justify-between text-[13px] text-slate-500">
                <span>
                  ■ 소득세법 시행규칙 [별지 제45호의2서식] (종교단체용)
                </span>
                <span className="tabular-nums font-bold text-slate-800 border border-slate-400 px-2 py-0.5">
                  일련번호: {effectiveSerial}
                </span>
              </div>

              <h1 className="text-center text-2xl font-extrabold tracking-[0.25em] text-slate-900 py-1 border-b-2 border-slate-900">
                기 부 금 영 수 증
              </h1>

              {/* 1. 기부자 */}
              <div>
                <h3 className="text-xs font-bold text-slate-800 mb-1.5">
                  ① 기부자
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold w-24 whitespace-nowrap">
                        성 명
                      </td>
                      <td className="border border-slate-400 px-3 py-2 font-bold">
                        {content.donorName}
                      </td>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold w-24 whitespace-nowrap">
                        주민등록번호
                      </td>
                      <td className="border border-slate-400 px-3 py-2 tabular-nums whitespace-nowrap">
                        {printedResidentId ? (
                          <>
                            {/* 화면에는 뒷자리 가림, 법정 서식 인쇄·PDF 저장 시에만 원문 */}
                            <span className="print:hidden font-semibold text-slate-900 tracking-wide">
                              {maskResidentId(printedResidentId)}
                              <span className="ml-1 text-[10px] font-normal text-slate-400">
                                (인쇄 시 전체 표시)
                              </span>
                            </span>
                            <span className="hidden print:inline font-semibold text-slate-900 tracking-wide">
                              {printedResidentId}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400 print:hidden">
                            {autoFillResidentId
                              ? "(미입력 / 직접 기재)"
                              : "(자동 기입 꺼짐 — 빈칸 출력)"}
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold whitespace-nowrap">
                        주 소
                      </td>
                      <td
                        colSpan={3}
                        className="border border-slate-400 px-3 py-2"
                      >
                        {content.address || "-"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 2. 기부금 단체 */}
              <div>
                <h3 className="text-xs font-bold text-slate-800 mb-1.5">
                  ② 기부금 단체
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold w-24 whitespace-nowrap">
                        단 체 명
                      </td>
                      <td className="border border-slate-400 px-3 py-2 font-bold whitespace-nowrap">
                        {settings.officialName}
                      </td>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold w-24 whitespace-nowrap">
                        고 유 번 호
                      </td>
                      <td className="border border-slate-400 px-3 py-2 tabular-nums font-semibold whitespace-nowrap">
                        {settings.registrationNumber}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold whitespace-nowrap">
                        소 재 지
                      </td>
                      <td
                        colSpan={3}
                        className="border border-slate-400 px-3 py-2"
                      >
                        {settings.address}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-400 bg-slate-50 px-2.5 py-2 font-semibold whitespace-nowrap">
                        근거 법령
                      </td>
                      <td
                        colSpan={3}
                        className="border border-slate-400 px-3 py-2 text-[13px]"
                      >
                        {settings.legalBasis}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 3. 기부금 모집처 — 단체에 직접 기부한 경우에는 적지 않음 (서식 작성방법 2) */}
              <p className="text-xs text-slate-800">
                <strong>③ 기부금 모집처(언론기관 등)</strong>
                <span className="ml-2 text-slate-600">해당 없음 (단체에 직접 기부)</span>
              </p>

              {/* 4. 기부내용 */}
              <div>
                <h3 className="text-xs font-bold text-slate-800 mb-1.5">
                  ④ 기부내용 (기부금 유형 코드: {typeCode})
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-center font-semibold whitespace-nowrap">
                      <td className="border border-slate-400 px-2 py-2 w-24 whitespace-nowrap">유형</td>
                      <td className="border border-slate-400 px-2 py-2 w-14">
                        코드
                      </td>
                      <td className="border border-slate-400 px-2 py-2 w-14">
                        구분
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        연월일(기간)
                      </td>
                      <td className="border border-slate-400 px-2 py-2 w-16">
                        건수
                      </td>
                      <td className="border border-slate-400 px-2 py-2 text-right">
                        기부 금액
                      </td>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="text-center">
                      <td className="border border-slate-400 px-2 py-2 font-semibold leading-snug">
                        {splitDonationTypeLabel(content.donationType).map((part) => (
                          <span key={part} className="block whitespace-nowrap">
                            {part}
                          </span>
                        ))}
                      </td>
                      <td className="border border-slate-400 px-2 py-2.5 tabular-nums font-bold">
                        {typeCode}
                      </td>
                      <td className="border border-slate-400 px-2 py-2.5 font-semibold whitespace-nowrap">
                        {isInKind ? "현물" : "금전"}
                      </td>
                      <td className="border border-slate-400 px-2 py-2.5 tabular-nums whitespace-nowrap">
                        {formatPeriod(content.periodStart, content.periodEnd)}
                      </td>
                      <td className="border border-slate-400 px-2 py-2.5 tabular-nums whitespace-nowrap">
                        {isManual ? "1건" : `${donor.offeringCount}건`}
                      </td>
                      <td className="border border-slate-400 px-2.5 py-2.5 text-right tabular-nums font-extrabold text-sm whitespace-nowrap">
                        {formatKRW(content.amount)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td
                        colSpan={6}
                        className="border border-slate-400 px-3 py-2 text-[13px] text-slate-700"
                      >
                        <span className="font-semibold">
                          합계 금액 (한글 표기):
                        </span>{" "}
                        <span className="font-bold text-slate-900">
                          일금 {koreanHint || `${content.amount.toLocaleString("ko-KR")}원`} 정
                        </span>
                        {inKindItem && (
                          <span className="block mt-0.5 text-slate-900">
                            내용 (품명·수량·단가): {inKindItem}
                          </span>
                        )}
                        {remarkText && (
                          <span className="block mt-0.5 text-slate-600">
                            비고: {remarkText}
                          </span>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Legal Attestation & Church Seal */}
              <div className="pt-2 space-y-4">
                <p className="text-xs text-slate-800 leading-relaxed text-center">
                  「소득세법」 제34조, 「조세특례제한법」 제58조·제76조·제88조의4 및
                  「법인세법」 제24조에 따른 기부금을 위와 같이 기부하였음을
                  증명하여 주시기 바랍니다.
                </p>

                <div className="flex items-baseline justify-between gap-4 pr-2 text-slate-800">
                  <p className="text-xs font-semibold">
                    {tYear}년 {tMonth}월 {tDay}일
                  </p>
                  <p className="text-sm">
                    신청인{" "}
                    <span className="mx-2 font-semibold text-slate-900">{content.donorName}</span>
                    <span className="text-xs text-slate-600">(서명 또는 인)</span>
                  </p>
                </div>

                <p className="text-xs text-slate-800 text-center border-t border-slate-300 pt-4">
                  위와 같이 기부금을 기부받았음을 증명합니다.
                </p>

                <p className="text-xs font-semibold text-center text-slate-800">
                  {tYear}년 {tMonth}월 {tDay}일
                </p>

                <div className="flex items-center justify-end gap-4 pt-2 pr-2">
                  <div className="text-right space-y-1">
                    <p className="text-sm font-bold text-slate-900">
                      기부금 수령인: {settings.officialName}
                    </p>
                    <p className="text-sm font-semibold text-slate-800">
                      대표자 {settings.representativeName}{" "}
                      {settings.representativeTitle}
                    </p>
                  </div>

                  {/* Church Seal Image Auto-Stamp */}
                  <div
                    className={`${sealUrl ? "min-w-16 h-16" : "w-24 h-24"} flex items-center justify-center shrink-0`}
                  >
                    {sealUrl ? (
                      <img
                        src={sealUrl}
                        alt="교회 직인"
                        onError={() => setBrokenSealUrl(sealUrl)}
                        className="w-16 h-16 object-contain opacity-90 mix-blend-multiply"
                      />
                    ) : (
                      // 직접 날인할 자리: 실제 직인 크기(약 2.4cm)만큼 비워 두고 `(인)`만 표시
                      <span className="w-24 h-24 flex items-center justify-center text-sm text-slate-500">
                        (인)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Email Dispatch Preparation Panel (hidden on print) */}
          <div className="no-print lg:col-span-5 space-y-4">
            {/* 출력 내용 직접 수정 (담임목사·재정 담당자) */}
            {isManual ? (
              <div className="rounded-2xl bg-violet-50/70 border border-violet-200 px-4 py-3 text-xs text-violet-950 space-y-1">
                <p className="font-bold">수기 영수증 (헌금 장부와 분리)</p>
                <p className="text-violet-900/80">
                  발급대장에 저장된 내용 그대로 다시 인쇄·발송합니다. 내용을
                  바꾸려면 목록에서 삭제 후 다시 작성해 주세요.
                </p>
              </div>
            ) : (
              canEditContent && (
                <div className="bg-white rounded-2xl border border-amber-300/80 shadow-sm overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setEditOpen((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-amber-50/50"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <PencilLine className="w-4 h-4 text-amber-700" />
                      출력 내용 직접 수정
                      {modified && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-300">
                          수정됨
                        </span>
                      )}
                    </span>
                    {editOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                  {editOpen && (
                    <div className="px-4 pb-4 space-y-3 border-t border-amber-200/70 pt-3">
                      <p className="text-[12px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5">
                        이 수정은 영수증 발급본에만 적용되며, 교회 헌금 장부와
                        통장 잔액은 바뀌지 않습니다.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">기부자 성명</span>
                          <input
                            type="text"
                            value={content.donorName}
                            onChange={(e) => patchDraft({ donorName: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900"
                          />
                        </label>
                        <div className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">주민등록번호</span>
                          <ResidentIdField
                            key={donorKeyForDraft}
                            value={content.residentId ?? ""}
                            onChange={(v) => patchDraft({ residentId: v })}
                            clearLabel="빈칸으로"
                            size="sm"
                          />
                        </div>
                      </div>
                      <label className="block text-xs font-bold text-slate-700 space-y-1">
                        <span className="block">주소</span>
                        <input
                          type="text"
                          value={content.address}
                          onChange={(e) => patchDraft({ address: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">기부유형</span>
                          <select
                            value={content.donationType}
                            onChange={(e) => patchDraft({ donationType: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                          >
                            {RECEIPT_DONATION_TYPE_OPTIONS.map((o) => (
                              <option key={o.label} value={o.label}>
                                {o.label} (코드{" "}
                                {donationTypeCode(o.label, settings.donationCode)})
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">
                            기부금액{" "}
                            <span className="font-normal text-slate-500">
                              (장부 집계 {formatKRW(donor.totalAmount)})
                            </span>
                          </span>
                          <KoreanAmountInput
                            value={content.amount}
                            onChange={(amt) => patchDraft({ amount: amt })}
                            compactHint
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">기부기간 시작</span>
                          <input
                            type="date"
                            value={content.periodStart}
                            onChange={(e) => patchDraft({ periodStart: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </label>
                        <label className="text-xs font-bold text-slate-700 space-y-1">
                          <span className="block">기부기간 종료</span>
                          <input
                            type="date"
                            value={content.periodEnd}
                            onChange={(e) => patchDraft({ periodEnd: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </label>
                      </div>
                      <label className="block text-xs font-bold text-slate-700 space-y-1">
                        <span className="block">
                          비고 / 수정 사유{" "}
                          {modified && <span className="text-rose-600">*</span>}
                        </span>
                        <input
                          type="text"
                          value={content.note ?? ""}
                          onChange={(e) => patchDraft({ note: e.target.value })}
                          placeholder="예: 12월 누락분 보정, 주소 변경 반영"
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] text-slate-500">
                          {modified
                            ? "발급하면 이 내용이 '직접수정' 발급본으로 발급대장에 그대로 보관됩니다."
                            : "장부 집계와 같은 내용입니다."}
                        </p>
                        {modified && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...baseContent,
                                residentId: baseContent.residentId ?? "",
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            원본 집계로 되돌리기
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-300">
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    이메일 발송 준비 &amp; 증빙 첨부
                  </h3>
                  <p className="text-[13px] text-slate-500">
                    설정 &gt; 직인·증빙 서류 항목이 자동 연동됩니다
                  </p>
                </div>
              </div>

              {/* Recipient Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  받는 사람 이메일
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="성도 이메일 입력 (예: member@example.com)"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
                {!recipientEmail && (
                  <p className="text-[13px] text-amber-700">
                    등록된 이메일이 없습니다. 직접 입력하거나 인쇄 후 전달해
                    주세요.
                  </p>
                )}
              </div>

              {/* Supporting Documents Checkboxes */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                  함께 첨부할 교회 증빙 서류
                </p>
                <div className="space-y-1.5">
                  {settings.supportingDocuments.map((doc) => {
                    const checked = selectedDocIds.includes(doc.id);
                    return (
                      <label
                        key={doc.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          checked
                            ? "bg-teal-50/60 border-teal-200 text-teal-950"
                            : "bg-slate-50 border-slate-300 text-slate-600"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDoc(doc.id)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                          />
                          <span className="font-semibold truncate">
                            {doc.label}
                          </span>
                        </span>
                        <span className="text-[12px] text-slate-400 shrink-0">
                          {doc.fileName ? doc.fileName : "미업로드"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Email Draft Preview */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  메일 제목
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
                />
                <label className="text-xs font-bold text-slate-700 block pt-1">
                  메일 본문 초안
                </label>
                <textarea
                  rows={8}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white px-3 py-2 text-xs text-slate-700 leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              {/* Duplicate Confirm Step if already Hometax */}
              {showDuplicateWarning && pendingAction && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    중복 공제 위험 확인
                  </p>
                  <p className="text-[13px] text-rose-800 leading-relaxed">
                    <strong>{content.donorName}</strong> 성도님은 이미{" "}
                    <strong>홈택스 전자발급 완료</strong> 상태입니다. 그래도
                    PDF 발급 완료로 변경·발송할까요?
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDuplicateWarning(false);
                        setPendingAction(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-600"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => void executeIssue(pendingAction)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                    >
                      주의 확인 후 계속 발급
                    </button>
                  </div>
                </div>
              )}

              {/* Dispatch Buttons */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleRequestIssue("mailto-local")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isManual
                    ? "메일 앱으로 열기 (mailto:)"
                    : "메일 앱으로 열기 (mailto:) & PDF 발급 완료 기록"}
                </button>
                {!isManual && (
                <button
                  type="button"
                  onClick={() => handleRequestIssue("record-only")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  인쇄·전달 완료 (PDF 발급 완료 상태로만 기록)
                </button>
                )}
                <p className="text-[12px] text-slate-400 text-center">
                  * 4단계 클라우드 연동 시 PDF·증빙 첨부 자동 이메일 발송 API로
                  즉시 연결됩니다.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
