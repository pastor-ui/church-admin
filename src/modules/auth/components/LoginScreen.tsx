"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  Wallet,
  Users,
  ShieldCheck,
  LogIn,
  UserPlus,
  Loader2,
  RefreshCw,
  LogOut,
  FlaskConical,
  CloudOff,
  Hourglass,
  KeyRound,
  MailCheck,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { ChurchLogo } from "@/components/ChurchLogo";
import { DEFAULT_APP_NAME, PROGRAM_NAME, PUBLIC_CHURCH_NAME } from "@/lib/church-name";
import { MANAGED_INSTALL } from "@/lib/managed-install";
import { isNewcomerTeamGroup } from "@/modules/groups";
import { useAuth } from "../AuthProvider";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { FirstSetup, useSetupStatus } from "./FirstSetup";
import {
  PASSWORD_MIN_LENGTH,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  USER_ROLES,
  type UserRole,
} from "../types";
import { getHomePath } from "../permissions";

const ROLE_ICONS: Record<UserRole, React.ComponentType<{ className?: string }>> =
  {
    pastor: ShieldCheck,
    viewer: Eye,
    finance: Wallet,
    leader: Users,
  };

const ROLE_ACCENTS: Record<UserRole, string> = {
  pastor: "bg-teal-50 text-teal-700 border-teal-200",
  viewer: "bg-sky-50 text-sky-700 border-sky-200",
  finance: "bg-rose-50 text-rose-700 border-rose-200",
  leader: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-white to-teal-50/60 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-center gap-3 mb-6">
          <ChurchLogo className="w-11 h-11 rounded-2xl shadow-sm" />
          <div>
            <p className="text-lg font-bold text-slate-900 leading-tight">
              {PUBLIC_CHURCH_NAME || DEFAULT_APP_NAME}
            </p>
            <p className="text-sm text-slate-500 font-medium">
              {PUBLIC_CHURCH_NAME ? "교적 · 목회 · 재정 관리" : "성도 · 출석 · 심방 · 헌금을 한곳에서"}
            </p>
          </div>
        </div>
        {children}
        {/* 프로그램 이름 한 줄 (카드 바깥 · 인쇄 제외) — 제작자 정보는 넣지 않음 */}
        <p className="no-print mt-6 text-center text-[11px] sm:text-xs text-slate-400 break-keep">
          {PROGRAM_NAME} · 무료 교회 교적·재정 관리
        </p>
      </div>
    </div>
  );
}

