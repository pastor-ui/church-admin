"use client";

import React, { useRef, useState } from "react";
import {
  ArrowLeftRight,
  Eye,
  EyeOff,
  FileUp,
  Image as ImageIcon,
  Layers,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { renderSampleBulletinPreview } from "../bulletin-upload";
import {
  DEFAULT_TEMPLATE_PAGE_ADJUST,
  type YoramBulletinSplitMode,
  type YoramTemplateOverlay,
  type YoramTemplatePageAdjust,
} from "../types";
import {
  deleteYoramTemplateImage,
  uploadYoramTemplateImage,
} from "../yoram-api";

interface YoramTemplateOverlayPanelProps {
  value: YoramTemplateOverlay;
  splitMode: YoramBulletinSplitMode;
  disabled?: boolean;
  onChange: (next: YoramTemplateOverlay) => void;
}

const SLIDER_SPECS: {
  key: keyof YoramTemplatePageAdjust;
  label: string;
  min: number;
  max: number;
  step: number;
  signed?: boolean;
}[] = [
  { key: "x", label: "가로 이동 (X)", min: -10, max: 10, step: 0.1, signed: true },
  { key: "y", label: "세로 이동 (Y)", min: -10, max: 10, step: 0.1, signed: true },
  { key: "scaleX", label: "가로 크기 (W)", min: 85, max: 115, step: 0.2 },
  { key: "scaleY", label: "세로 크기 (H)", min: 85, max: 115, step: 0.2 },
];

function roundStep(val: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, val)) * 10) / 10;
}

