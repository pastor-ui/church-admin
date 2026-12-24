"use client";

import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { ConfirmDialog } from "@/modules/settings/components/ConfirmDialog";
import { useYoramPassword } from "../use-yoram-password";

const MIN_LENGTH = 4;
const MAX_LENGTH = 20;

const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 모르는 사람도 금방 떠올릴 만한 암호인지: 교회 이름 · 같은 글자 반복 · 이어지는 숫자 · 연도 */
function isEasyToGuess(password: string, churchNames: string[]): boolean {
  const word = squash(password);
  if (word.length < MIN_LENGTH) return false;
  return (
    churchNames.some((name) => {
      const church = squash(name);
      return church !== "" && (word.includes(church) || church.includes(word));
    }) ||
    /^(.)\1+$/.test(word) ||
    "01234567890".includes(word) ||
    "9876543210".includes(word) ||
    /^(19|20)\d\d$/.test(word)
  );
}

/** 교회 암호: 요람에 처음 인증할 때 이름 · 휴대폰 번호 · 생년월일과 함께 묻는 말 */
export function YoramPasswordCard() {
  const { settings } = useChurchStore();
  const { password, loadError, save } = useYoramPassword();
  /** 고쳐 적는 중인 글. 손대지 않았으면 null이고 저장된 암호를 보여 줌 */
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const value = draft ?? password ?? "";
  const next = value.trim();

  const submit = async (text: string) => {
    const length = squash(text).length;
    if (text && (length < MIN_LENGTH || length > MAX_LENGTH)) {
      setResult({
        ok: false,
        text: `띄어쓰기를 빼고 ${MIN_LENGTH}자에서 ${MAX_LENGTH}자 사이로 정해 주세요.`,
      });
      return;
    }
    setBusy(true);
    setResult(null);
    const res = await save(text);
    if (res.ok) setDraft(null);
    setResult(res);
    setBusy(false);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-teal-50 text-teal-700">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">6. 교회 암호</h3>
            <p className="text-xs text-slate-500 break-keep">
              요람에 처음 인증할 때 한 번 묻습니다. 성도의 이름 · 휴대폰 번호 ·
              생년월일을 알아낸 다른 사람이 들어오지 못하게 막아 줍니다.
            </p>
          </div>
        </div>
        {password !== null && (
          <span
            className={`self-start sm:self-auto shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
              password
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-slate-100 border-slate-200 text-slate-600"
            }`}
          >
            {password ? "암호를 묻는 중" : "묻지 않음"}
          </span>
        )}
      </div>

      {loadError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 break-keep">
          {loadError}
        </p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (next && next !== password && !busy) void submit(next);
          }}
        >
          <label
            htmlFor="yoram-church-password"
            className="block text-xs font-bold text-slate-700"
          >
            암호 (한글 · 영문 · 숫자, {MIN_LENGTH}자에서 {MAX_LENGTH}자)
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="yoram-church-password"
              type="text"
              value={value}
              maxLength={30}
              disabled={password === null || busy}
              onChange={(e) => {
                setDraft(e.target.value);
                setResult(null);
              }}
              placeholder={
                password === null ? "확인하는 중…" : "비어 있으면 묻지 않습니다"
              }
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="flex-1 min-w-[12rem] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base font-semibold text-slate-900 placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={busy || !next || next === password}
              className="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 whitespace-nowrap"
            >
              {busy ? "저장하는 중…" : password ? "바꾸기" : "암호 정하기"}
            </button>
            {password && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmingClear(true)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                암호 없애기
              </button>
            )}
          </div>
          {isEasyToGuess(next, [settings.shortName, settings.officialName]) && (
            <p className="text-xs font-semibold text-amber-800 break-keep">
              모르는 사람도 쉽게 떠올릴 수 있는 암호입니다. 다른 말로 정하시는 편이
              안전합니다.
            </p>
          )}
        </form>
      )}

      {result && (
        <p
          role="status"
          className={`text-sm font-semibold break-keep ${
            result.ok ? "text-teal-800" : "text-rose-700"
          }`}
        >
          {result.text}
        </p>
      )}

      <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed break-keep">
        <li>
          이미 인증한 성도에게는 다시 묻지 않습니다. 새 휴대폰을 쓰거나 다시 인증할
          때만 묻습니다.
        </li>
        <li>
          띄어쓰기, 대문자와 소문자, 마침표는 다르게 적어도 됩니다.
        </li>
        <li>
          예배나 단체 대화방에서 알려 주시고, 밖으로 알려졌으면 여기서 바꾸시면
          됩니다. 목사님이 다른 곳에서 쓰는 비밀번호는 넣지 마세요.
        </li>
        <li>
          요람 인증 화면에 암호 칸이 보이지 않으면 요람 앱을 새 버전으로 바꿔
          주세요.
        </li>
      </ul>

      {confirmingClear && (
        <ConfirmDialog
          title="교회 암호를 없앨까요?"
          confirmLabel="암호 없애기"
          tone="amber"
          onConfirm={() => {
            setConfirmingClear(false);
            void submit("");
          }}
          onCancel={() => setConfirmingClear(false)}
        >
          이름 · 휴대폰 번호 · 생년월일만 맞으면 요람에 인증할 수 있게 됩니다. 이미
          인증한 성도는 그대로 쓸 수 있습니다.
        </ConfirmDialog>
      )}
    </section>
  );
}
