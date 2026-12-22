"use client";

import React, { useRef, useState } from "react";
import {
  Cloud,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";
import { upcomingChurchSunday } from "@/lib/church-week";
import {
  BULLETIN_KEEP_WEEK_OPTIONS,
  extractGoogleDriveFolderId,
  type YoramBulletin,
  type YoramSettings,
} from "../types";

interface YoramBulletinSectionProps {
  settings: YoramSettings;
  bulletins: YoramBulletin[];
  disabled?: boolean;
  onChangeSettings: (patch: Partial<YoramSettings>) => void;
  onUploadBulletin: (params: {
    bulletinDate: string;
    title: string;
    files: File[];
    splitSpread: boolean;
    keepWeeks: number;
  }) => Promise<{ pageCount: number; prunedCount: number }>;
  onDeleteBulletin: (bulletin: YoramBulletin) => Promise<void>;
}

export function YoramBulletinSection({
  settings,
  bulletins,
  disabled,
  onChangeSettings,
  onUploadBulletin,
  onDeleteBulletin,
}: YoramBulletinSectionProps) {
  const [driveRawInput, setDriveRawInput] = useState(
    settings.bulletin_drive_folder_id
  );
  React.useEffect(() => {
    setDriveRawInput((prev) =>
      extractGoogleDriveFolderId(prev) === settings.bulletin_drive_folder_id
        ? prev
        : settings.bulletin_drive_folder_id
    );
  }, [settings.bulletin_drive_folder_id]);
  const [showApiKey, setShowApiKey] = useState(false);

  const [bulletinDate, setBulletinDate] = useState(() => upcomingChurchSunday());
  const [bulletinTitle, setBulletinTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDriveInputChange = (val: string) => {
    setDriveRawInput(val);
    const extracted = extractGoogleDriveFolderId(val);
    onChangeSettings({ bulletin_drive_folder_id: extracted });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setFeedback(null);
    try {
      const targetDate = bulletinDate || upcomingChurchSunday();
      const { pageCount, prunedCount } = await onUploadBulletin({
        bulletinDate: targetDate,
        title: bulletinTitle.trim() || `${targetDate} 주보`,
        files,
        splitSpread: settings.bulletin_split_spread,
        keepWeeks: settings.bulletin_keep_weeks,
      });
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
      if (fileInputRef.current) fileInputRef.current.value = "";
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
              PDF나 이미지를 올리면 자동 압축·분할해 저장하고 오래된 주보는 자동 정리합니다.
            </p>
          </div>
        </button>
      </div>

      {/* 공통 옵션: 2면 펼침 분할 + 보관 주 수 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div className="min-w-0">
            <span className="block text-xs font-bold text-slate-800">
              2면 펼침 주보 좌/우 반쪽 분할
            </span>
            <span className="block text-[11px] text-slate-500 break-keep">
              가로로 넓은 2면 주보를 모바일에서 보기 쉽게 좌·우 2쪽으로 나눕니다.
            </span>
          </div>
          <input
            type="checkbox"
            disabled={disabled}
            checked={settings.bulletin_split_spread}
            onChange={(e) =>
              onChangeSettings({ bulletin_split_spread: e.target.checked })
            }
            className="w-4 h-4 rounded accent-teal-700 shrink-0"
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-xs font-bold text-slate-800">
              최근 주보 보관 주 수
            </span>
            <span className="block text-[11px] text-slate-500 break-keep">
              설정한 주 수를 넘는 이전 주보는 자동 정리됩니다.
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

      {/* 구글 드라이브 모드 */}
      {settings.bulletin_source === "google_drive" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              구글 드라이브 폴더 ID 또는 공유 링크
            </label>
            <input
              type="text"
              disabled={disabled}
              value={driveRawInput}
              onChange={(e) => handleDriveInputChange(e.target.value)}
              placeholder="공유 링크를 그대로 붙여넣으면 폴더 ID가 자동 추출됩니다"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
            {settings.bulletin_drive_folder_id && (
              <p className="text-[11px] text-teal-700 font-medium mt-1 break-all">
                적용된 폴더 ID:{" "}
                <code className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200">
                  {settings.bulletin_drive_folder_id}
                </code>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Google Drive API 키 (선택 · 서버 전용)
            </label>
            <div className="relative">
              <input
                type={showApiKey ? "text" : "password"}
                disabled={disabled}
                value={settings.bulletin_drive_api_key}
                onChange={(e) =>
                  onChangeSettings({ bulletin_drive_api_key: e.target.value })
                }
                placeholder="비워 두어도 되며, 필요 시 서버용 API 키 입력"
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
        /* 직접 업로드 모드 */
        <div className="space-y-3.5">
          <div className="rounded-xl border border-dashed border-teal-300 bg-teal-50/30 p-4 space-y-3">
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
                PDF 파일 1개 또는 주보 이미지(JPG·PNG·WebP) 여러 장을 한 번에 선택할 수 있습니다.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                multiple
                disabled={disabled || uploading}
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-sm transition-colors disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    압축 · 업로드 중…
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    PDF · 이미지 선택 후 등록
                  </>
                )}
              </button>
            </div>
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
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {b.page_urls[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={b.page_urls[0]}
                          alt={`${b.title} 첫 페이지`}
                          className="w-10 h-13 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-100"
                        />
                      ) : (
                        <div className="w-10 h-12 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0 text-slate-400">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {b.title || `${b.bulletin_date} 주보`}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {b.bulletin_date} · 총 {b.page_urls.length}쪽
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={disabled || deletingId === b.id}
                      onClick={() => void handleDelete(b)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 whitespace-nowrap disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      삭제
                    </button>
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
