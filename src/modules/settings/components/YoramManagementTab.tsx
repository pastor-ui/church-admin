"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Database,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Smartphone,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { MANAGED_INSTALL } from "@/lib/managed-install";
import {
  DEFAULT_YORAM_CARDS,
  DEFAULT_YORAM_SETTINGS,
  isEmailLikeInput,
  type YoramBulletin,
  type YoramCard,
  type YoramSettings,
} from "@/modules/yoram/types";
import {
  createYoramCard,
  deleteYoramBulletin,
  deleteYoramCard,
  loadYoramAdminBundle,
  reorderYoramCards,
  saveYoramSettings,
  swapYoramBulletinPages,
  updateYoramCard,
  uploadYoramBulletin,
} from "@/modules/yoram/yoram-api";
import { YoramBasicNoticeSection } from "@/modules/yoram/components/YoramBasicNoticeSection";
import { YoramCardsSection } from "@/modules/yoram/components/YoramCardsSection";
import { YoramBulletinSection } from "@/modules/yoram/components/YoramBulletinSection";
import { YoramMediaLinksSection } from "@/modules/yoram/components/YoramMediaLinksSection";
import {
  YoramAuthCheckCard,
  countIncompleteYoramAuthMembers,
} from "@/modules/yoram/components/YoramAuthCheckCard";
import { YoramPasswordCard } from "@/modules/yoram/components/YoramPasswordCard";
import { YoramSessionsCard } from "@/modules/yoram/components/YoramSessionsCard";
import { YoramCertificateSection } from "@/modules/yoram/components/YoramCertificateSection";
import { YoramInstallCard } from "@/modules/setup/YoramInstallCard";
import {
  YoramPrayerModal,
  YoramProfileRequestModal,
  useYoramNotifications,
} from "@/modules/yoram";

type YoramSubTabKey =
  | "basic"
  | "bulletin"
  | "media"
  | "authCheck"
  | "certificate";

const YORAM_SUB_TABS: { key: YoramSubTabKey; label: string }[] = [
  { key: "basic", label: "기본 · 공지 · 메뉴" },
  { key: "bulletin", label: "주보 · 바탕 합성" },
  { key: "media", label: "유튜브 · 링크 · 계좌" },
  { key: "authCheck", label: "교인 인증 점검" },
  { key: "certificate", label: "완독 인증서" },
];

/** 변경사항 비교용 정규화 직렬화 (updated_at 제외) */
function serializeSettingsForDirtyCheck(s: YoramSettings): string {
  const { updated_at: _omit, ...rest } = s;
  void _omit;
  return JSON.stringify(rest);
}

