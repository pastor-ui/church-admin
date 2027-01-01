"use client";

import React, { useEffect, useState } from "react";
import {
  Stamp,
  Upload,
  Trash2,
  FileText,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import {
  convertFileToPages,
  defaultExcludedPageIds,
  deleteDocPages,
  hasDocFile,
  includedPageIds,
  saveDocPages,
} from "@/modules/receipts/receipt-docs";
import {
  DEFAULT_PERSONAL_SEAL_MM,
  DEFAULT_SEAL_MM,
  MAX_PERSONAL_SEAL_MM,
  MAX_SEAL_MM,
  MIN_SEAL_MM,
  PERSONAL_SEAL_SLOT_ID,
  clampSealMm,
  fileToStamp,
  usePersonalSeal,
} from "@/modules/receipts/seal-image";
import type { SupportingDocumentSlot } from "../types";

function formatBytes(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** 영수증에 찍는 도장 크기(mm). 입력을 마치면(Enter · 다른 곳 누르기) 저장 */
function SealSizeField({
  label,
  value,
  fallback,
  max = MAX_SEAL_MM,
  onSave,
}: {
  label: string;
  value?: number;
  fallback: number;
  max?: number;
  onSave: (mm: number) => void;
}) {
  const shown = clampSealMm(value, fallback, max);
  const [text, setText] = useState(String(shown));
  useEffect(() => setText(String(shown)), [shown]);
  const commit = () => {
    const typed = Number(text);
    if (!text.trim() || !Number.isFinite(typed)) {
      setText(String(shown));
      return;
    }
    const mm = clampSealMm(Math.round(typed * 2) / 2, fallback, max);
    setText(String(mm));
    if (mm !== shown) onSave(mm);
  };
  return (
    <div>
      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
        {label}
        <input
          type="number"
          inputMode="decimal"
          min={MIN_SEAL_MM}
          max={max}
          step={0.5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-right tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
        />
        mm
      </label>
      <p className="mt-1 text-xs text-slate-500">
        종이에 찍은 도장의 가로를 자로 재어 적으면 같은 크기로 인쇄됩니다 (
        {MIN_SEAL_MM}~{max}mm)
      </p>
    </div>
  );
}

export function SealAndDocsTab() {
  const {
    settings,
    updateSettings,
    updateSupportingDocument,
    addSupportingDocumentSlot,
    deleteSupportingDocumentSlot,
  } = useChurchStore();

  const [newSlotLabel, setNewSlotLabel] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [docError, setDocError] = useState<{ slotId: string; message: string } | null>(null);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleSealUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      showTempNotice("직인 이미지는 1MB 이하의 PNG/JPG 파일을 사용해 주세요.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSettings({
        sealImageDataUrl: String(reader.result),
        sealFileName: file.name,
      });
      showTempNotice("교회 직인 이미지가 저장되었습니다.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // 대표자 도장: 그림은 설정이 아니라 증빙 서류처럼 따로 저장
  const personalSeal = usePersonalSeal(settings);
  const [personalBusy, setPersonalBusy] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);

  const handlePersonalSealUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || personalBusy) return;
    setPersonalBusy(true);
    setPersonalError(null);
    try {
      const previousId = settings.personalSealPageId;
      const [pageId] = await saveDocPages(PERSONAL_SEAL_SLOT_ID, [
        await fileToStamp(file),
      ]);
      updateSettings({ personalSealPageId: pageId });
      if (previousId) void deleteDocPages([previousId]);
      showTempNotice("대표자 도장을 등록했습니다. 이제 영수증에 함께 찍힙니다.");
    } catch (err) {
      setPersonalError(
        err instanceof Error ? err.message : "도장을 등록하지 못했습니다."
      );
    } finally {
      setPersonalBusy(false);
    }
  };

  const removePersonalSeal = () => {
    const previousId = settings.personalSealPageId;
    if (!previousId || !window.confirm("대표자 도장을 지울까요?")) return;
    updateSettings({ personalSealPageId: undefined });
    void deleteDocPages([previousId]);
  };

  const handleDocUpload = async (
    slot: SupportingDocumentSlot,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busySlotId) return;
    setBusySlotId(slot.id);
    setDocError(null);
    try {
      const pages = await convertFileToPages(file);
      const pageIds = await saveDocPages(slot.id, pages);
      const excludedPageIds = defaultExcludedPageIds(slot.label, pageIds);
      updateSupportingDocument(slot.id, {
        fileName: file.name,
        fileSize: file.size,
        uploadedAt: getTodayISO(),
        pageIds,
        excludedPageIds,
        previewDataUrl: undefined,
      });
      void deleteDocPages(slot.pageIds);
      showTempNotice(
        excludedPageIds
          ? `${slot.label}을(를) 등록했습니다. ${pages.length}쪽 중 1쪽만 영수증 뒤에 함께 나옵니다.`
          : `${slot.label} ${pages.length}장을 등록했습니다. 이제 영수증 뒤에 함께 나옵니다.`
      );
    } catch (err) {
      setDocError({
        slotId: slot.id,
        message:
          err instanceof Error ? err.message : "파일을 등록하지 못했습니다.",
      });
    } finally {
      setBusySlotId(null);
    }
  };

  /** 영수증 뒤에 넣을 쪽 고르기 (마지막 한 쪽은 뺄 수 없음) */
  const togglePage = (slot: SupportingDocumentSlot, pageId: string) => {
    const excluded = slot.excludedPageIds ?? [];
    updateSupportingDocument(slot.id, {
      excludedPageIds: excluded.includes(pageId)
        ? excluded.filter((id) => id !== pageId)
        : [...excluded, pageId],
    });
  };

  const clearDoc = (slot: SupportingDocumentSlot) => {
    if (!window.confirm(`${slot.label} 파일을 지울까요?`)) return;
    updateSupportingDocument(slot.id, {
      fileName: undefined,
      fileSize: undefined,
      uploadedAt: undefined,
      pageIds: undefined,
      excludedPageIds: undefined,
      previewDataUrl: undefined,
    });
    void deleteDocPages(slot.pageIds);
  };

  const removeSlot = (slot: SupportingDocumentSlot) => {
    if (
      slot.fileName &&
      !window.confirm(`${slot.label} 항목과 등록한 파일을 지울까요?`)
    )
      return;
    deleteSupportingDocumentSlot(slot.id);
    void deleteDocPages(slot.pageIds);
  };

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlotLabel.trim()) return;
    addSupportingDocumentSlot(newSlotLabel.trim());
    setNewSlotLabel("");
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {notice}
        </div>
      )}

      {/* 1. 교회 직인 이미지 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Stamp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              교회 직인 · 대표자 도장
            </h2>
            <p className="text-xs text-slate-500">
              기부금 영수증 PDF 발급 시 대표자 성명 옆에 자동으로 날인됩니다
              (배경 투명 PNG 권장)
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-300">
          {/* 직인 미리보기 박스 */}
          <div className="w-28 h-28 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
            {settings.sealImageDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.sealImageDataUrl}
                alt="교회 직인 미리보기"
                className="w-24 h-24 object-contain"
              />
            ) : (
              <div className="text-center px-2">
                <Stamp className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                <span className="text-[13px] text-slate-400">미등록</span>
              </div>
            )}
          </div>

          <div className="space-y-3 flex-1">
            <div>
              <p className="text-sm font-bold text-slate-800">
                {settings.sealFileName ?? "등록된 직인 이미지가 없습니다"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                PNG 또는 JPG 파일 (로컬 단계에서는 브라우저 저장소에 안전하게
                미리보기 보관됩니다)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                직인 이미지 업로드
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleSealUpload}
                  className="hidden"
                />
              </label>
              {settings.sealImageDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      sealImageDataUrl: undefined,
                      sealFileName: undefined,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-200 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  직인 삭제
                </button>
              )}
            </div>
            {settings.sealImageDataUrl && (
              <SealSizeField
                label="영수증에 찍히는 크기"
                value={settings.sealSizeMm}
                fallback={DEFAULT_SEAL_MM}
                onSave={(mm) => {
                  updateSettings({ sealSizeMm: mm });
                  showTempNotice(`직인 크기를 ${mm}mm로 저장했습니다.`);
                }}
              />
            )}
          </div>
        </div>

        {/* 대표자 개인 도장 (선택) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-300">
          <div className="w-28 h-28 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
            {personalSeal.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={personalSeal.url}
                alt="대표자 도장 미리보기"
                className="w-20 h-20 object-contain"
              />
            ) : personalBusy || personalSeal.state === "loading" ? (
              <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
            ) : (
              <div className="text-center px-2">
                <Stamp className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                <span className="text-[13px] text-slate-400">미등록</span>
              </div>
            )}
          </div>

          <div className="space-y-3 flex-1">
            <div>
              <p className="text-sm font-bold text-slate-800">
                대표자 도장 (선택)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                등록하면 기부금 영수증의 대표자 이름 끝에 함께 찍힙니다. 흰 종이에
                찍어 스캔하거나 밝은 곳에서 찍은 사진(PNG, JPG)이면 됩니다.
              </p>
              {(personalError ||
                personalSeal.state === "missing" ||
                personalSeal.state === "error") && (
                <p className="mt-1 text-xs font-medium text-rose-700">
                  {personalError ??
                    (personalSeal.state === "missing"
                      ? "저장된 도장 그림을 찾을 수 없습니다. 다시 등록해 주세요."
                      : "도장 그림을 불러오지 못했습니다. 화면을 새로 열어 주세요.")}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold transition-colors ${
                  personalBusy
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:bg-teal-800 cursor-pointer"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {settings.personalSealPageId ? "도장 교체" : "도장 그림 등록"}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={personalBusy}
                  onChange={(e) => void handlePersonalSealUpload(e)}
                  className="hidden"
                />
              </label>
              {settings.personalSealPageId && (
                <button
                  type="button"
                  disabled={personalBusy}
                  onClick={removePersonalSeal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-200 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  도장 삭제
                </button>
              )}
            </div>
            {settings.personalSealPageId && (
              <SealSizeField
                label="영수증에 찍히는 크기"
                value={settings.personalSealSizeMm}
                fallback={DEFAULT_PERSONAL_SEAL_MM}
                max={MAX_PERSONAL_SEAL_MM}
                onSave={(mm) => {
                  updateSettings({ personalSealSizeMm: mm });
                  showTempNotice(`대표자 도장 크기를 ${mm}mm로 저장했습니다.`);
                }}
              />
            )}
          </div>
        </div>
      </section>

      {/* 2. 연말정산 자동 첨부 증빙 서류 슬롯 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              연말정산 첨부 증빙 서류
            </h2>
            <p className="text-xs text-slate-500">
              고유번호증, 소속증명서, 법인설립허가증을 등록해 두면 기부금 영수증을
              인쇄하거나 PDF로 저장할 때 영수증 뒤에 이 순서대로 함께 나옵니다
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {settings.supportingDocuments.map((slot) => (
            <div
              key={slot.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-300 bg-slate-50/60"
            >
              <div className="flex items-center gap-3 min-w-0">
                {slot.previewDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={slot.previewDataUrl}
                    alt={slot.label}
                    className="w-11 h-11 rounded-lg object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-white border border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {slot.label}
                  </p>
                  {busySlotId === slot.id ? (
                    <p className="text-xs text-slate-600 font-medium">
                      인쇄용으로 바꾸어 저장하는 중입니다…
                    </p>
                  ) : docError?.slotId === slot.id ? (
                    <p className="text-xs text-rose-700 font-medium">
                      {docError.message}
                      {hasDocFile(slot) &&
                        ` 전에 등록한 ${slot.fileName} 파일은 그대로 있습니다.`}
                    </p>
                  ) : slot.fileName && !hasDocFile(slot) ? (
                    <p className="text-xs text-amber-800 font-medium flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                      <span className="break-all">
                        {slot.fileName} · 이름만 저장되어 있습니다. 파일을 다시
                        등록해 주세요.
                      </span>
                    </p>
                  ) : slot.fileName ? (
                    <p className="text-xs text-emerald-700 font-medium truncate">
                      {slot.fileName}{" "}
                      {slot.fileSize ? `(${formatBytes(slot.fileSize)})` : ""}{" "}
                      · {slot.pageIds?.length ?? 1}장 · 등록 {slot.uploadedAt}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400">
                      아직 파일이 등록되지 않았습니다 (PDF / JPG / PNG)
                    </p>
                  )}
                  {(slot.pageIds?.length ?? 0) > 1 && busySlotId !== slot.id && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                      <span className="font-semibold">영수증에 넣을 쪽</span>
                      {slot.pageIds?.map((id, i) => {
                        const included = includedPageIds(slot);
                        const checked = included.includes(id);
                        return (
                          <label
                            key={id}
                            className="inline-flex items-center gap-1 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={checked && included.length === 1}
                              onChange={() => togglePage(slot, id)}
                              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                            />
                            {i + 1}쪽
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 ${
                    busySlotId
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:bg-slate-100 cursor-pointer"
                  }`}
                >
                  {busySlotId === slot.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {slot.fileName ? "파일 교체" : "파일 등록"}
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg"
                    disabled={Boolean(busySlotId)}
                    onChange={(e) => void handleDocUpload(slot, e)}
                    className="hidden"
                  />
                </label>
                {slot.fileName && (
                  <button
                    type="button"
                    disabled={Boolean(busySlotId)}
                    onClick={() => clearDoc(slot)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  >
                    파일 비우기
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(busySlotId)}
                  onClick={() => removeSlot(slot)}
                  title="슬롯 삭제"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          PDF, JPG, PNG 파일을 20MB, 10쪽까지 등록할 수 있습니다. 서류 파일과 대표자 도장은
          백업 파일에 들어가지 않으니 원본은 따로 보관해 주세요.
        </p>

        {/* Add New Supporting Document Slot */}
        <form onSubmit={handleAddSlot} className="flex gap-2 pt-2">
          <input
            type="text"
            value={newSlotLabel}
            onChange={(e) => setNewSlotLabel(e.target.value)}
            placeholder="새 증빙 서류 슬롯 이름 (예: 정관 사본)"
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            type="submit"
            disabled={!newSlotLabel.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Plus className="w-4 h-4" />
            슬롯 추가
          </button>
        </form>
      </section>
    </div>
  );
}
