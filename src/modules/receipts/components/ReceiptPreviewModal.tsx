"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Loader2,
} from "lucide-react";
import {
  isValidResidentIdInput,
  normalizeResidentId,
} from "@/modules/members/resident-id";
import { ResidentIdField } from "@/modules/members/components/ResidentIdField";
import { formatKRW, getTodayISO, useChurchStore } from "@/lib/mock-store";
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
  getEffectiveContent,
  isContentModified,
} from "../receipt-content";
import type { AggregatedReceiptDonor, ReceiptFinalContent } from "../types";
import type { SupportingDocumentSlot } from "@/modules/settings/types";
import { SealMissingNotice } from "./ChurchInfoMissingBanner";
import { DonorOfferingListModal } from "./DonorOfferingListModal";
import { OfficialReceiptSheet } from "./OfficialReceiptSheet";
import { SerialNumberField } from "./SerialNumberField";
import { useSerialDraft } from "../use-serial-draft";
import { loadUncheckedDocIds, rememberDocChoice } from "../doc-choice";
import { printWithFileName, receiptFileTitle } from "../print-file-name";
import { usePersonalSeal } from "../seal-image";
import {
  docPageCount,
  hasDocFile,
  loadDocPages,
  type ReceiptDocPage,
} from "../receipt-docs";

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
  const {
    settings,
    members,
    externalDonors,
    receiptIssuances,
    recordReceiptIssuance,
    updateReceiptSerialNumber,
  } = useChurchStore();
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

  // 일련번호: 발급본은 기존 번호 유지, 새 영수증은 발급 연도의 다음 번호 (뒤 숫자는 직접 수정 가능)
  const issuedSerial = donor?.issuance?.serialNumber;
  const serialDraft = useSerialDraft(
    issuedSerial ?? previewSerialNumber,
    donorKeyForDraft,
    receiptIssuances,
    donor?.issuance?.id
  );
  const effectiveSerial = serialDraft.serialNumber;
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

  // 영수증 뒤에 붙일 증빙 서류 그림 (창을 열 때 한 번만 받음)
  const isOpen = Boolean(donor);
  const [docPages, setDocPages] = useState<Record<string, ReceiptDocPage[]>>({});
  const [docState, setDocState] = useState<"loading" | "ready" | "error">("loading");
  const [docRetry, setDocRetry] = useState(0);
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setDocState("loading");
    loadDocPages(settings.supportingDocuments)
      .then((pages) => {
        if (cancelled) return;
        setDocPages(pages);
        setDocState("ready");
      })
      .catch(() => {
        if (!cancelled) setDocState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, settings.supportingDocuments, docRetry]);

  // 대표자 도장 (교회 설정에서 등록한 경우)
  const personalSeal = usePersonalSeal(settings, isOpen, docRetry);

  /** 붙일 수 있는 서류: 파일이 등록되어 있고, 받아 본 결과 실제로 있는 것 */
  const isAttachable = useCallback(
    (d: SupportingDocumentSlot) =>
      hasDocFile(d) && (docState !== "ready" || Boolean(docPages[d.id])),
    [docPages, docState]
  );
  const selectedDocs = useMemo(
    () =>
      settings.supportingDocuments.filter(
        (d) => selectedDocIds.includes(d.id) && isAttachable(d)
      ),
    [settings.supportingDocuments, selectedDocIds, isAttachable]
  );
  const attachedPages = useMemo(
    () =>
      docState === "ready"
        ? selectedDocs.flatMap((d) =>
            (docPages[d.id] ?? []).map((page, i, all) => ({
              key: `${d.id}-${i}`,
              label: all.length > 1 ? `${d.label} (${i + 1}/${all.length})` : d.label,
              page,
            }))
          )
        : [],
    [docPages, docState, selectedDocs]
  );

  // 다른 영수증을 열 때만 받는 사람·서류 선택을 새로 채우고,
  // 일련번호·성명·금액만 바뀌면 메일 제목·본문만 다시 만듦 (입력한 이메일 주소는 유지)
  const emailDraftKeyRef = useRef("");
  useEffect(() => {
    if (!donor || !emailDonor) return;
    const donorChanged = emailDraftKeyRef.current !== donorKeyForDraft;
    emailDraftKeyRef.current = donorKeyForDraft;
    let docs = selectedDocs;
    if (donorChanged) {
      setRecipientEmail(donor.email || "");
      // 서류 선택은 앞 영수증에서 고른 그대로 이어감
      const unchecked = loadUncheckedDocIds();
      const chosen = settings.supportingDocuments.filter((d) => !unchecked.includes(d.id));
      setSelectedDocIds(chosen.map((d) => d.id));
      docs = chosen.filter(isAttachable);
      setShowDuplicateWarning(false);
      setPendingAction(null);
    }
    const draft = buildReceiptEmailDraft({
      donor: emailDonor,
      year,
      serialNumber: effectiveSerial,
      settings,
      selectedDocs: docs,
    });
    setEmailSubject(draft.subject);
    setEmailBody(draft.body);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donorKeyForDraft, effectiveSerial, settings, content?.donorName, content?.amount, isAttachable]);

  // Sync draft body when attachments toggle
  const toggleDoc = (docId: string) => {
    if (!donor || !emailDonor) return;
    const nextIds = selectedDocIds.includes(docId)
      ? selectedDocIds.filter((id) => id !== docId)
      : [...selectedDocIds, docId];
    setSelectedDocIds(nextIds);
    rememberDocChoice(docId, nextIds.includes(docId));
    const nextDocs = settings.supportingDocuments.filter(
      (d) => nextIds.includes(d.id) && isAttachable(d)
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
    if (
      docState === "error" &&
      selectedDocs.length > 0 &&
      !window.confirm(
        "증빙 서류를 불러오지 못했습니다.\n서류 없이 영수증만 인쇄할까요?"
      )
    )
      return;
    if (
      (personalSeal.state === "error" || personalSeal.state === "missing") &&
      !window.confirm(
        "대표자 도장을 불러오지 못했습니다.\n도장 없이 인쇄할까요?"
      )
    )
      return;
    document.body.classList.add("printing-receipt");
    const cleanup = () => {
      document.body.classList.remove("printing-receipt");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    // 수기 영수증은 교적·외부 주소록에서 불러온 사람이 있을 때만 기존 이름이 있음
    const originalName = isManual
      ? (members.find((m) => m.id === donor.memberId) ??
          externalDonors.find((d) => d.id === donor.externalDonorId))?.name
      : donor.donorName;
    printWithFileName(receiptFileTitle(effectiveSerial, originalName, content.donorName));
    setTimeout(cleanup, 1500);
  };

  const confirmSerialConflict = (): boolean =>
    !serialDraft.conflict ||
    window.confirm(
      `${effectiveSerial}은 이미 다른 발급 기록에 사용된 번호입니다.\n그래도 이 번호로 저장할까요?`
    );

  /** 수기 영수증(이미 발급대장에 저장됨)의 일련번호만 고쳐 저장 */
  const saveManualSerial = (): boolean => {
    if (!donor.issuance || !serialDraft.changed) return true;
    if (!confirmSerialConflict()) return false;
    const ok = updateReceiptSerialNumber(donor.issuance.id, effectiveSerial);
    if (!ok) window.alert("일련번호를 저장하지 못했습니다. 권한을 확인해 주세요.");
    return ok;
  };

  const executeIssue = async (mode: "mailto-local" | "record-only") => {
    const problem = isManual ? null : validateContent();
    if (problem) {
      window.alert(problem);
      setShowDuplicateWarning(false);
      setPendingAction(null);
      return;
    }
    if (isManual ? !saveManualSerial() : !confirmSerialConflict()) {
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
      serialNumber: effectiveSerial,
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

  const docsLoading =
    docState === "loading" && settings.supportingDocuments.some(hasDocFile);

  const serialEditor = (
    <SerialNumberField
      year={serialDraft.year}
      seqInput={serialDraft.seqInput}
      onSeqInputChange={serialDraft.setSeqInput}
      serialNumber={effectiveSerial}
      onReset={serialDraft.changed ? serialDraft.reset : undefined}
      conflict={serialDraft.conflict}
    />
  );

  const today = getTodayISO();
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
              disabled={docsLoading || personalSeal.state === "loading"}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-500 text-white text-xs font-bold"
            >
              {docsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              {docsLoading
                ? "증빙 서류 불러오는 중"
                : attachedPages.length > 0
                ? `영수증 + 서류 ${attachedPages.length}장 인쇄 / PDF 저장`
                : "영수증 인쇄 / PDF 저장"}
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
          {/* LEFT: 법정 서식 (소득세법 시행규칙 별지 제45호의2서식, A4 세로 1장) */}
          <div className="lg:col-span-7 receipt-print-sheet">
            <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-5 sm:p-8 print:border-0 print:shadow-none print:p-0 print:rounded-none">
              <OfficialReceiptSheet
                serialNumber={effectiveSerial}
                content={content}
                typeCode={typeCode}
                isInKind={isInKind}
                inKindItem={inKindItem}
                printedResidentId={printedResidentId}
                autoFillResidentId={autoFillResidentId}
                settings={settings}
                dateISO={today}
                sealUrl={sealUrl}
                onSealError={() => sealUrl && setBrokenSealUrl(sealUrl)}
                personalSealUrl={personalSeal.url}
              />
            </div>
            {remarkText && (
              <p className="no-print mt-2 px-1 text-[12px] text-slate-500">
                비고(인쇄되지 않음 · 발급대장에 보관): {remarkText}
              </p>
            )}
            {/* 증빙 서류: 영수증 다음 장부터 한 쪽에 한 장씩 인쇄 */}
            {attachedPages.map(({ key, label, page }) => (
              <figure key={key} className="receipt-doc-page mt-4">
                <figcaption className="no-print mb-1 px-1 text-xs font-semibold text-slate-600">
                  {label}
                </figcaption>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={page.dataUrl}
                  width={page.width}
                  height={page.height}
                  alt={label}
                  decoding="sync"
                  className="block w-full h-auto rounded-xl border border-slate-300 bg-white shadow-sm"
                />
              </figure>
            ))}
          </div>

          {/* RIGHT: Email Dispatch Preparation Panel (hidden on print) */}
          <div className="no-print lg:col-span-5 space-y-4">
            {/* 출력 내용 직접 수정 (담임목사·재정 담당자) */}
            {isManual ? (
              <div className="rounded-2xl bg-violet-50/70 border border-violet-200 px-4 py-3 text-xs text-violet-950 space-y-2">
                <p className="font-bold">수기 영수증 (헌금 장부와 분리)</p>
                <p className="text-violet-900/80">
                  발급대장에 저장된 내용 그대로 다시 인쇄·발송합니다. 내용을
                  바꾸려면 목록에서 삭제 후 다시 작성해 주세요.
                </p>
                {canEditContent && (
                  <div className="rounded-xl bg-white border border-violet-200 px-3 py-2.5 space-y-2">
                    {serialEditor}
                    {serialDraft.changed && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (saveManualSerial())
                              onIssued(`[수기] ${content.donorName} 영수증 일련번호를 ${effectiveSerial}(으)로 바꿨습니다.`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold"
                        >
                          번호 저장
                        </button>
                      </div>
                    )}
                  </div>
                )}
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
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          serialDraft.conflict ? "text-amber-700" : "text-slate-500"
                        }`}
                      >
                        No.{effectiveSerial}
                      </span>
                    </span>
                    {editOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                  {editOpen && (
                    <div className="@container px-4 pb-4 space-y-3 border-t border-amber-200/70 pt-3">
                      {serialEditor}
                      <p
                        title="수정은 발급본에만 적용되며, 교회 헌금 장부와 통장 잔액은 바뀌지 않습니다."
                        className="text-[min(12px,3cqw)] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5 whitespace-nowrap truncate"
                      >
                        수정은 발급본에만 적용되며, 교회 헌금 장부와 통장 잔액은 바뀌지 않습니다.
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
                    증빙 서류 &amp; 이메일 발송 준비
                  </h3>
                  <p className="text-[13px] text-slate-500">
                    서류 파일은 교회 설정 &gt; 직인 · 증빙 서류에서 등록합니다
                  </p>
                </div>
              </div>

              {/* Supporting Documents Checkboxes */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                  영수증 뒤에 함께 나올 서류
                </p>
                {docState === "error" && (
                  <p className="text-[13px] text-rose-700">
                    서류를 불러오지 못했습니다.{" "}
                    <button
                      type="button"
                      onClick={() => setDocRetry((n) => n + 1)}
                      className="font-bold underline"
                    >
                      다시 불러오기
                    </button>
                  </p>
                )}
                <div className="space-y-1.5">
                  {settings.supportingDocuments.map((doc) => {
                    const attachable = isAttachable(doc);
                    const checked = attachable && selectedDocIds.includes(doc.id);
                    return (
                      <label
                        key={doc.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
                          attachable ? "cursor-pointer" : "cursor-default"
                        } ${
                          checked
                            ? "bg-teal-50/60 border-teal-200 text-teal-950"
                            : "bg-slate-50 border-slate-300 text-slate-600"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!attachable}
                            onChange={() => toggleDoc(doc.id)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                          />
                          <span className="font-semibold truncate">
                            {doc.label}
                          </span>
                        </span>
                        <span
                          className={`text-[12px] shrink-0 ${
                            attachable ? "text-slate-500" : "text-amber-700"
                          }`}
                        >
                          {attachable
                            ? `${docPageCount(doc)}장`
                            : doc.fileName
                            ? "파일을 다시 등록해 주세요"
                            : "파일 없음"}
                        </span>
                      </label>
                    );
                  })}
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
                <p className="text-[13px] text-slate-600 leading-relaxed">
                  메일에 파일이 저절로 붙지는 않습니다. 위의 인쇄 / PDF 저장으로
                  파일을 먼저 저장한 뒤, 열린 메일에 그 파일을 첨부해 주세요.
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
