"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Globe,
  Landmark,
  Plus,
  RotateCcw,
  Trash2,
  Youtube,
} from "lucide-react";
import {
  DEFAULT_BIBLE_AUDIO_URL,
  DEFAULT_BIBLE_READING_URL_TEMPLATE,
  type YoramSettings,
  type YoramYoutubeChannel,
  type YoramYoutubeLayout,
} from "../types";

const YOUTUBE_LAYOUT_OPTIONS: {
  value: YoramYoutubeLayout;
  label: string;
  desc: string;
}[] = [
  { value: "auto", label: "자동 배치", desc: "채널 수에 맞춰 1줄/2열 자동 전환" },
  { value: "row", label: "1줄 가로 배치", desc: "항상 한 줄에 나란히 표시" },
  { value: "grid2", label: "2열 격자 배치", desc: "모바일에서 2열 카드 형태로 표시" },
];

interface YoramMediaLinksSectionProps {
  settings: YoramSettings;
  disabled?: boolean;
  onChangeSettings: (patch: Partial<YoramSettings>) => void;
}

/** 3. 유튜브 채널 관리 + 5. 성경읽기·성경듣기 · 홈페이지 · 헌금계좌 */
export function YoramMediaLinksSection({
  settings,
  disabled,
  onChangeSettings,
}: YoramMediaLinksSectionProps) {
  const [newYtTitle, setNewYtTitle] = useState("");
  const [newYtSubtitle, setNewYtSubtitle] = useState("");
  const [newYtUrl, setNewYtUrl] = useState("");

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
    onChangeSettings({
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
    onChangeSettings({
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
    onChangeSettings({
      youtube_channels: next.map((c, i) => ({ ...c, sort_order: (i + 1) * 10 })),
    });
  };

  const removeYoutubeChannel = (id: string) => {
    onChangeSettings({
      youtube_channels: settings.youtube_channels.filter((c) => c.id !== id),
    });
  };

  return (
    <div className="space-y-5">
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
                onClick={() => onChangeSettings({ youtube_layout: opt.value })}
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
              채널 주소(<code>@핸들</code>) 또는 재생목록 주소(
              <code>playlist?list=...</code>)를 등록하면 요람 앱에 최신 영상과
              썸네일이 자동 업데이트됩니다. 한 채널 안의 오전설교·특강을 나누려면
              각각의 재생목록 주소를 넣어 주세요.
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
                    onChangeSettings({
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
                  onChangeSettings({ bible_reading_url_template: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                기본: 공동체성경읽기 개역개정 (<code>{"{book}"}</code>·
                <code>{"{chap}"}</code> 자동 치환)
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
                    onChangeSettings({ bible_audio_url: DEFAULT_BIBLE_AUDIO_URL })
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
                  onChangeSettings({ bible_audio_url: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                기본: 공동체성경읽기 드라마바이블 (<code>{"{book}"}</code>·
                <code>{"{chap}"}</code> 자동 치환)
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
                  onChangeSettings({ bible_plan_enabled: e.target.checked })
                }
                className="w-4 h-4 rounded accent-teal-700"
              />
              연간 성경 1독 읽기표 사용
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">
                시작 연도
              </label>
              <input
                type="number"
                min={2025}
                max={2035}
                disabled={disabled || !settings.bible_plan_enabled}
                value={settings.bible_plan_year}
                onChange={(e) =>
                  onChangeSettings({
                    bible_plan_year: Number(e.target.value) || 2027,
                  })
                }
                className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 disabled:bg-slate-100"
              />
            </div>
            <p className="w-full text-[11px] text-slate-500">
              새해가 되면 그해 읽기표로 저절로 바뀌고 체크도 새로 시작하므로, 해마다 고치지 않아도 됩니다. 지난해 기록은 지우지 않고 남겨 둡니다.
            </p>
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
            onChange={(e) => onChangeSettings({ homepage_url: e.target.value })}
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
                  onChangeSettings({ offering_bank_name: e.target.value })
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
                  onChangeSettings({ offering_account_number: e.target.value })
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
                  onChangeSettings({ offering_account_holder: e.target.value })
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
              onChange={(e) => onChangeSettings({ offering_note: e.target.value })}
              placeholder="예: 입금자명에 성함과 헌금 종류를 함께 적어 주세요 (예: 홍길동십일조)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
