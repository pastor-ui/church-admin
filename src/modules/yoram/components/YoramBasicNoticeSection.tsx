"use client";

import React from "react";
import { Megaphone } from "lucide-react";
import type { YoramSettings } from "../types";

interface YoramBasicNoticeSectionProps {
  settings: YoramSettings;
  disabled?: boolean;
  onChangeSettings: (patch: Partial<YoramSettings>) => void;
}

/** 1. 기본 설정 · 1줄 주간 공지 띠배너 */
export function YoramBasicNoticeSection({
  settings,
  disabled,
  onChangeSettings,
}: YoramBasicNoticeSectionProps) {
  const noticeLen = settings.notice_banner_text.length;

  return (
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
            onChange={(e) => onChangeSettings({ enabled: e.target.checked })}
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
              onChangeSettings({ notice_banner_enabled: e.target.checked })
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
                noticeLen > 26
                  ? "text-amber-800"
                  : noticeLen > 0
                  ? "text-emerald-700"
                  : "text-slate-500"
              }`}
            >
              현재 {noticeLen}자
            </span>
            {noticeLen >= 27 && (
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
            onChangeSettings({ notice_banner_text: e.target.value })
          }
          placeholder="예: 이번 주일 오후 2시 제직회가 본당에서 있습니다."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
        />
        <p
          className={`text-[11.5px] leading-snug break-keep ${
            noticeLen >= 27
              ? "text-amber-800"
              : noticeLen > 0
              ? "text-emerald-700"
              : "text-slate-500"
          }`}
        >
          현재 {noticeLen}자 · 한눈 고정 권장 22~26자 이내 (길면 요람에서 천천히 흐르며, 터치 시 전체 내용이 펼쳐집니다)
        </p>
        {settings.notice_banner_enabled && settings.notice_banner_text.trim() && (
          <div className="rounded-xl bg-teal-700 text-white px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
            <Megaphone className="w-3.5 h-3.5 shrink-0 text-amber-200" />
            <span className="truncate">{settings.notice_banner_text.trim()}</span>
          </div>
        )}
      </div>
    </section>
  );
}