export function YoramTemplateOverlayPanel({
  value,
  splitMode,
  disabled,
  onChange,
}: YoramTemplateOverlayPanelProps) {
  const { dataMode } = useChurchStore();
  const [uploadingSlot, setUploadingSlot] = useState<1 | 2 | null>(null);
  const [deletingSlot, setDeletingSlot] = useState<1 | 2 | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1회 정렬 도구 (브라우저 전용 샘플 PDF 미리보기 — 서버 미저장)
  const [activePage, setActivePage] = useState<1 | 2>(1);
  const [samplePages, setSamplePages] = useState<string[]>([]);
  const [sampleName, setSampleName] = useState<string>("");
  const [sampleLoading, setSampleLoading] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [showFoldGuides, setShowFoldGuides] = useState(true);

  const slot1InputRef = useRef<HTMLInputElement>(null);
  const slot2InputRef = useRef<HTMLInputElement>(null);
  const sampleInputRef = useRef<HTMLInputElement>(null);

  const hasAnyTemplate = Boolean(value.page1ImageUrl || value.page2ImageUrl);
  const activeTemplateUrl =
    activePage === 1 ? value.page1ImageUrl : value.page2ImageUrl;
  const activeSampleUrl = samplePages[activePage - 1] ?? "";
  const activeAdjust =
    activePage === 1 ? value.page1Adjust : value.page2Adjust;

  const updateAdjust = (patch: Partial<YoramTemplatePageAdjust>) => {
    if (activePage === 1) {
      onChange({
        ...value,
        page1Adjust: { ...value.page1Adjust, ...patch },
      });
    } else {
      onChange({
        ...value,
        page2Adjust: { ...value.page2Adjust, ...patch },
      });
    }
  };

  const resetActiveAdjust = () => {
    updateAdjust({ ...DEFAULT_TEMPLATE_PAGE_ADJUST });
  };

  const handleUploadTemplate = async (
    slot: 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSlot(slot);
    setError(null);
    try {
      const prevUrl = slot === 1 ? value.page1ImageUrl : value.page2ImageUrl;
      const publicUrl = await uploadYoramTemplateImage(
        dataMode,
        slot,
        file,
        prevUrl
      );
      if (slot === 1) {
        onChange({ ...value, page1ImageUrl: publicUrl });
        setActivePage(1);
      } else {
        onChange({ ...value, page2ImageUrl: publicUrl });
        setActivePage(2);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "바탕 이미지를 업로드하지 못했습니다."
      );
    } finally {
      setUploadingSlot(null);
      if (slot === 1 && slot1InputRef.current) slot1InputRef.current.value = "";
      if (slot === 2 && slot2InputRef.current) slot2InputRef.current.value = "";
    }
  };

  const handleDeleteTemplate = async (slot: 1 | 2) => {
    if (disabled || deletingSlot) return;
    const url = slot === 1 ? value.page1ImageUrl : value.page2ImageUrl;
    if (!url) return;
    if (!window.confirm(`${slot}쪽 바탕 이미지를 삭제할까요?`)) return;
    setDeletingSlot(slot);
    setError(null);
    try {
      await deleteYoramTemplateImage(dataMode, url);
      if (slot === 1) {
        onChange({ ...value, page1ImageUrl: "" });
      } else {
        onChange({ ...value, page2ImageUrl: "" });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "바탕 이미지를 삭제하지 못했습니다."
      );
    } finally {
      setDeletingSlot(null);
    }
  };

  const handleSwapTemplates = () => {
    if (disabled || (!value.page1ImageUrl && !value.page2ImageUrl)) return;
    onChange({
      ...value,
      page1ImageUrl: value.page2ImageUrl,
      page2ImageUrl: value.page1ImageUrl,
    });
  };

  const handleSelectSample = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setSampleLoading(true);
    setError(null);
    try {
      const rendered = await renderSampleBulletinPreview(files, 2);
      if (rendered.length === 0) {
        throw new Error("샘플 주보에서 미리보기 페이지를 읽지 못했습니다.");
      }
      setSamplePages(rendered);
      setSampleName(
        files.length === 1 ? files[0].name : `${files[0].name} 외 ${files.length - 1}개`
      );
      setShowOverlay(true);
      if (activePage === 1 && !value.page1ImageUrl && value.page2ImageUrl) {
        setActivePage(2);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "샘플 주보를 불러오지 못했습니다."
      );
    } finally {
      setSampleLoading(false);
      if (sampleInputRef.current) sampleInputRef.current.value = "";
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/35 p-3.5 sm:p-4 space-y-4">
      {/* 상단 토글 스위치 */}
      <label className="flex items-start justify-between gap-3 cursor-pointer">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-slate-900">
                주보 기본 바탕 이미지 자동 합성
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                  value.enabled
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {value.enabled ? "사용 중" : "꺼짐"}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed break-keep">
              인쇄용 주보 용지에 글자만 출력하는 교회용 기능입니다. 연초에 바탕
              그림(속지·겉지)을 한 번 등록하고 위치를 맞춰 두면, 매주 글자만 있는
              PDF만 올려도 실제 인쇄된 주보처럼 자동 합성됩니다.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          disabled={disabled}
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
          className="w-4 h-4 mt-1.5 rounded accent-indigo-600 shrink-0"
        />
      </label>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 break-keep">
          {error}
        </p>
      )}

      {/* 스위치가 켜졌거나 기존 바탕 이미지가 등록되어 있을 때 상세 영역 표시 */}
      {(value.enabled || hasAnyTemplate) && (
        <div className="space-y-4 pt-3 border-t border-indigo-200/80">
          {/* 1) 바탕 이미지 2장 등록 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  바탕 이미지 2장 등록 (1쪽 바탕 · 2쪽 바탕)
                </p>
                <p className="text-[11px] text-slate-500 break-keep">
                  JPG·PNG 이미지를 올리면 가로 최대 2200px 고해상도로 압축해 저장합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={disabled || !hasAnyTemplate || uploadingSlot !== null}
                onClick={handleSwapTemplates}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-800 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-40"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                1쪽 ↔ 2쪽 바탕 맞바꾸기
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([1, 2] as const).map((slot) => {
                const url =
                  slot === 1 ? value.page1ImageUrl : value.page2ImageUrl;
                const inputRef = slot === 1 ? slot1InputRef : slot2InputRef;
                const isUploading = uploadingSlot === slot;
                const isDeleting = deletingSlot === slot;

                return (
                  <div
                    key={slot}
                    className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {slot}쪽 바탕 이미지
                      </span>
                      {url && (
                        <button
                          type="button"
                          disabled={disabled || isDeleting || isUploading}
                          onClick={() => void handleDeleteTemplate(slot)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-[11px] font-semibold text-rose-700 disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          삭제
                        </button>
                      )}
                    </div>

                    {url ? (
                      <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-[1.414/1]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`${slot}쪽 바탕 이미지`}
                          className="w-full h-full object-contain bg-white"
                        />
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 aspect-[1.414/1] flex flex-col items-center justify-center gap-1.5 text-slate-400 px-3 text-center">
                        <ImageIcon className="w-6 h-6" />
                        <span className="text-[11px] break-keep">
                          {slot}쪽 인쇄용지 바탕 그림이 아직 없습니다
                        </span>
                      </div>
                    )}

                    <input
                      ref={inputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={disabled || isUploading}
                      onChange={(e) => void handleUploadTemplate(slot, e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={disabled || isUploading}
                      onClick={() => inputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      {isUploading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          고해상도 압축 · 업로드 중…
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          {url ? `${slot}쪽 바탕 교체` : `${slot}쪽 바탕 등록`}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2) 실시간 위치 미세 조정 미리보기 (1회 정렬 도구) */}
          {hasAnyTemplate && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900">
                    실시간 위치 미세 조정 미리보기 (1회 정렬 도구)
                  </p>
                  <p className="text-[11.5px] text-slate-500 mt-0.5 break-keep">
                    PC의 샘플 주보 PDF(예: 1220주보.pdf)를 임시로 불러와 바탕 위에
                    겹쳐 보며 위치를 맞춥니다. (샘플 파일은 서버에 저장되지 않음)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <input
                    ref={sampleInputRef}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    multiple
                    disabled={sampleLoading}
                    onChange={(e) => void handleSelectSample(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={sampleLoading}
                    onClick={() => sampleInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shadow-xs transition-colors disabled:opacity-50"
                  >
                    {sampleLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        샘플 불러오는 중…
                      </>
                    ) : (
                      <>
                        <FileUp className="w-3.5 h-3.5" />
                        {samplePages.length > 0
                          ? "다른 샘플 PDF 불러오기"
                          : "샘플 주보 PDF 불러오기"}
                      </>
                    )}
                  </button>
                  {samplePages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSamplePages([]);
                        setSampleName("");
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-500"
                    >
                      샘플 닫기
                    </button>
                  )}
                </div>
              </div>

              {/* 쪽별 탭 + 보기 보조 버튼 */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {([1, 2] as const).map((p) => {
                    const hasImg =
                      p === 1
                        ? Boolean(value.page1ImageUrl)
                        : Boolean(value.page2ImageUrl);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setActivePage(p)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                          activePage === p
                            ? "bg-white text-indigo-800 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {p}쪽 조정 {!hasImg && "(미등록)"}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {samplePages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOverlay((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                        showOverlay
                          ? "border-indigo-200 bg-indigo-50 text-indigo-800"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      {showOverlay ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      {showOverlay ? "겹침 보기 켜짐" : "바탕만 보기"}
                    </button>
                  )}
                  {splitMode === "fold3_booklet" && (
                    <button
                      type="button"
                      onClick={() => setShowFoldGuides((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                        showFoldGuides
                          ? "border-teal-200 bg-teal-50 text-teal-800"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      3단 접지선 {showFoldGuides ? "ON" : "OFF"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={resetActiveAdjust}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {activePage}쪽 초기화
                  </button>
                </div>
              </div>

              {/* 겹치기 미리보기 캔버스 (multiply 블렌딩) */}
              {activeTemplateUrl ? (
                <div className="space-y-1.5">
                  {sampleName && (
                    <p className="text-[11px] text-indigo-700 font-semibold">
                      불러온 샘플: {sampleName} ({activePage}쪽 겹침 · multiply 합성)
                    </p>
                  )}
                  <div className="relative w-full overflow-hidden rounded-xl border border-slate-300 bg-white shadow-inner">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeTemplateUrl}
                      alt={`${activePage}쪽 바탕`}
                      className="block w-full h-auto select-none pointer-events-none"
                    />

                    {/* 샘플 PDF 글자 레이어 (multiply 곱하기 합성) */}
                    {showOverlay && activeSampleUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeSampleUrl}
                        alt={`샘플 주보 ${activePage}쪽`}
                        className="absolute inset-0 w-full h-full object-fill select-none pointer-events-none"
                        style={{
                          mixBlendMode: "multiply",
                          transformOrigin: "center center",
                          transform: `translate(${activeAdjust.x}%, ${activeAdjust.y}%) scale(${
                            activeAdjust.scaleX / 100
                          }, ${activeAdjust.scaleY / 100})`,
                        }}
                      />
                    )}

                    {/* 3면 접지 보조선 (1/3 · 2/3) */}
                    {splitMode === "fold3_booklet" && showFoldGuides && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute inset-y-0 left-1/3 border-l border-dashed border-teal-600/60" />
                        <div className="absolute inset-y-0 left-2/3 border-l border-dashed border-teal-600/60" />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                  {activePage}쪽 바탕 이미지가 등록되어 있지 않습니다. 위에서{" "}
                  <strong>{activePage}쪽 바탕 등록</strong>을 먼저 진행해 주세요.
                </p>
              )}

              {/* 4개 미세 조정 슬라이더 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {SLIDER_SPECS.map((spec) => {
                  const val = activeAdjust[spec.key];
                  const formatted = `${spec.signed && val > 0 ? "+" : ""}${val.toFixed(
                    1
                  )}%`;
                  return (
                    <div
                      key={spec.key}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700">
                          {spec.label}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums text-indigo-800">
                          {formatted}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={disabled || val <= spec.min}
                          onClick={() =>
                            updateAdjust({
                              [spec.key]: roundStep(
                                val - spec.step,
                                spec.min,
                                spec.max
                              ),
                            })
                          }
                          aria-label={`${spec.label} 줄이기`}
                          className="p-1 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 shrink-0"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="range"
                          disabled={disabled}
                          min={spec.min}
                          max={spec.max}
                          step={spec.step}
                          value={val}
                          onChange={(e) =>
                            updateAdjust({
                              [spec.key]: roundStep(
                                Number(e.target.value),
                                spec.min,
                                spec.max
                              ),
                            })
                          }
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                        <button
                          type="button"
                          disabled={disabled || val >= spec.max}
                          onClick={() =>
                            updateAdjust({
                              [spec.key]: roundStep(
                                val + spec.step,
                                spec.min,
                                spec.max
                              ),
                            })
                          }
                          aria-label={`${spec.label} 늘리기`}
                          className="p-1 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="rounded-xl bg-teal-50/70 border border-teal-200 px-3.5 py-2 text-xs font-medium text-teal-900 break-keep">
                미리보기에서 예배 순서·교회일정·표지 호수 글자가 바탕 칸 안에 딱
                맞도록 조절한 뒤 <strong>[변경 사항 저장]</strong>을 눌러 주세요.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
