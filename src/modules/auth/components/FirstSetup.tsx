"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, Clock, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import type { WeekBasis } from "@/lib/church-week";
import type { SetupStatus } from "@/lib/managed-install";
import { WeekBasisOptions } from "@/modules/settings/components/WeekBasisOptions";
import { useAuth } from "../AuthProvider";
import { PASSWORD_MIN_LENGTH } from "../types";

type SetupState = "loading" | "error" | SetupStatus;

export function useSetupStatus(): { setup: SetupState; reload: () => void } {
  const [setup, setSetup] = useState<SetupState>("loading");
  const load = useCallback(async () => {
    // 방금 만든 저장소는 첫 응답이 늦거나 한두 번 실패할 수 있어 잠시 뒤 다시 확인
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const res = await fetch("/api/setup", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        setSetup((await res.json()) as SetupStatus);
        return;
      }
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    setSetup("error");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { setup, reload: () => void load() };
}

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600";

function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="block text-sm font-bold text-slate-800 mb-1.5">{label}</span>
      <input required className={INPUT_CLASS} {...input} />
      {hint && <span className="block mt-1 text-xs text-slate-500 break-keep">{hint}</span>}
    </label>
  );
}

/** 설치하고 처음 연 화면: 교회 이름과 담임목사 계정을 한 번에 만들고 바로 시작 */
export function FirstSetup({
  open,
  outsideSeoul,
  onReload,
}: {
  open: boolean;
  outsideSeoul: boolean;
  onReload: () => void;
}) {
  const { signUp } = useAuth();
  const [churchName, setChurchName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [weekBasis, setWeekBasis] = useState<WeekBasis>("mon-sun");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!open) {
    return (
      <div className="mx-auto max-w-md bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
          <Clock className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">첫 계정 만들기가 닫혔습니다</h1>
        <p className="text-sm text-slate-600 leading-relaxed break-keep">
          다른 사람이 먼저 가입하지 못하도록 설치 후 3일이 지나면 닫힙니다. Vercel의{" "}
          <strong>Deployments</strong>에서 맨 위 줄의 <strong>⋯ &gt; Redeploy</strong>를 누르고 2~3분 뒤
          다시 열어 주세요.
        </p>
        <button
          type="button"
          onClick={onReload}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold"
        >
          <RefreshCw className="w-4 h-4" />
          다시 확인
        </button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password !== passwordConfirm) {
      setProblem("두 비밀번호가 서로 다릅니다.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await signUp(email, password, name, { churchName, weekBasis });
    // 성공하면 로그인되어 첫 화면으로 넘어가므로 단추를 다시 켜지 않음
    if (!result.ok) {
      setProblem(result.message);
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mx-auto max-w-md bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4"
    >
      <div className="text-center space-y-1.5">
        <h1 className="text-xl font-bold text-slate-900">설치가 끝났습니다</h1>
        <p className="text-sm text-slate-600 leading-relaxed break-keep">
          교회 이름과 담임목사님 계정만 만들면 됩니다.
        </p>
      </div>

      {outsideSeoul && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 leading-relaxed break-keep">
          <strong className="block">저장소가 서울이 아닌 곳에 만들어졌습니다.</strong>
          한국에서 쓰시면 화면이 느릴 수 있고, 지역은 나중에 바꿀 수 없습니다. 자료를 넣기 전인 지금 지우고{" "}
          <strong>Seoul</strong>로 다시 설치하시기를 권합니다. 해외에 계시면 그대로 쓰셔도 됩니다.
        </div>
      )}

      <Field
        label="교회 이름"
        value={churchName}
        maxLength={60}
        autoComplete="organization"
        placeholder="예) 은혜교회"
        onChange={(e) => setChurchName(e.target.value)}
      />
      <Field
        label="담임목사님 이름"
        value={name}
        minLength={2}
        maxLength={30}
        autoComplete="name"
        placeholder="예) 김민수"
        onChange={(e) => setName(e.target.value)}
      />
      <Field
        label="이메일"
        type="email"
        value={email}
        autoComplete="email"
        hint="로그인할 때 아이디로 씁니다."
        onChange={(e) => setEmail(e.target.value)}
      />
      <Field
        label="비밀번호"
        type="password"
        value={password}
        minLength={PASSWORD_MIN_LENGTH}
        autoComplete="new-password"
        hint={`${PASSWORD_MIN_LENGTH}자 이상. 잊지 않도록 적어 두세요.`}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Field
        label="비밀번호 한 번 더"
        type="password"
        value={passwordConfirm}
        autoComplete="new-password"
        onChange={(e) => setPasswordConfirm(e.target.value)}
      />

      <div className="space-y-1.5">
        <p className="text-sm font-bold text-slate-800">수입 · 지출을 묶는 한 주</p>
        <WeekBasisOptions value={weekBasis} onChange={setWeekBasis} />
        <p className="text-xs text-slate-500 break-keep">
          잘 모르시면 그대로 두세요. 나중에 <strong>교회 설정</strong>에서 바꿀 수 있습니다.
        </p>
      </div>

      {problem && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 leading-relaxed break-keep"
        >
          {problem}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-base font-bold transition-colors"
      >
        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
        {busy ? "준비하는 중…" : "시작하기"}
      </button>

      <p className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed break-keep">
        <ShieldCheck className="w-4 h-4 shrink-0 text-teal-700" />
        <span>
          적으신 내용은 <strong className="text-slate-700">우리 교회 계정의 저장소에만</strong> 저장되고, 이
          앱을 만든 사람에게는 전달되지 않습니다. 비밀번호는 아무도 읽을 수 없게 암호화되어 저장됩니다.
        </span>
      </p>
    </form>
  );
}
