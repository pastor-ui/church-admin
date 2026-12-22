"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookOpen,
  Cloud,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { upcomingChurchSunday } from "@/lib/church-week";
import {
  BULLETIN_KEEP_WEEK_OPTIONS,
  extractGoogleDriveFolderId,
  isEmailLikeInput,
  type YoramBulletin,
  type YoramBulletinCoverSheet,
  type YoramBulletinSplitMode,
  type YoramSettings,
} from "../types";
import { YoramTemplateOverlayPanel } from "./YoramTemplateOverlayPanel";

interface StagedFileItem {
  id: string;
  file: File;
  previewUrl: string | null;
  isPdf: boolean;
}

interface YoramBulletinSectionProps {
  settings: YoramSettings;
  bulletins: YoramBulletin[];
  disabled?: boolean;
  onChangeSettings: (patch: Partial<YoramSettings>) => void;
  /** 구글 드라이브 폴더 입력칸에 이메일(`@`) 오입력 여부 알림 (저장 시 방어용) */
  onDriveEmailInvalidChange?: (invalid: boolean) => void;
  onUploadBulletin: (params: {
    bulletinDate: string;
    title: string;
    files: File[];
    splitMode: YoramBulletinSplitMode;
    coverSheet: YoramBulletinCoverSheet;
    keepWeeks: number;
  }) => Promise<{ pageCount: number; prunedCount: number }>;
  onDeleteBulletin: (bulletin: YoramBulletin) => Promise<void>;
  onSwapBulletinPages?: (bulletin: YoramBulletin) => Promise<void>;
}

const SPLIT_MODE_OPTIONS: {
  mode: YoramBulletinSplitMode;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    mode: "single",
    title: "1면 원본 보기",
    desc: "세로 단면 주보 그대로 표시",
    icon: Square,
  },
  {
    mode: "split2",
    title: "2면 좌·우 분할",
    desc: "가로 2면 펼침 주보를 좌/우 2쪽으로 분할",
    icon: Columns2,
  },
  {
    mode: "fold3_booklet",
    title: "3면 접지 분할 (책자순)",
    desc: "3단 접지 주보를 표지 → 속지(좌·중·우) → 겉지(좌·중) 6쪽으로 분할",
    icon: BookOpen,
  },
];

