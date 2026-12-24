"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Code2, Info, Mail, UserRound, X } from "lucide-react";
import { PROGRAM_NAME, PROGRAM_SUBTITLE } from "@/lib/church-name";
import { APP_VERSION, fetchLatestVersion, isNewerVersion } from "@/lib/latest-version";

const MAKER = "돈암우리교회 남태웅 목사";
const MAKER_EMAIL = "pastor@donamwoori.org";
/** 사용법 안내서를 읽고 답하는 공개 AI 노트북 (링크가 있으면 누구나) */
const AI_HELP_URL =
  "https://notebook.google.com/notebook/bc374636-fe57-48f4-a939-a85e385c93db/preview";
const SOURCE_URL = "https://github.com/pastor-ui/church-admin";
const UPDATE_GUIDE_URL = `${SOURCE_URL}#새-기능-업데이트-받기`;

const PRINCIPLES: { title: string; text: string }[] = [
  {
    title: "무료 사용 · 수정 · 배포 환영",
    text: "모든 교회와 비영리 목회 현장에서 무료로 자유롭게 설치·사용하고, 각 교회 형편에 맞게 수정하거나 다른 교회에 나누어 주셔도 좋습니다.",
  },
  {
    title: "상업적 용도 금지",
    text: "본 프로그램이나 수정본을 유료로 판매하거나 영리 목적의 구독 서비스(SaaS)·대행 사업에 사용하는 것은 금지합니다.",
  },
  {
    title: "출처 유지",
    text: "수정·재배포 시 프로그램 이름과 원 제작 출처를 남겨 주시기 바랍니다. 데이터 백업과 성도 개인정보·세무 관리 책임은 운영하는 각 교회에 있습니다.",
  },
];

/** PC 사이드바 · 모바일 전체 메뉴 맨 아래의 작은 [프로그램·버전 정보] 버튼 */
export function ProgramInfoButton({
  onClick,
  className = "",
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 ${className}`}
    >
      <Info className="w-3.5 h-3.5 shrink-0" />
      프로그램·버전 정보
    </button>
  );
}

/**
 * 프로그램·버전 정보 (프로그램 이름 · 버전 · 제작자 · 소망 문구 · 사용 원칙)
 *  제작자 이름과 메일은 앱 안에서 이 창에만 둠 (홈 · 로그인 · 인쇄물에는 넣지 않음)
 */
export function ProgramInfoModal({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // 배포된 가장 새 버전. 확인하지 못하면 null 로 두고 최신 여부를 표시하지 않음
  const [latest, setLatest] = useState<string | null>(null);
  const hasNewer = latest !== null && isNewerVersion(latest, APP_VERSION);

  useEffect(() => {
    let alive = true;
    void fetchLatestVersion().then((v) => {
      if (alive) setLatest(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rowLabel = "min-w-[5rem] sm:w-24 shrink-0 inline-flex items-center gap-1.5 text-slate-500 whitespace-nowrap";
  const linkClass =
    "break-all font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900";

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="program-info-title"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-300"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0 flex flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">프로그램·버전 정보</p>
              <h2
                id="program-info-title"
                className="text-lg font-extrabold text-slate-900 break-keep leading-snug"
              >
                {PROGRAM_NAME}
              </h2>
              <p className="text-[13px] font-medium text-slate-500 break-keep">
                {PROGRAM_SUBTITLE}
              </p>
            </div>
            <div className="flex items-center gap-1.5 whitespace-nowrap" aria-live="polite">
              <span className="rounded-lg border border-teal-300 bg-teal-50 px-2 py-1 text-sm font-bold text-teal-900 tabular-nums">
                버전 {APP_VERSION}
              </span>
              {latest && !hasNewer && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2 py-1 text-xs font-bold text-white">
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  최신
                </span>
              )}
              {hasNewer && (
                <span className="rounded-lg bg-amber-100 px-1.5 py-1.5 text-[11px] font-bold text-amber-900">
                  새 버전 있음
                </span>
              )}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5 overflow-y-auto">
          {hasNewer && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 break-keep">
              새 버전({latest})이 나왔습니다. 화면을 새로고침해도 그대로이면{" "}
              <a
                href={UPDATE_GUIDE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold underline underline-offset-2"
              >
                새 버전 받는 방법
              </a>
              을 봐 주세요.
            </p>
          )}

          <blockquote className="rounded-xl border border-teal-200 bg-teal-50 px-1 sm:px-4 py-3.5 text-[clamp(11px,3.1vw,13px)] sm:text-[15px] tracking-tight sm:tracking-normal leading-relaxed font-semibold text-teal-950 text-center break-keep">
            &ldquo;모든 주의 몸된 교회들이 행정의 부담을 내려놓고
            <br />
            오직 복음의 일에 정진하길 소망하며 만들었습니다.&rdquo;
          </blockquote>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">제작 및 나눔</h3>
            <dl className="space-y-1.5 text-sm">
              <div className="flex items-baseline gap-2">
                <dt className={rowLabel}>
                  <UserRound className="w-3.5 h-3.5 self-center" />
                  만든 사람
                </dt>
                <dd className="font-semibold text-slate-900">{MAKER}</dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className={rowLabel}>
                  <Mail className="w-3.5 h-3.5 self-center" />
                  문의
                </dt>
                <dd className="min-w-0 space-y-1.5">
                  <div>
                    <a
                      href={AI_HELP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClass}
                    >
                      AI에게 먼저 물어보기
                    </a>
                    <p className="text-xs leading-relaxed text-slate-500 break-keep">
                      사용법을 바로 알려 줍니다.
                      <br />
                      성도 이름, 연락처, 금액, 비밀번호는 적지 마세요.
                    </p>
                  </div>
                  <a href={`mailto:${MAKER_EMAIL}`} className={linkClass}>
                    {MAKER_EMAIL}
                  </a>
                </dd>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-baseline gap-x-2 gap-y-0.5">
                <dt className={rowLabel}>
                  <Code2 className="w-3.5 h-3.5 shrink-0 self-center" />
                  저장소
                </dt>
                <dd className="min-w-0">
                  <a
                    href={SOURCE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} text-[13px] sm:text-sm`}
                  >
                    {SOURCE_URL}
                  </a>
                </dd>
              </div>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">사용 및 배포 원칙</h3>
            <ul className="space-y-2.5">
              {PRINCIPLES.map((p) => (
                <li key={p.title} className="text-[13px] leading-relaxed text-slate-600 break-keep">
                  <strong className="block text-slate-900">{p.title}</strong>
                  {p.text}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="shrink-0 px-5 py-3 border-t border-slate-100 text-[11.5px] leading-relaxed text-slate-400 break-keep">
          사용 중이신 교회의 반가운 인사나 개선 의견은 언제든 메일 또는 GitHub Discussions로
          남겨 주세요.
        </p>
      </div>
    </div>
  );
}
