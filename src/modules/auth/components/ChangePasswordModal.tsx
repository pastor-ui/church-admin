"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, KeyRound, Loader2, X } from "lucide-react";
import { useAuth } from "../AuthProvider";
import { PASSWORD_MIN_LENGTH } from "../types";

/** 완료 토스트 (모달이 닫힌 뒤에도 잠시 표시) */
function SuccessToast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 3600);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[90] w-[min(92vw,460px)] rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg flex items-start gap-2"
    >
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
      <span className="leading-relaxed">{text}</span>
    </div>
  );
}

/**
 * 로그인한 본인 계정 비밀번호 변경 모달 (교회 설정 · 설정 화면이 없는 계정의 계정 칸 · 승인 대기 화면 공통)
 *  - supabase.auth.updateUser({ password }) — 관리자 도움 없이 즉시 변경
 *  - body 로 포털 렌더링 → 사이드바·하단 시트의 쌓임 맥락과 무관하게 화면 중앙에 표시
 */
export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { changePassword, profile, session } = useAuth();
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  const clearToast = useCallback(() => setToast(null), []);

  // ESC 닫기 (변경 요청 중에는 무시) — 최신 값은 ref 로 읽어 열릴 때 1회만 등록
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    setNext("");
    setConfirm("");
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tooShort = next.length > 0 && next.length < PASSWORD_MIN_LENGTH;
  const mismatch = confirm.length > 0 && next !== confirm;
  const canSubmit = next.length >= PASSWORD_MIN_LENGTH && next === confirm && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const res = await changePassword(next);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setNext("");
    setConfirm("");
    onClose();
    setToast(res.message);
  };

  if (!mounted) return null;

  const inputCls =
    "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600";

  return createPortal(
    <>
      {open && (
        <div
          className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
        >
          <form
            onSubmit={submit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-password-title"
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-300 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 id="change-password-title" className="text-base font-bold text-slate-900">
                    비밀번호 변경
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {profile?.email ?? session?.user.email ?? "로그인 계정"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="닫기"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 브라우저 비밀번호 관리자가 계정을 구분할 수 있도록 숨은 사용자명 */}
            <input
              type="email"
              autoComplete="username"
              value={profile?.email ?? session?.user.email ?? ""}
              readOnly
              hidden
            />
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                새 비밀번호 ({PASSWORD_MIN_LENGTH}자 이상)
              </label>
              <input
                type="password"
                autoComplete="new-password"
                autoFocus
                value={next}
                onChange={(e) => setNext(e.target.value)}
                className={inputCls}
              />
              {tooShort && (
                <p className="mt-1 text-[11.5px] font-semibold text-amber-700">
                  {PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                새 비밀번호 확인
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputCls}
              />
              {mismatch && (
                <p className="mt-1 text-[11.5px] font-semibold text-rose-600">
                  두 비밀번호가 서로 다릅니다.
                </p>
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 leading-relaxed">
                {error}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-sm font-bold text-white"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                변경하기
              </button>
            </div>
          </form>
        </div>
      )}
      {toast && <SuccessToast text={toast} onDone={clearToast} />}
    </>,
    document.body
  );
}
