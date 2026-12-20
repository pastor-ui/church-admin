"use client";

import React, { useState } from "react";
import {
  Stamp,
  Upload,
  Trash2,
  FileText,
  Plus,
  CheckCircle2,
} from "lucide-react";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";

function formatBytes(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

  const handleDocUpload = (
    slotId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    if (isImage && file.size <= 800 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        updateSupportingDocument(slotId, {
          fileName: file.name,
          fileSize: file.size,
          uploadedAt: getTodayISO(),
          previewDataUrl: String(reader.result),
        });
        showTempNotice(`${file.name} 파일이 등록되었습니다.`);
      };
      reader.readAsDataURL(file);
    } else {
      updateSupportingDocument(slotId, {
        fileName: file.name,
        fileSize: file.size,
        uploadedAt: getTodayISO(),
        previewDataUrl: undefined,
      });
      showTempNotice(`${file.name} 메타데이터가 등록되었습니다.`);
    }
    e.target.value = "";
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
              교회 직인 이미지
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
              기부금 영수증 이메일 발송 시 함께 첨부할 교회 법정 서류(고유번호증
              사본, 교단 소속증명서 등)를 관리합니다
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
                  {slot.fileName ? (
                    <p className="text-xs text-emerald-700 font-medium truncate">
                      {slot.fileName}{" "}
                      {slot.fileSize ? `(${formatBytes(slot.fileSize)})` : ""}{" "}
                      · 등록 {slot.uploadedAt}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400">
                      아직 파일이 등록되지 않았습니다 (PDF / JPG / PNG)
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {slot.fileName ? "파일 교체" : "파일 등록"}
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg"
                    onChange={(e) => handleDocUpload(slot.id, e)}
                    className="hidden"
                  />
                </label>
                {slot.fileName && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSupportingDocument(slot.id, {
                        fileName: undefined,
                        fileSize: undefined,
                        uploadedAt: undefined,
                        previewDataUrl: undefined,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  >
                    파일 비우기
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteSupportingDocumentSlot(slot.id)}
                  title="슬롯 삭제"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add New Supporting Document Slot */}
        <form onSubmit={handleAddSlot} className="flex gap-2 pt-2">
          <input
            type="text"
            value={newSlotLabel}
            onChange={(e) => setNewSlotLabel(e.target.value)}
            placeholder="새 증빙 서류 슬롯 이름 (예: 법인설립허가증 사본)"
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