export function YoramBulletinSection({
  settings,
  bulletins,
  disabled,
  onChangeSettings,
  onDriveEmailInvalidChange,
  onUploadBulletin,
  onDeleteBulletin,
  onSwapBulletinPages,
}: YoramBulletinSectionProps) {
  const [driveRawInput, setDriveRawInput] = useState(
    settings.bulletin_drive_folder_id
  );
  useEffect(() => {
    setDriveRawInput((prev) => {
      if (isEmailLikeInput(prev)) return prev;
      return extractGoogleDriveFolderId(prev) === settings.bulletin_drive_folder_id
        ? prev
        : settings.bulletin_drive_folder_id;
    });
  }, [settings.bulletin_drive_folder_id]);
  const driveEmailError = isEmailLikeInput(driveRawInput);
  useEffect(() => {
    onDriveEmailInvalidChange?.(driveEmailError);
  }, [driveEmailError, onDriveEmailInvalidChange]);
  const [showApiKey, setShowApiKey] = useState(false);

  const [bulletinDate, setBulletinDate] = useState(() => upcomingChurchSunday());
  const [bulletinTitle, setBulletinTitle] = useState("");
  const [stagedFiles, setStagedFiles] = useState<StagedFileItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 언마운트 시 ObjectURL 메모리 해제
  const stagedRef = useRef<StagedFileItem[]>([]);
  stagedRef.current = stagedFiles;
  useEffect(() => {
    return () => {
      stagedRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const handleDriveInputChange = (val: string) => {
    setDriveRawInput(val);
    if (isEmailLikeInput(val)) {
      // 이메일 오입력은 폴더 ID로 추출·저장하지 않음
      onChangeSettings({ bulletin_drive_folder_id: "" });
      return;
    }
    const extracted = extractGoogleDriveFolderId(val);
    onChangeSettings({ bulletin_drive_folder_id: extracted });
  };

  const handleSelectSplitMode = (mode: YoramBulletinSplitMode) => {
    onChangeSettings({
      bulletin_split_mode: mode,
      bulletin_split_spread: mode === "split2",
    });
  };

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    if (incoming.length === 0) return;
    setFeedback(null);

    const nextItems: StagedFileItem[] = incoming.map((file, idx) => {
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      return {
        id: `${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: !isPdf && file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : null,
        isPdf,
      };
    });

    setStagedFiles((prev) => [...prev, ...nextItems].slice(0, 8));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeStagedFile = (id: string) => {
    setStagedFiles((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearStagedFiles = () => {
    setStagedFiles((prev) => {
      prev.forEach((i) => {
        if (i.previewUrl) URL.revokeObjectURL(i.previewUrl);
      });
      return [];
    });
  };

  const moveStagedFile = (idx: number, delta: -1 | 1) => {
    setStagedFiles((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  /** 1장째(겉지) ↔ 2장째(속지) 원클릭 순서 교환 */
  const swapFirstTwoStaged = () => {
    setStagedFiles((prev) => {
      if (prev.length < 2) return prev;
      return [prev[1], prev[0], ...prev.slice(2)];
    });
  };

  const handleSubmitUpload = async () => {
    if (stagedFiles.length === 0 || disabled || uploading) return;
    setUploading(true);
    setFeedback(null);
    try {
      const targetDate = bulletinDate || upcomingChurchSunday();
      const { pageCount, prunedCount } = await onUploadBulletin({
        bulletinDate: targetDate,
        title: bulletinTitle.trim() || `${targetDate} 주보`,
        files: stagedFiles.map((s) => s.file),
        splitMode: settings.bulletin_split_mode,
        coverSheet: settings.bulletin_cover_sheet,
        keepWeeks: settings.bulletin_keep_weeks,
      });
      clearStagedFiles();
      setBulletinTitle("");
      setFeedback({
        kind: "ok",
        text: `주보 ${pageCount}쪽을 압축해 등록했습니다.${
          prunedCount > 0
            ? ` (보관 기간 초과 주보 ${prunedCount}건 자동 정리)`
            : ""
        }`,
      });
    } catch (err) {
      setFeedback({
        kind: "err",
        text:
          err instanceof Error
            ? err.message
            : "주보를 업로드하지 못했습니다.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (bulletin: YoramBulletin) => {
    if (disabled || deletingId) return;
    if (!window.confirm(`${bulletin.bulletin_date} 주보를 삭제할까요?`)) return;
    setDeletingId(bulletin.id);
    setFeedback(null);
    try {
      await onDeleteBulletin(bulletin);
    } catch (err) {
      setFeedback({
        kind: "err",
        text:
          err instanceof Error ? err.message : "주보를 삭제하지 못했습니다.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSwapRegistered = async (bulletin: YoramBulletin) => {
    if (!onSwapBulletinPages || disabled || swappingId) return;
    setSwappingId(bulletin.id);
    setFeedback(null);
    try {
      await onSwapBulletinPages(bulletin);
      setFeedback({
        kind: "ok",
        text: `${bulletin.bulletin_date} 주보의 1장째·2장째 순서를 바꿨습니다.`,
      });
    } catch (err) {
      setFeedback({
        kind: "err",
        text:
          err instanceof Error ? err.message : "주보 순서를 바꾸지 못했습니다.",
      });
    } finally {
      setSwappingId(null);
    }
  };

  const getStagedSheetBadge = (index: number): string => {
    if (settings.bulletin_split_mode === "fold3_booklet" && index < 2) {
      const isOuter =
        (settings.bulletin_cover_sheet === 1 && index === 0) ||
        (settings.bulletin_cover_sheet === 2 && index === 1);
      return `${index + 1}장째 · ${isOuter ? "겉지(표지 포함)" : "속지"}`;
    }
    return `${index + 1}장째`;
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900">
            4. 주보 관리 (구글 드라이브 연동 · 직접 업로드)
          </h3>
          <p className="text-xs text-slate-500 break-keep">
            교회 운영 방식에 맞춰 구글 드라이브 폴더 연동 또는 직접 업로드 중 편한 방법을 선택하세요.
          </p>
        </div>
      </div>

      {/* 방식 선택 세그먼트 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChangeSettings({ bulletin_source: "google_drive" })}
          className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all disabled:opacity-50 ${
            settings.bulletin_source === "google_drive"
              ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/30"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <FolderOpen
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              settings.bulletin_source === "google_drive"
                ? "text-teal-700"
                : "text-slate-400"
            }`}
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">
              구글 드라이브 폴더 연동
            </p>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              드라이브 폴더에 매주 주보를 올리면 요람 앱에 자동으로 표시됩니다.
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChangeSettings({ bulletin_source: "direct_upload" })}
          className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all disabled:opacity-50 ${
            settings.bulletin_source === "direct_upload"
              ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/30"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <Cloud
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              settings.bulletin_source === "direct_upload"
                ? "text-teal-700"
                : "text-slate-400"
            }`}
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">직접 업로드</p>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              PDF나 겉지·속지 이미지를 올리면 자동 압축·분할해 저장하고 오래된 주보는 자동 정리합니다.
            </p>
          </div>
        </button>
      </div>

      {/* 주보 분할 방식 3단 선택 + 보관 주 수 */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3.5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              주보 페이지 분할 방식
            </span>
            <span className="text-[11px] text-slate-500">
              구글 드라이브·직접 업로드 모두 동일하게 적용됩니다
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {SPLIT_MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = settings.bulletin_split_mode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectSplitMode(opt.mode)}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all disabled:opacity-50 ${
                    active
                      ? "border-teal-500 bg-white ring-1 ring-teal-500/30 shadow-2xs"
                      : "border-slate-200 bg-white/70 hover:bg-white"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      active ? "text-teal-700" : "text-slate-400"
                    }`}
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-xs sm:text-sm font-bold break-keep ${
                        active ? "text-teal-950" : "text-slate-800"
                      }`}
                    >
                      {opt.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug break-keep">
                      {opt.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3면 접지 분할(책자순) 보조 옵션: 표지(1면)가 있는 겉지 위치 */}
        {settings.bulletin_split_mode === "fold3_booklet" && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-teal-950">
                  표지(1면)가 있는 겉지 위치
                </p>
                <p className="text-[11px] text-teal-800/85 break-keep">
                  겉지와 속지 파일 순서가 반대일 때 클릭 한 번으로 표지가 맨 처음 나오게 맞춥니다.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-white border border-teal-200 shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeSettings({ bulletin_cover_sheet: 1 })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    settings.bulletin_cover_sheet === 1
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  첫째 장 우측 (기본)
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChangeSettings({ bulletin_cover_sheet: 2 })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    settings.bulletin_cover_sheet === 2
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  둘째 장 우측
                </button>
              </div>
            </div>
            <p className="text-[11px] text-teal-900/80 break-keep">
              책자 읽기 순서: <strong>1쪽 표지(겉지 우)</strong> →{" "}
              <strong>2~4쪽 속지(좌·중·우)</strong> →{" "}
              <strong>5~6쪽 겉지(좌·중)</strong>
            </p>
          </div>
        )}

        {/* 보관 주 수 */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <div className="min-w-0">
            <span className="block text-xs font-bold text-slate-800">
              최근 주보 보관 주 수
            </span>
            <span className="block text-[11px] text-slate-500 break-keep">
              설정한 주 수를 넘는 이전 주보와 모든 이미지 파일은 자동 정리됩니다.
            </span>
          </div>
          <select
            disabled={disabled}
            value={settings.bulletin_keep_weeks}
            onChange={(e) =>
              onChangeSettings({ bulletin_keep_weeks: Number(e.target.value) })
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shrink-0"
          >
            {BULLETIN_KEEP_WEEK_OPTIONS.map((w) => (
              <option key={w} value={w}>
                최근 {w}주
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 인쇄용지 주보용 기본 바탕 이미지 자동 합성 + 1회 위치 정렬 도구 */}
      <YoramTemplateOverlayPanel
        value={settings.bulletin_template_overlay}
        splitMode={settings.bulletin_split_mode}
        disabled={disabled}
        onChange={(nextOverlay) =>
          onChangeSettings({ bulletin_template_overlay: nextOverlay })
        }
      />

      {/* 구글 드라이브 모드 (크롬 비밀번호 관리자 자동완성 차단 적용) */}
      {settings.bulletin_source === "google_drive" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="yoram-gdrive-folder-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              구글 드라이브 폴더 ID 또는 공유 링크
            </label>
            <input
              id="yoram-gdrive-folder-input"
              type="text"
              name="yoram_gdrive_folder_nofill"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              disabled={disabled}
              value={driveRawInput}
              onChange={(e) => handleDriveInputChange(e.target.value)}
              placeholder="공유 링크를 그대로 붙여넣으면 폴더 ID가 자동 추출됩니다"
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                driveEmailError
                  ? "border-rose-400 focus:ring-rose-500/20 focus:border-rose-500"
                  : "border-slate-300 focus:ring-teal-500/20 focus:border-teal-500"
              }`}
            />
            {driveEmailError ? (
              <p
                role="alert"
                className="text-xs text-rose-600 font-semibold mt-1.5 break-keep"
              >
                이메일 주소가 입력되었습니다. 구글 드라이브 폴더의 공유 링크나 폴더 ID를 붙여넣어 주세요.
              </p>
            ) : (
              settings.bulletin_drive_folder_id && (
                <p className="text-[11px] text-teal-700 font-medium mt-1 break-all">
                  적용된 폴더 ID:{" "}
                  <code className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200">
                    {settings.bulletin_drive_folder_id}
                  </code>
                </p>
              )
            )}
          </div>

          <div>
            <label
              htmlFor="yoram-gdrive-apikey-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Google Drive API 키 (선택 · 서버 전용)
            </label>
            <div className="relative">
              <input
                id="yoram-gdrive-apikey-input"
                type="text"
                name="yoram_gdrive_apikey_nofill"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                disabled={disabled}
                value={settings.bulletin_drive_api_key}
                onChange={(e) =>
                  onChangeSettings({ bulletin_drive_api_key: e.target.value })
                }
                placeholder="비워 두어도 되며, 필요 시 서버용 API 키 입력"
                style={
                  showApiKey
                    ? undefined
                    : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                }
                className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                aria-label={showApiKey ? "API 키 숨기기" : "API 키 보기"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                {showApiKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 break-keep">
              공개 설정 뷰(`yoram_public_settings`)에서 제외되어 일반 성도 브라우저에 노출되지 않습니다.
            </p>
          </div>
        </div>
      ) : (
        /* 직접 업로드 모드 (PDF 1개 또는 겉지+속지 이미지 2~4장 다중 선택 · 순서 바꾸기 지원) */
        <div className="space-y-3.5">
          <div className="rounded-xl border border-dashed border-teal-300 bg-teal-50/30 p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  주보 날짜 (주일)
                </label>
                <input
                  type="date"
                  disabled={disabled || uploading}
                  value={bulletinDate}
                  onChange={(e) => setBulletinDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  주보 제목 (비워 두면 날짜로 자동 입력)
                </label>
                <input
                  type="text"
                  disabled={disabled || uploading}
                  value={bulletinTitle}
                  onChange={(e) => setBulletinTitle(e.target.value)}
                  placeholder="예: 12월 셋째 주일 주보"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs text-slate-600 break-keep">
                PDF 파일 1개 또는 <strong>겉지·속지 이미지(JPG·PNG·WebP) 2~4장</strong>을 한꺼번에 선택하거나 차례로 추가할 수 있습니다.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                multiple
                disabled={disabled || uploading}
                onChange={handleAddFiles}
                className="hidden"
              />
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-400 bg-white hover:bg-teal-50 text-teal-800 text-xs sm:text-sm font-bold whitespace-nowrap shadow-2xs transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {stagedFiles.length > 0 ? "파일 추가 선택" : "PDF · 이미지 파일 선택"}
              </button>
            </div>

            {/* 업로드 대기열 (겉지 ↔ 속지 순서 바꾸기 + 미리보기 + 최종 등록) */}
            {stagedFiles.length > 0 && (
              <div className="rounded-xl border border-teal-200 bg-white p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    선택된 파일 {stagedFiles.length}개
                    <span className="font-normal text-slate-500 ml-1.5">
                      (
                      {settings.bulletin_split_mode === "fold3_booklet"
                        ? "3면 접지 책자순 6쪽 자동 분할"
                        : settings.bulletin_split_mode === "split2"
                        ? "2면 좌·우 자동 분할"
                        : "1면 원본 압축"}
                      )
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stagedFiles.length >= 2 && (
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={swapFirstTwoStaged}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold whitespace-nowrap transition-colors"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        겉지 ↔ 속지 순서 바꾸기
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={clearStagedFiles}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-500"
                    >
                      전체 비우기
                    </button>
                  </div>
                </div>

                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                  {stagedFiles.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 bg-slate-50/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-12 h-9 object-cover rounded-lg border border-slate-200 shrink-0 bg-white"
                          />
                        ) : (
                          <div className="w-12 h-9 rounded-lg border border-slate-200 bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 text-[10px] font-bold">
                            PDF
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 whitespace-nowrap">
                              {getStagedSheetBadge(idx)}
                            </span>
                            <span className="text-xs font-semibold text-slate-800 truncate max-w-[160px] sm:max-w-[260px]">
                              {item.file.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {(item.file.size / 1024).toFixed(0)} KB
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={uploading || idx === 0}
                          onClick={() => moveStagedFile(idx, -1)}
                          aria-label="앞으로 이동"
                          className="p-1 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={uploading || idx === stagedFiles.length - 1}
                          onClick={() => moveStagedFile(idx, 1)}
                          aria-label="뒤로 이동"
                          className="p-1 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => removeStagedFile(item.id)}
                          aria-label="선택 취소"
                          className="p-1 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={disabled || uploading}
                    onClick={() => void handleSubmitUpload()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-sm transition-colors disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        압축 · 분할 업로드 중…
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        선택한 {stagedFiles.length}개 파일 주보로 등록
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {feedback && (
            <p
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                feedback.kind === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {feedback.text}
            </p>
          )}

          {/* 등록된 주보 목록 */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">
              등록된 주보 ({bulletins.length}건 · 최대 {settings.bulletin_keep_weeks}주 보관)
            </p>
            {bulletins.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-400">
                아직 직접 업로드된 주보가 없습니다.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
                {bulletins.map((b) => (
                  <li
                    key={b.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center gap-1 shrink-0">
                        {b.page_urls.length > 0 ? (
                          b.page_urls.slice(0, 2).map((url, idx) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={`${b.id}-p-${idx}`}
                              src={url}
                              alt={`${b.title} ${idx + 1}쪽`}
                              className="w-9 h-12 object-cover rounded-lg border border-slate-200 bg-slate-100"
                            />
                          ))
                        ) : (
                          <div className="w-9 h-12 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {b.title || `${b.bulletin_date} 주보`}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {b.bulletin_date} · 총 {b.page_urls.length}쪽
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                      {b.page_urls.length === 2 && onSwapBulletinPages && (
                        <button
                          type="button"
                          disabled={disabled || swappingId === b.id}
                          onClick={() => void handleSwapRegistered(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-teal-700" />
                          겉지 ↔ 속지
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={disabled || deletingId === b.id}
                        onClick={() => void handleDelete(b)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 whitespace-nowrap disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        삭제
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
