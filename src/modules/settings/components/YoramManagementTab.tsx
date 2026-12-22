"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Database,
  Globe,
  Landmark,
  Loader2,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Youtube,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import {
  DEFAULT_BIBLE_AUDIO_URL,
  DEFAULT_BIBLE_READING_URL_TEMPLATE,
  DEFAULT_YORAM_CARDS,
  DEFAULT_YORAM_SETTINGS,
  type YoramBulletin,
  type YoramCard,
  type YoramSettings,
  type YoramYoutubeChannel,
  type YoramYoutubeLayout,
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
import { YoramCardsSection } from "@/modules/yoram/components/YoramCardsSection";
import { YoramBulletinSection } from "@/modules/yoram/components/YoramBulletinSection";
import { YoramAuthCheckCard } from "@/modules/yoram/components/YoramAuthCheckCard";
import {
  YoramPrayerModal,
  YoramProfileRequestModal,
  useYoramNotifications,
} from "@/modules/yoram";

const YOUTUBE_LAYOUT_OPTIONS: { value: YoramYoutubeLayout; label: string; desc: string }[] = [
  { value: "auto", label: "자동 배치", desc: "채널 수에 맞춰 1줄/2열 자동 전환" },
  { value: "row", label: "1줄 가로 배치", desc: "항상 한 줄에 나란히 표시" },
  { value: "grid2", label: "2열 격자 배치", desc: "모바일에서 2열 카드 형태로 표시" },
];

export function YoramManagementTab() {
  const { dataMode, access } = useChurchStore();
  const isPastor = access.isAdmin;

  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [settings, setSettings] = useState<YoramSettings>(DEFAULT_YORAM_SETTINGS);
  const [cards, setCards] = useState<YoramCard[]>(DEFAULT_YORAM_CARDS);
  const [bulletins, setBulletins] = useState<YoramBulletin[]>([]);

  // 새 유튜브 채널 입력
  const [newYtTitle, setNewYtTitle] = useState("");
  const [newYtSubtitle, setNewYtSubtitle] = useState("");
  const [newYtUrl, setNewYtUrl] = useState("");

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
    setSaving(true);
    setError(null);
    try {
      const { settings: saved, bulletinMetaLinkUrl } = await saveYoramSettings(
        dataMode,
        settings
      );
      setSettings(saved);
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

  // 유튜브 채널 조작
  const handleAddYoutubeChannel = () => {
    if (!newYtTitle.trim() || !newYtUrl.trim()) return;
    const nextChannel: YoramYoutubeChannel = {
      id: `yt-${Date.now().toString(36)}`,
      title: newYtTitle.trim(),
      subtitle: newYtSubtitle.trim(),
      url: newYtUrl.trim(),
      icon: "youtube",
      enabled: true,
      sort_order: (settings.youtube_channels.length + 1) * 10,
    };
    patchSettings({
      youtube_channels: [...settings.youtube_channels, nextChannel],
    });
    setNewYtTitle("");
    setNewYtSubtitle("");
    setNewYtUrl("");
  };

  const updateYoutubeChannel = (
    id: string,
    patch: Partial<YoramYoutubeChannel>
  ) => {
    patchSettings({
      youtube_channels: settings.youtube_channels.map((ch) =>
        ch.id === id ? { ...ch, ...patch } : ch
      ),
    });
  };

  const moveYoutubeChannel = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= settings.youtube_channels.length) return;
    const next = [...settings.youtube_channels];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    patchSettings({
      youtube_channels: next.map((c, i) => ({ ...c, sort_order: (i + 1) * 10 })),
    });
  };

  const removeYoutubeChannel = (id: string) => {
    patchSettings({
      youtube_channels: settings.youtube_channels.filter((c) => c.id !== id),
    });
  };

  const disabled = !ready || loading || access.isPreviewing;

  return (
    <div className="space-y-5">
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
            </div>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              성도용 모바일 요람 앱에 노출될 공지·카드·유튜브·주보·성경읽기·헌금계좌를 설정합니다.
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
                  프로젝트의 <code className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-semibold">supabase/yoram_addon.sql</code> 파일 전체를 복사해 붙여 넣고 <strong>Run</strong>을 누릅니다.
                </li>
                <li>
                  <strong>&quot;요람 확장팩 설치 완료&quot;</strong> 메시지가 보이면 위 <strong>새로고침</strong> 버튼을 눌러 주세요.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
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

      {/* 1. 기본 설정 & 1줄 주간 공지 띠배너 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              1. 기본 설정 · 1줄 주간 공지 띠배너
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              요람 앱 전체 사용 여부와 상단에 표시되는 1줄 주간 공지 띠배너를 설정합니다.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 cursor-pointer">
            <div className="min-w-0">
              <span className="block text-sm font-bold text-slate-900">
                모바일 요람 앱 활성화
              </span>
              <span className="block text-xs text-slate-500 break-keep">
                끄면 성도 본인 인증과 요람 조회가 일시 중지됩니다.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={disabled}
              checked={settings.enabled}
              onChange={(e) => patchSettings({ enabled: e.target.checked })}
              className="w-4 h-4 rounded accent-teal-700 shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 cursor-pointer">
            <div className="min-w-0">
              <span className="block text-sm font-bold text-slate-900">
                1줄 주간 공지 띠배너 표시
              </span>
              <span className="block text-xs text-slate-500 break-keep">
                요람 홈 상단에 이번 주 중요한 알림 한 줄을 띄웁니다.
              </span>
            </div>
            <input
              type="checkbox"
              disabled={disabled}
              checked={settings.notice_banner_enabled}
              onChange={(e) =>
                patchSettings({ notice_banner_enabled: e.target.checked })
              }
              className="w-4 h-4 rounded accent-teal-700 shrink-0"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              주간 공지 띠배너 문구 (1줄 권장)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-xs font-bold tabular-nums ${
                  settings.notice_banner_text.length > 26
                    ? "text-amber-800"
                    : settings.notice_banner_text.length > 0
                    ? "text-emerald-700"
                    : "text-slate-500"
                }`}
              >
                현재 {settings.notice_banner_text.length}자
              </span>
              {settings.notice_banner_text.length >= 27 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 whitespace-nowrap">
                  자동 흐름 적용
                </span>
              )}
            </div>
          </div>
          <input
            type="text"
            disabled={disabled}
            maxLength={140}
            value={settings.notice_banner_text}
            onChange={(e) =>
              patchSettings({ notice_banner_text: e.target.value })
            }
            placeholder="예: 이번 주일 오후 2시 제직회가 본당에서 있습니다."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
          <p
            className={`text-[11.5px] leading-snug break-keep ${
              settings.notice_banner_text.length >= 27
                ? "text-amber-800"
                : settings.notice_banner_text.length > 0
                ? "text-emerald-700"
                : "text-slate-500"
            }`}
          >
            현재 {settings.notice_banner_text.length}자 · 한눈 고정 권장 22~26자 이내 (길면 요람에서 천천히 흐르며, 터치 시 전체 내용이 펼쳐집니다)
          </p>
          {settings.notice_banner_enabled && settings.notice_banner_text.trim() && (
            <div className="rounded-xl bg-teal-700 text-white px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
              <Megaphone className="w-3.5 h-3.5 shrink-0 text-amber-200" />
              <span className="truncate">{settings.notice_banner_text.trim()}</span>
            </div>
          )}
        </div>
      </section>

      {/* 2. 메인 카드박스 관리 (yoram_cards) */}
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

      {/* 3. 유튜브 채널 관리 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Youtube className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              3. 유튜브 채널 관리
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              교회 유튜브 채널이나 예배·찬양 재생목록을 원하는 개수만큼 등록하고 배치 방식을 정합니다.
            </p>
          </div>
        </div>

        {/* 배치 방식 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {YOUTUBE_LAYOUT_OPTIONS.map((opt) => {
            const active = settings.youtube_layout === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => patchSettings({ youtube_layout: opt.value })}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  active
                    ? "border-teal-500 bg-teal-50/70 text-teal-950"
                    : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                }`}
              >
                <p className="text-xs sm:text-sm font-bold">{opt.label}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 break-keep">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* 기존 채널 목록 */}
        {settings.youtube_channels.length > 0 ? (
          <ul className="space-y-2.5">
            {settings.youtube_channels.map((ch, idx) => (
              <li
                key={ch.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    disabled={disabled}
                    value={ch.title}
                    onChange={(e) =>
                      updateYoutubeChannel(ch.id, { title: e.target.value })
                    }
                    placeholder="채널 제목 (예: 주일예배 실황)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                  <input
                    type="text"
                    disabled={disabled}
                    value={ch.subtitle}
                    onChange={(e) =>
                      updateYoutubeChannel(ch.id, { subtitle: e.target.value })
                    }
                    placeholder="짧은 설명 (예: 매주 주일 오전 11시)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                  <input
                    type="url"
                    disabled={disabled}
                    value={ch.url}
                    onChange={(e) =>
                      updateYoutubeChannel(ch.id, { url: e.target.value })
                    }
                    placeholder="https://www.youtube.com/..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={ch.enabled}
                      onChange={(e) =>
                        updateYoutubeChannel(ch.id, { enabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-teal-700"
                    />
                    요람에 표시
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => moveYoutubeChannel(idx, -1)}
                      aria-label="위로 이동"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        disabled || idx === settings.youtube_channels.length - 1
                      }
                      onClick={() => moveYoutubeChannel(idx, 1)}
                      aria-label="아래로 이동"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-800 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeYoutubeChannel(ch.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      삭제
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
            등록된 유튜브 채널이 없습니다. 아래에서 교회 채널 또는 재생목록 주소를 추가해 주세요.
          </p>
        )}

        {/* 채널 추가 줄 */}
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3 space-y-2.5">
          <p className="text-xs font-bold text-slate-700">새 유튜브 채널 추가</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              disabled={disabled}
              value={newYtTitle}
              onChange={(e) => setNewYtTitle(e.target.value)}
              placeholder="채널 제목 (예: 주일 설교)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="text"
              disabled={disabled}
              value={newYtSubtitle}
              onChange={(e) => setNewYtSubtitle(e.target.value)}
              placeholder="짧은 설명 (선택)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="url"
              disabled={disabled}
              value={newYtUrl}
              onChange={(e) => setNewYtUrl(e.target.value)}
              placeholder="https://www.youtube.com/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-[11.5px] leading-relaxed text-slate-600 break-keep">
              채널 주소(<code>@핸들</code>) 또는 재생목록 주소(<code>playlist?list=...</code>)를 등록하면 요람 앱에 최신 영상과 썸네일이 자동 업데이트됩니다. 한 채널 안의 오전설교·특강을 나누려면 각각의 재생목록 주소를 넣어 주세요.
              <span className="block text-[11px] text-slate-400 mt-0.5">
                추가·수정 후 상단 또는 하단의 [설정 저장]을 눌러 반영하세요.
              </span>
            </p>
            <button
              type="button"
              disabled={disabled || !newYtTitle.trim() || !newYtUrl.trim()}
              onClick={handleAddYoutubeChannel}
              className="inline-flex items-center justify-center gap-1 self-end sm:self-center px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              목록에 추가
            </button>
          </div>
        </div>
      </section>

      {/* 4. 주보 관리 (구글 드라이브 / 직접 업로드) */}
      <YoramBulletinSection
        settings={settings}
        bulletins={bulletins}
        disabled={disabled}
        onChangeSettings={patchSettings}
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

      {/* 5. 성경읽기·성경듣기 · 홈페이지 · 헌금계좌 설정 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              5. 성경읽기·성경듣기 · 홈페이지 · 헌금계좌
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              성경 본문 연결 링크, 연간 1독표, 교회 홈페이지와 온라인 헌금 계좌 안내를 입력합니다.
            </p>
          </div>
        </div>

        {/* 성경읽기 · 성경듣기 */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  성경읽기 공식 URL 템플릿
                </label>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    patchSettings({
                      bible_reading_url_template:
                        DEFAULT_BIBLE_READING_URL_TEMPLATE,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  기본값 복원
                </button>
              </div>
              <input
                type="text"
                disabled={disabled}
                value={settings.bible_reading_url_template}
                onChange={(e) =>
                  patchSettings({ bible_reading_url_template: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                기본: 대한성서공회 개역개정 (<code>{"{book}"}</code>·<code>{"{chap}"}</code> 자동 치환)
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  성경듣기 공식 URL
                </label>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    patchSettings({ bible_audio_url: DEFAULT_BIBLE_AUDIO_URL })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  기본값 복원
                </button>
              </div>
              <input
                type="url"
                disabled={disabled}
                value={settings.bible_audio_url}
                onChange={(e) =>
                  patchSettings({ bible_audio_url: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                기본: 드라마바이블 공식 유튜브 채널
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                disabled={disabled}
                checked={settings.bible_plan_enabled}
                onChange={(e) =>
                  patchSettings({ bible_plan_enabled: e.target.checked })
                }
                className="w-4 h-4 rounded accent-teal-700"
              />
              연간 성경 1독 읽기표 사용
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">
                적용 연도
              </label>
              <input
                type="number"
                min={2025}
                max={2035}
                disabled={disabled || !settings.bible_plan_enabled}
                value={settings.bible_plan_year}
                onChange={(e) =>
                  patchSettings({
                    bible_plan_year: Number(e.target.value) || 2027,
                  })
                }
                className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        {/* 교회 홈페이지 */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            교회 홈페이지 주소
          </label>
          <input
            type="url"
            disabled={disabled}
            value={settings.homepage_url}
            onChange={(e) => patchSettings({ homepage_url: e.target.value })}
            placeholder="https://church.example.org"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        {/* 헌금 계좌 안내 */}
        <div className="space-y-3 pt-2 border-t border-slate-200">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Landmark className="w-3.5 h-3.5 text-teal-700" />
            온라인 헌금 계좌 안내 (요람 앱 헌금 계좌 카드에 표시)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                은행명
              </label>
              <input
                type="text"
                disabled={disabled}
                value={settings.offering_bank_name}
                onChange={(e) =>
                  patchSettings({ offering_bank_name: e.target.value })
                }
                placeholder="예: 국민은행"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                계좌번호
              </label>
              <input
                type="text"
                disabled={disabled}
                value={settings.offering_account_number}
                onChange={(e) =>
                  patchSettings({ offering_account_number: e.target.value })
                }
                placeholder="000-00-0000-000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                예금주
              </label>
              <input
                type="text"
                disabled={disabled}
                value={settings.offering_account_holder}
                onChange={(e) =>
                  patchSettings({ offering_account_holder: e.target.value })
                }
                placeholder="예: 대한예수교장로회 우리교회"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              헌금 안내 문구 (선택)
            </label>
            <input
              type="text"
              disabled={disabled}
              value={settings.offering_note}
              onChange={(e) => patchSettings({ offering_note: e.target.value })}
              placeholder="예: 입금자명에 성함과 헌금 종류를 함께 적어 주세요 (예: 홍길동십일조)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        {/* 하단 저장 버튼 */}
        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={disabled || saving}
            onClick={() => void handleSaveAll()}
            className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-colors disabled:opacity-50 ${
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
      </section>

      {/* 6. 교인 요람 인증 사전 점검 카드 */}
      <YoramAuthCheckCard />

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