export function YoramManagementTab() {
  const { dataMode, access, members } = useChurchStore();
  const isPastor = access.isAdmin;

  const [activeSubTab, setActiveSubTab] = useState<YoramSubTabKey>("basic");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [driveEmailInvalid, setDriveEmailInvalid] = useState(false);

  const [settings, setSettings] = useState<YoramSettings>(DEFAULT_YORAM_SETTINGS);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    serializeSettingsForDirtyCheck(DEFAULT_YORAM_SETTINGS)
  );
  const [cards, setCards] = useState<YoramCard[]>(DEFAULT_YORAM_CARDS);
  const [bulletins, setBulletins] = useState<YoramBulletin[]>([]);

  // 보완 필요 성도 수 (교인 인증 점검 탭 배지)
  const incompleteAuthCount = useMemo(
    () => countIncompleteYoramAuthMembers(members),
    [members]
  );

  // 저장하지 않은 변경사항 여부 (서브 탭을 옮겨 다녀도 계속 추적)
  const hasUnsavedChanges = useMemo(
    () =>
      !loading &&
      ready &&
      serializeSettingsForDirtyCheck(settings) !== savedSnapshot,
    [loading, ready, settings, savedSnapshot]
  );

  // 미확인 기도요청 · 정보 수정요청 원클릭 처리 모달
  const {
    prayers,
    unreadPastorPrayers,
    profileRequests,
    pendingProfileRequests,
    markPrayerRead,
    reviewProfileRequest,
  } = useYoramNotifications();
  const [prayerModalOpen, setPrayerModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inlineToast, setInlineToast] = useState<string | null>(null);
  const showInlineToast = (msg: string) => {
    setInlineToast(msg);
    window.setTimeout(() => setInlineToast(null), 2600);
  };

  const load = useCallback(async () => {
    if (!isPastor) return;
    setLoading(true);
    setError(null);
    try {
      const bundle = await loadYoramAdminBundle(dataMode);
      setReady(bundle.ready);
      setSettings(bundle.settings);
      setSavedSnapshot(serializeSettingsForDirtyCheck(bundle.settings));
      setDriveEmailInvalid(
        isEmailLikeInput(bundle.settings.bulletin_drive_folder_id)
      );
      setCards(bundle.cards);
      setBulletins(bundle.bulletins);
      if (bundle.error) setError(bundle.error);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "요람 설정을 불러오지 못했습니다."
      );
    } finally {
      setLoading(false);
    }
  }, [dataMode, isPastor]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isPastor) {
    return (
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-8 text-center space-y-2">
        <Lock className="w-8 h-8 mx-auto text-slate-400" />
        <p className="text-base font-bold text-slate-900">
          요람 앱 관리는 담임목사 전용 메뉴입니다
        </p>
        <p className="text-xs text-slate-500">
          담임목사 계정으로 로그인하면 모바일 요람 연동 설정을 변경할 수 있습니다.
        </p>
      </div>
    );
  }

  const patchSettings = (patch: Partial<YoramSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ready || saving) return;

    // 구글 드라이브 폴더 ID 칸 이메일 오입력 차단
    if (
      settings.bulletin_source === "google_drive" &&
      (driveEmailInvalid || isEmailLikeInput(settings.bulletin_drive_folder_id))
    ) {
      setActiveSubTab("bulletin");
      setError(
        "이메일 주소가 입력되었습니다. 구글 드라이브 폴더의 공유 링크나 폴더 ID를 붙여넣어 주세요."
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const { settings: saved, bulletinMetaLinkUrl } = await saveYoramSettings(
        dataMode,
        settings
      );
      setSettings(saved);
      setSavedSnapshot(serializeSettingsForDirtyCheck(saved));
      setCards((prev) =>
        prev.map((c) =>
          c.card_key === "bulletin"
            ? { ...c, link_url: bulletinMetaLinkUrl }
            : c
        )
      );
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2400);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "설정을 저장하지 못했습니다."
      );
    } finally {
      setSaving(false);
    }
  };

  const disabled = !ready || loading || access.isPreviewing;

  const renderBottomSaveBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
      <p className="text-xs text-slate-500 break-keep">
        {hasUnsavedChanges ? (
          <span className="font-semibold text-amber-800">
            저장하지 않은 변경사항이 있습니다. 다른 탭의 수정 내용도 함께 저장됩니다.
          </span>
        ) : (
          "모든 설정이 저장된 상태입니다."
        )}
      </p>
      <button
        type="button"
        disabled={disabled || saving}
        onClick={() => void handleSaveAll()}
        className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap shadow-sm transition-colors disabled:opacity-50 ${
          savedToast
            ? "bg-emerald-600 text-white"
            : "bg-teal-700 hover:bg-teal-800 text-white"
        }`}
      >
        {saving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            저장 중…
          </>
        ) : savedToast ? (
          <>
            <Check className="w-4 h-4" />
            저장 완료
          </>
        ) : (
          <>
            <Save className="w-4 h-4" />
            변경 사항 저장
          </>
        )}
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* 상단 헤더 + 저장 버튼 */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                모바일 요람 앱 관리
              </h2>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                  dataMode === "cloud"
                    ? ready
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                    : "bg-sky-50 text-sky-700 border border-sky-200"
                }`}
              >
                {dataMode === "cloud"
                  ? ready
                    ? "클라우드 연동됨"
                    : "SQL 적용 대기"
                  : "로컬 체험 미리보기"}
              </span>
              {hasUnsavedChanges && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  저장 전 변경사항 있음
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              성도용 모바일 요람 앱에 노출될 공지·카드·주보·유튜브·성경읽기·헌금계좌를 설정합니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            새로고침
          </button>
          <button
            type="button"
            disabled={disabled || saving}
            onClick={() => void handleSaveAll()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shadow-sm transition-colors disabled:opacity-50 ${
              savedToast
                ? "bg-emerald-600 text-white"
                : hasUnsavedChanges
                ? "bg-teal-700 hover:bg-teal-800 text-white ring-2 ring-amber-300/80"
                : "bg-teal-700 hover:bg-teal-800 text-white"
            }`}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                저장 중…
              </>
            ) : savedToast ? (
              <>
                <Check className="w-4 h-4" />
                저장 완료
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                설정 저장
              </>
            )}
          </button>
        </div>
      </div>

      {/* 5개 서브 탭 (기존 교회 설정 목장·재정 서브 탭과 동일한 디자인) */}
      <div
        role="tablist"
        aria-label="요람 앱 관리 세부 메뉴"
        className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-300"
      >
        {YORAM_SUB_TABS.map((t) => {
          const active = t.key === activeSubTab;
          const badge = t.key === "authCheck" ? incompleteAuthCount : 0;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSubTab(t.key)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-bold transition-colors inline-flex items-center gap-1.5 ${
                active
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {t.label}
              {badge > 0 && (
                <span
                  aria-label={`보완 필요 ${badge}명`}
                  className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-amber-100 border border-amber-300 px-1.5 text-[11px] font-extrabold leading-none text-amber-900 tabular-nums"
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {MANAGED_INSTALL && <YoramInstallCard />}

      {/* yoram_addon.sql 미적용 안내 배너 (화면 깨짐 없이 부드럽게 방어) */}
      {!loading && !ready && dataMode === "cloud" && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <Database className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1.5 min-w-0">
              <p className="text-sm font-bold text-amber-950 break-keep">
                요람 연동 SQL 적용 후 사용할 수 있습니다
              </p>
              <p className="text-xs text-amber-900/90 leading-relaxed break-keep">
                아직 Supabase에 요람 확장 테이블이 설치되지 않았습니다. 아래 순서대로 한 번만 실행해 주세요 (기존 교적·재정 자료는 전혀 건드리지 않습니다).
              </p>
              <ol className="list-decimal list-inside text-xs text-amber-950/90 space-y-1 pt-0.5 break-keep">
                <li>
                  Supabase 대시보드 왼쪽 메뉴에서 <strong>SQL Editor</strong>를 엽니다.
                </li>
                <li>
                  프로젝트의{" "}
                  <code className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-semibold">
                    supabase/yoram_addon.sql
                  </code>{" "}
                  파일 전체를 복사해 붙여 넣고 <strong>Run</strong>을 누릅니다.
                </li>
                <li>
                  <strong>&quot;요람 확장팩 설치 완료&quot;</strong> 메시지가 보이면 위{" "}
                  <strong>새로고침</strong> 버튼을 눌러 주세요.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {inlineToast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{inlineToast}</span>
        </div>
      )}

      {/* 미처리 요람 요청 바로가기 (기도요청 · 정보 수정요청) */}
      {ready &&
        (unreadPastorPrayers.length > 0 || pendingProfileRequests.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
            <span className="text-xs sm:text-sm font-bold text-indigo-950 mr-auto break-keep">
              확인 대기 중인 요람 요청이 있습니다
            </span>
            {unreadPastorPrayers.length > 0 && (
              <button
                type="button"
                onClick={() => setPrayerModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shadow-xs"
              >
                🙏 새 기도요청 {unreadPastorPrayers.length}건 확인
              </button>
            )}
            {pendingProfileRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold whitespace-nowrap shadow-xs"
              >
                ✏️ 정보 수정요청 {pendingProfileRequests.length}건 승인
              </button>
            )}
          </div>
        )}

      {/* 서브 탭 1: 기본 · 공지 · 메뉴 */}
      {activeSubTab === "basic" && (
        <div className="space-y-5">
          <YoramBasicNoticeSection
            settings={settings}
            disabled={disabled}
            onChangeSettings={patchSettings}
          />
          <YoramCardsSection
            cards={cards}
            disabled={disabled}
            onUpdateCard={async (card) => {
              const updated = await updateYoramCard(dataMode, card);
              setCards((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
              );
            }}
            onCreateCard={async (input) => {
              const created = await createYoramCard(dataMode, input);
              setCards((prev) => [...prev, created]);
            }}
            onDeleteCard={async (id) => {
              await deleteYoramCard(dataMode, id);
              setCards((prev) => prev.filter((c) => c.id !== id));
            }}
            onReorderCards={async (ordered) => {
              const savedOrder = await reorderYoramCards(dataMode, ordered);
              setCards(savedOrder);
            }}
          />
          {renderBottomSaveBar()}
        </div>
      )}

      {/* 서브 탭 2: 주보 · 바탕 합성 */}
      {activeSubTab === "bulletin" && (
        <div className="space-y-5">
          <YoramBulletinSection
            settings={settings}
            bulletins={bulletins}
            disabled={disabled}
            onChangeSettings={patchSettings}
            onDriveEmailInvalidChange={setDriveEmailInvalid}
            onUploadBulletin={async (params) => {
              const res = await uploadYoramBulletin(dataMode, params);
              setBulletins(res.all);
              return {
                pageCount: res.created.page_urls.length,
                prunedCount: res.prunedCount,
              };
            }}
            onDeleteBulletin={async (bulletin) => {
              await deleteYoramBulletin(dataMode, bulletin);
              setBulletins((prev) => prev.filter((b) => b.id !== bulletin.id));
            }}
            onSwapBulletinPages={async (bulletin) => {
              const updated = await swapYoramBulletinPages(dataMode, bulletin);
              setBulletins((prev) =>
                prev.map((b) => (b.id === updated.id ? updated : b))
              );
            }}
          />
          {renderBottomSaveBar()}
        </div>
      )}

      {/* 서브 탭 3: 유튜브 · 링크 · 계좌 */}
      {activeSubTab === "media" && (
        <div className="space-y-5">
          <YoramMediaLinksSection
            settings={settings}
            disabled={disabled}
            onChangeSettings={patchSettings}
          />
          {renderBottomSaveBar()}
        </div>
      )}

      {/* 서브 탭 4: 교인 인증 점검 */}
      {activeSubTab === "authCheck" && (
        <div className="space-y-5">
          <YoramPasswordCard />
          <YoramAuthCheckCard />
          <YoramSessionsCard />
        </div>
      )}

      {/* 서브 탭 5: 완독 인증서 */}
      {activeSubTab === "certificate" && (
        <YoramCertificateSection startYear={settings.bible_plan_year} />
      )}

      <YoramPrayerModal
        open={prayerModalOpen}
        onClose={() => setPrayerModalOpen(false)}
        prayers={prayers}
        onMarkRead={(id) => markPrayerRead(id, "pastor")}
      />

      <YoramProfileRequestModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        requests={profileRequests}
        onReview={reviewProfileRequest}
        onApprovedToast={showInlineToast}
      />
    </div>
  );
}