/** 로컬 모드: 권한별 미리보기 입장 화면 */
function LocalPreviewLogin() {
  const router = useRouter();
  const { setPreview, effectiveRole, effectiveLeaderGroupId, isPreviewing } =
    useAuth();
  const { cellGroups } = useChurchStore();
  const leaderGroups = cellGroups.filter((g) => !isNewcomerTeamGroup(g));
  const [leaderGroupId, setLeaderGroupId] = useState<string>(
    effectiveLeaderGroupId ?? leaderGroups[0]?.id ?? ""
  );

  const enter = (role: UserRole) => {
    setPreview(role === "pastor" ? null : role, leaderGroupId);
    router.push(getHomePath(role));
  };

  return (
    <Frame>
      <div className="bg-white rounded-3xl border border-slate-300 shadow-sm p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
            <FlaskConical className="w-3.5 h-3.5" />
            로컬 미리보기 모드
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-slate-600 text-xs font-semibold">
            <CloudOff className="w-3.5 h-3.5" />
            Supabase 미연결 · 이 브라우저에만 저장
          </span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">
            권한별 화면 미리보기
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Supabase 연결 전에도 4종 권한 화면을 미리 확인할 수 있습니다. 운영
            전환 후에는 이 화면이 이메일 로그인으로 바뀌고, 담임목사가 계정별
            역할을 지정합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {USER_ROLES.map((role) => {
            const Icon = ROLE_ICONS[role];
            const active =
              effectiveRole === role && (role === "pastor" ? !isPreviewing : true);
            return (
              <div
                key={role}
                className={`rounded-2xl border p-4 flex flex-col gap-3 ${
                  active
                    ? "border-teal-400 ring-2 ring-teal-100 bg-teal-50/30"
                    : "border-slate-300 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${ROLE_ACCENTS[role]}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-slate-900 flex items-center gap-1.5">
                      {ROLE_LABELS[role]}
                      {active && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-teal-700 text-white">
                          현재
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                      {ROLE_DESCRIPTIONS[role]}
                    </p>
                  </div>
                </div>

                {role === "leader" && (
                  <select
                    value={leaderGroupId}
                    onChange={(e) => setLeaderGroupId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:border-teal-600"
                  >
                    {leaderGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} 담당 (리더 {g.leaderName})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => enter(role)}
                  disabled={role === "leader" && !leaderGroupId}
                  className="mt-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-bold transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  {ROLE_LABELS[role]}(으)로 입장
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          ※ 로컬 미리보기는 화면 동작 확인용입니다. 실제 데이터 보호(타 목장·재정·목회
          노트 비공개)는 Supabase 연결 후 서버 보안 정책(RLS)이 담당합니다.
        </p>
      </div>
    </Frame>
  );
}

type CloudTab = "login" | "signup";

/** 클라우드 모드: 이메일 로그인 / 사용 신청(회원가입) */
function CloudLogin() {
  const { signIn, signUp } = useAuth();
  const [tab, setTab] = useState<CloudTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  /** 이메일 인증 대기 안내 (신청 접수 완료 화면) */
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const isSignup = tab === "signup";
  const trimmedName = name.replace(/\s+/g, " ").trim();
  const signupProblem = !isSignup
    ? null
    : trimmedName.length < 2
    ? "이름(실명)을 2자 이상 입력해 주세요."
    : password.length < PASSWORD_MIN_LENGTH
    ? `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`
    : password !== passwordConfirm
    ? "비밀번호와 비밀번호 확인이 서로 다릅니다."
    : null;

  const switchTab = (next: CloudTab) => {
    setTab(next);
    setFeedback(null);
    setPassword("");
    setPasswordConfirm("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (isSignup && signupProblem) {
      setFeedback({ ok: false, text: signupProblem });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const res = isSignup
      ? await signUp(email, password, trimmedName)
      : await signIn(email, password);
    setBusy(false);
    if (isSignup && res.ok && res.needsEmailConfirm) {
      setSubmittedEmail(email.trim());
      setPassword("");
      setPasswordConfirm("");
      return;
    }
    setFeedback({ ok: res.ok, text: res.message });
  };

  const inputCls =
    "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600";

  // 사용 신청 접수 → 이메일 인증 안내
  if (submittedEmail) {
    return (
      <Frame>
        <div className="mx-auto max-w-md bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">신청이 접수되었습니다</h1>
          <p className="text-sm text-slate-600 leading-relaxed break-keep">
            입력하신 메일함(<strong className="break-all">{submittedEmail}</strong>,
            스팸함 포함)에서 <strong>인증 링크</strong>를 누른 뒤 로그인해 주세요.
          </p>
          <p className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-semibold text-amber-900 leading-relaxed break-keep">
            <strong>처음 설치한 교회의 첫 가입자</strong>는 인증 후 로그인하면 담임목사
            권한으로 바로 시작됩니다. 그 외에는 <strong>승인 대기</strong>로 표시되며,
            담임목사님이 권한을 지정하면 이용하실 수 있습니다.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed break-keep">
            메일이 몇 분이 지나도 오지 않으면 설치 담당자에게 Supabase 의 이메일 인증
            설정(Confirm email)을 확인해 달라고 알려 주세요.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmittedEmail(null);
              switchTab("login");
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold transition-colors"
          >
            <LogIn className="w-4 h-4" />
            로그인 화면으로
          </button>
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <form
        onSubmit={submit}
        className="mx-auto max-w-md bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4"
      >
        <div
          role="tablist"
          aria-label="로그인 · 사용 신청 전환"
          className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-300 w-full"
        >
          {(
            [
              ["login", "로그인", LogIn],
              ["signup", "사용 신청 (회원가입)", UserPlus],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => switchTab(key)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-all ${
                tab === key
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {isSignup && (
          <ul className="rounded-xl bg-teal-50/70 border border-teal-200 px-3.5 py-2.5 text-xs text-teal-900 leading-relaxed break-keep space-y-1.5">
            <li>
              <strong>처음 설치한 교회의 첫 관리자</strong>: 맨 처음 가입하는 1명이
              자동으로 담임목사 권한을 받아 바로 시작합니다.
            </li>
            <li>
              <strong>재정 담당자 · 소그룹 리더 등</strong>: 가입 후 담임목사님이{" "}
              <strong>이름</strong>을 확인하고 권한을 지정하면 이용할 수 있습니다.
            </li>
          </ul>
        )}

        {isSignup && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              이름 (실명) <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              autoComplete="name"
              maxLength={30}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예) 김민수"
              className={inputCls}
            />
            <p className="mt-1 text-[11.5px] text-slate-400">
              승인할 때 누구인지 확인하는 용도입니다. 실명으로 입력해 주세요.
            </p>
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            이메일
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@church.org"
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            비밀번호 {isSignup && `(${PASSWORD_MIN_LENGTH}자 이상)`}
          </label>
          <input
            type="password"
            required
            minLength={isSignup ? PASSWORD_MIN_LENGTH : 6}
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputCls}
          />
        </div>
        {isSignup && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              비밀번호 확인
            </label>
            <input
              type="password"
              required
              autoComplete="new-password"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className={inputCls}
            />
            {passwordConfirm.length > 0 && password !== passwordConfirm && (
              <p className="mt-1 text-[11.5px] font-semibold text-rose-600">
                두 비밀번호가 서로 다릅니다.
              </p>
            )}
          </div>
        )}

        {feedback && (
          <p
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold leading-relaxed ${
              feedback.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {feedback.text}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-bold transition-colors"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isSignup ? (
            <UserPlus className="w-4 h-4" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          {isSignup ? "사용 신청하기" : "로그인"}
        </button>

        <p className="text-xs text-slate-400 leading-relaxed">
          {isSignup ? (
            <>
              두 번째 가입자부터는 모두 <strong>승인 대기</strong> 상태로 만들어지며,
              승인 전에는 교회 자료가 보이지 않습니다. 이메일 인증을 사용하는 교회는
              가입 후 메일함의 인증 링크를 먼저 눌러 주세요.
            </>
          ) : (
            <>
              아직 계정이 없다면{" "}
              <button
                type="button"
                onClick={() => switchTab("signup")}
                className="font-bold text-teal-700 underline underline-offset-2"
              >
                사용 신청
              </button>
              을 눌러 계정을 만들어 주세요. 처음 설치한 교회는 첫 가입자가 담임목사가
              되고, 그 다음부터는 담임목사님이 <strong>교회 설정 &gt; 사용자 · 권한</strong>
              에서 권한을 지정한 뒤 사용할 수 있습니다.
            </>
          )}
        </p>
      </form>
    </Frame>
  );
}

/** 계정은 있으나 역할 미지정(승인 대기) — 교회 데이터는 전혀 불러오지 않음 */
function PendingApproval() {
  const { refreshProfile, signOut, user, profile, session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const displayName = profile?.displayName?.trim();
  return (
    <Frame>
      <div className="mx-auto max-w-md bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
          <Hourglass className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <span className="inline-flex px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-[11.5px] font-bold text-amber-800">
            승인 대기
          </span>
          <h1 className="text-lg font-bold text-slate-900 break-keep">
            사용 신청이 완료되었습니다
          </h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed break-keep">
          담임목사님 승인 및 권한 지정 후 이용하실 수 있습니다.
        </p>
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 text-left space-y-0.5">
          {displayName && (
            <p>
              <span className="text-slate-400 mr-1.5">이름</span>
              <strong className="text-slate-800">{displayName}</strong>
            </p>
          )}
          <p className="break-all">
            <span className="text-slate-400 mr-1.5">이메일</span>
            {session?.user.email ?? user?.email ?? profile?.email}
          </p>
          {checkedAt && (
            <p className="text-[11.5px] text-slate-400 pt-0.5">
              {checkedAt} 확인 · 아직 승인 대기 중입니다
            </p>
          )}
        </div>
        {!profile && (
          <p className="text-xs text-rose-600 leading-relaxed">
            계정 정보가 아직 만들어지지 않았습니다. 설치 담당자는 Supabase SQL Editor 에서{" "}
            <code>supabase/install.sql</code> 을 실행한 뒤 아래 새로고침을 눌러 주세요.
          </p>
        )}
        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await refreshProfile();
              const d = new Date();
              setCheckedAt(
                `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
              );
              setBusy(false);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-70 text-sm font-bold text-white"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
            승인 상태 새로고침
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700"
            >
              <KeyRound className="w-4 h-4" />
              비밀번호 변경
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-sm font-bold text-white"
            >
              <LogOut className="w-4 h-4" />
              로그아웃
            </button>
          </div>
        </div>
      </div>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Frame>
  );
}

/** 설치 단추로 만든 교회: 첫 담임목사 계정이 없으면 시작 화면, 있으면 로그인 화면 */
function ManagedLogin() {
  const { setup, reload } = useSetupStatus();
  if (setup === "loading") {
    return (
      <Frame>
        <Loader2 className="mx-auto w-7 h-7 animate-spin text-teal-700" aria-label="불러오는 중" />
      </Frame>
    );
  }
  if (setup === "error" || setup.claimed) return <CloudLogin />;
  return (
    <Frame>
      <FirstSetup open={setup.open} outsideSeoul={setup.outsideSeoul} onReload={reload} />
    </Frame>
  );
}

export function LoginScreen() {
  const { mode, status } = useAuth();
  if (mode === "local") return <LocalPreviewLogin />;
  if (status === "pending") return <PendingApproval />;
  if (MANAGED_INSTALL) return <ManagedLogin />;
  return <CloudLogin />;
}
