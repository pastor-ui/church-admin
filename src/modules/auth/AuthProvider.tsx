"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Session } from "@supabase/supabase-js";
import {
  DATA_MODE,
  getSupabaseClient,
  type DataMode,
} from "@/lib/supabase/client";
import { clearAllSnapshots } from "@/lib/supabase/snapshot-cache";
import { MANAGED_INSTALL, type SignupRequest } from "@/lib/managed-install";
import {
  PASSWORD_MIN_LENGTH,
  ROLE_LABELS,
  combineRoles,
  formatRoleCombo,
  normalizeExtraRoles,
  type AuthUser,
  type ProfileRole,
  type UserProfile,
  type UserRole,
} from "./types";

const PREVIEW_STORAGE_KEY = "church-admin-auth-preview-v1";

/** unreachable: 로그인은 되어 있으나 네트워크 오류로 권한을 아직 한 번도 확인하지 못함 (승인 대기와 다름) */
export type AuthStatus = "loading" | "signedOut" | "pending" | "unreachable" | "ready";

export interface AuthActionResult {
  ok: boolean;
  message: string;
  /** 사용 신청: 이메일 인증 대기(세션 없음) 여부 */
  needsEmailConfirm?: boolean;
}

export interface AuthContextValue {
  mode: DataMode;
  status: AuthStatus;
  /** 실제 로그인 사용자 (로컬 모드: 담임목사 1인 기본 계정) */
  user: AuthUser | null;
  profile: UserProfile | null;
  /** 실제 부여된 기본 권한 */
  actualRole: UserRole;
  /** 실제 부여된 권한 합집합 (기본 권한 + 겸직) */
  actualRoles: UserRole[];
  /** 권한 미리보기가 적용된 현재 화면 대표 권한 */
  effectiveRole: UserRole;
  /** 권한 미리보기가 적용된 현재 화면 권한 합집합 */
  effectiveRoles: UserRole[];
  effectiveLeaderGroupId: string | null;
  isPreviewing: boolean;
  /** 로컬 모드 또는 클라우드 담임목사만 권한 미리보기 가능 */
  canPreview: boolean;
  setPreview: (role: UserRole | null, leaderGroupId?: string | null) => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    /** 설치 단추로 만든 교회에서 첫 담임목사 계정을 만들 때만 */
    firstSetup?: Pick<SignupRequest, "churchName" | "weekBasis">
  ) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  /** 로그인한 본인 계정 비밀번호 변경 (클라우드 모드) */
  changePassword: (newPassword: string) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  /** 담임목사: 승인 대기(role = 'pending') 계정 수 — 그 외 권한·로컬 모드는 0 */
  pendingCount: number;
  refreshPendingCount: () => Promise<void>;
  /** 서버에 겸직 컬럼(extra_roles)이 있는지 — install.sql 미실행이면 false */
  multiRoleReady: boolean;
  /** 클라우드 모드 Supabase 세션 (로컬 모드는 null) */
  session: Session | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface PreviewState {
  role: UserRole;
  leaderGroupId: string | null;
}

function getPreviewStorage(mode: DataMode): Storage | null {
  if (typeof window === "undefined") return null;
  // 로컬 모드: 새로고침해도 유지 / 클라우드 담임목사: 탭 단위(재접속 시 원래 권한으로 복귀)
  return mode === "local" ? window.localStorage : window.sessionStorage;
}

function readPreview(mode: DataMode): PreviewState | null {
  try {
    const raw = getPreviewStorage(mode)?.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PreviewState>;
    if (
      parsed.role === "viewer" ||
      parsed.role === "finance" ||
      parsed.role === "leader"
    ) {
      return {
        role: parsed.role,
        leaderGroupId:
          typeof parsed.leaderGroupId === "string" ? parsed.leaderGroupId : null,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function writePreview(mode: DataMode, preview: PreviewState | null) {
  try {
    const storage = getPreviewStorage(mode);
    if (!storage) return;
    if (preview) storage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(preview));
    else storage.removeItem(PREVIEW_STORAGE_KEY);
  } catch {
    // ignore
  }
}

const LOCAL_USER: AuthUser = {
  id: "user-pastor-1",
  name: "담임목사",
  title: "목회 관리자",
  role: "pastor",
  roles: ["pastor"],
  churchName: "우리교회",
};

interface ProfileRow {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string | null;
  extra_roles?: string[] | null;
  leader_group_id: string | null;
  created_at: string | null;
}

const PROFILE_COLUMNS = "id,email,display_name,role,extra_roles,leader_group_id,created_at";
const PROFILE_COLUMNS_LEGACY = "id,email,display_name,role,leader_group_id,created_at";

/** install.sql 실행 전이라 extra_roles 컬럼이 없는 경우의 오류인지 */
export function isMissingExtraRolesError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return error.code === "42703" || error.code === "PGRST204" || msg.includes("extra_roles");
}

function toProfile(row: ProfileRow): UserProfile {
  const role: ProfileRole =
    row.role === "pastor" ||
    row.role === "viewer" ||
    row.role === "finance" ||
    row.role === "leader"
      ? row.role
      : "pending";
  return {
    id: row.id,
    email: row.email ?? "",
    displayName: row.display_name ?? "",
    role,
    extraRoles: normalizeExtraRoles(row.extra_roles, role),
    leaderGroupId: row.leader_group_id ?? null,
    createdAt: row.created_at ?? "",
  };
}

/** Supabase 인증 오류 문구 → 한국어 안내 */
function translateAuthError(message: string, fallbackPrefix: string): string {
  const m = message.toLowerCase();
  if (m.includes("should be different")) return "이전과 다른 새 비밀번호를 입력해 주세요.";
  if (m.includes("password should be at least") || m.includes("weak"))
    return `비밀번호가 너무 짧거나 쉽습니다. ${PASSWORD_MIN_LENGTH}자 이상으로 영문·숫자를 섞어 주세요.`;
  if (m.includes("already registered") || m.includes("already been registered"))
    return "이미 신청(가입)된 이메일입니다. 로그인 탭에서 로그인해 주세요.";
  if (m.includes("invalid email") || m.includes("unable to validate email"))
    return "이메일 주소 형식을 확인해 주세요.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.";
  if (m.includes("reauthentication") || m.includes("recent login") || m.includes("session"))
    return "보안을 위해 다시 로그인한 뒤 비밀번호를 변경해 주세요.";
  return `${fallbackPrefix}: ${message}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const mode = DATA_MODE;
  const supabase = useMemo(() => getSupabaseClient(), []);

  const [booted, setBooted] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  /** 프로필 조회가 끝난 사용자 id — 지금 로그인한 사용자와 같을 때만 권한을 판단 */
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  /** 마지막 프로필 조회가 오류(네트워크 등)로 실패했는지 — 실제 승인 대기와 구분 */
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);
  const [preview, setPreviewState] = useState<PreviewState | null>(null);
  const [multiRoleReady, setMultiRoleReady] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  // 1) 로컬 미리보기 복원 / 클라우드 세션 복원
  useEffect(() => {
    setPreviewState(readPreview(mode));
    if (!supabase) {
      setBooted(true);
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setBooted(true);
      })
      .catch(() => {
        if (active) setBooted(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      // 콜백 안에서 supabase 호출 금지(교착 방지) → 상태만 갱신
      setSession(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [mode, supabase]);

  // 2) 프로필 로드 (겸직 컬럼이 아직 없으면 기존 컬럼만으로 다시 조회 → 앱은 그대로 동작)
  //  4-2.35: 겸직 컬럼이 없다는 것을 한 번 확인하면 이후에는 바로 기존 컬럼으로 1회만 조회,
  //  같은 요청이 겹치면 진행 중인 조회를 재사용, 내용이 같으면 프로필 객체를 바꾸지 않음
  const userId = session?.user.id ?? null;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const legacyColumnsRef = useRef(false);
  const inflightRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const lastProfileLoadRef = useRef(0);
  const loadProfile = useCallback(async () => {
    if (!supabase || !userId) {
      setProfile(null);
      setLoadedUserId(null);
      return;
    }
    if (inflightRef.current?.userId === userId) return inflightRef.current.promise;
    const run = async () => {
      const query = (columns: string) =>
        supabase.from("profiles").select(columns).eq("id", userId).maybeSingle();
      let { data, error } = await query(
        legacyColumnsRef.current ? PROFILE_COLUMNS_LEGACY : PROFILE_COLUMNS
      );
      if (!legacyColumnsRef.current && error && isMissingExtraRolesError(error)) {
        legacyColumnsRef.current = true;
        setMultiRoleReady(false);
        ({ data, error } = await query(PROFILE_COLUMNS_LEGACY));
      } else if (!error && !legacyColumnsRef.current) {
        setMultiRoleReady(true);
      }
      // 조회하는 동안 로그아웃하거나 다른 계정으로 바뀌었으면 이전 계정의 결과는 버림
      if (userIdRef.current !== userId) return;
      if (error) {
        // 조회 실패(네트워크 등)는 권한이 바뀐 것이 아님 → 이미 확인한 본인 권한은 유지해 쓰던 화면을 닫지 않음
        setProfile((prev) => (prev && prev.id === userId ? prev : null));
      } else if (!data) {
        setProfile(null);
      } else {
        const next = toProfile(data as unknown as ProfileRow);
        setProfile((prev) =>
          prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next
        );
      }
      lastProfileLoadRef.current = Date.now();
      setProfileLoadFailed(Boolean(error));
      setLoadedUserId(userId);
    };
    const promise = run().finally(() => {
      if (inflightRef.current?.promise === promise) inflightRef.current = null;
    });
    inflightRef.current = { userId, promise };
    return promise;
  }, [supabase, userId]);

  useEffect(() => {
    if (mode !== "cloud") return;
    void loadProfile();
  }, [mode, loadProfile]);

  // 승인 대기 중 / 다른 탭에서 권한이 바뀐 경우를 위해 포커스 시 프로필 재조회
  //  (창 전환마다 매번 조회하지 않도록 승인 대기는 10초, 그 외는 1분 간격으로 제한)
  const isPendingProfile = !profile || profile.role === "pending";
  useEffect(() => {
    if (mode !== "cloud") return;
    const minGap = isPendingProfile ? 10_000 : 60_000;
    const onFocus = () => {
      if (Date.now() - lastProfileLoadRef.current < minGap) return;
      void loadProfile();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [mode, loadProfile, isPendingProfile]);

  const actualRole: UserRole =
    mode === "local"
      ? "pastor"
      : profile && profile.role !== "pending"
      ? profile.role
      : "viewer"; // pending 은 아래 status 로 차단 — 안전 기본값은 가장 약한 권한

  const extraKey = profile?.extraRoles.join("+") ?? "";
  const actualRoles: UserRole[] = useMemo(
    () =>
      mode === "local"
        ? ["pastor"]
        : combineRoles(actualRole, profile && profile.role !== "pending" ? profile.extraRoles : []),
    // 겸직 배열은 문자열 키(extraKey)로 비교해 같은 조합이면 같은 배열을 유지
    [mode, actualRole, extraKey]
  );

  const status: AuthStatus = !booted
    ? "loading"
    : mode === "local"
    ? "ready"
    : !session
    ? "signedOut"
    : loadedUserId !== session.user.id
    ? "loading"
    : !profile && profileLoadFailed
    ? "unreachable"
    : !profile || profile.role === "pending"
    ? "pending"
    : "ready";

  // 권한을 확인하지 못한 상태: 네트워크 복구 즉시, 그리고 10초마다 자동으로 다시 조회
  useEffect(() => {
    if (status !== "unreachable") return;
    const retry = () => void loadProfile();
    const timer = window.setInterval(retry, 10_000);
    window.addEventListener("online", retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", retry);
    };
  }, [status, loadProfile]);

  // 로그아웃·세션 만료·승인 대기 상태에서는 교회 데이터 캐시(IndexedDB)를 즉시 삭제
  //  (권한을 확인하지 못한 unreachable 은 승인 대기가 확인된 것이 아니므로 지우지 않음)
  useEffect(() => {
    if (mode !== "cloud") return;
    if (status === "signedOut" || status === "pending") {
      void clearAllSnapshots();
    }
  }, [mode, status]);

  const user: AuthUser | null = useMemo(() => {
    if (mode === "local") return LOCAL_USER;
    if (!session || !profile || profile.role === "pending") return null;
    return {
      id: profile.id,
      name:
        profile.displayName ||
        profile.email.split("@")[0] ||
        ROLE_LABELS[profile.role],
      title: formatRoleCombo(actualRoles),
      role: profile.role,
      roles: actualRoles,
      churchName: "",
      email: profile.email,
      leaderGroupId: profile.leaderGroupId,
    };
  }, [mode, session, profile, actualRoles]);

  const canPreview = status === "ready" && actualRole === "pastor";
  const activePreview = canPreview ? preview : null;

  const effectiveRoles: UserRole[] = useMemo(
    () => (activePreview ? [activePreview.role] : actualRoles),
    [activePreview, actualRoles]
  );
  const effectiveRole: UserRole = effectiveRoles[0];
  const effectiveLeaderGroupId: string | null = effectiveRoles.includes("leader")
    ? activePreview
      ? activePreview.leaderGroupId
      : profile?.leaderGroupId ?? null
    : null;

  const setPreview = useCallback(
    (role: UserRole | null, leaderGroupId?: string | null) => {
      if (!role || role === "pastor") {
        setPreviewState(null);
        writePreview(mode, null);
        return;
      }
      const next: PreviewState = {
        role,
        leaderGroupId: role === "leader" ? leaderGroupId ?? null : null,
      };
      setPreviewState(next);
      writePreview(mode, next);
    },
    [mode]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return { ok: false, message: "Supabase 연결 설정이 없습니다." };
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        const msg = /invalid login/i.test(error.message)
          ? "이메일 또는 비밀번호가 올바르지 않습니다."
          : /email not confirmed/i.test(error.message)
          ? "이메일 인증이 아직 완료되지 않았습니다. 입력하신 메일함(스팸함 포함)에서 인증 링크를 눌러 주세요."
          : `로그인 실패: ${error.message}`;
        return { ok: false, message: msg };
      }
      return { ok: true, message: "로그인되었습니다." };
    },
    [supabase]
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      firstSetup?: Pick<SignupRequest, "churchName" | "weekBasis">
    ): Promise<AuthActionResult> => {
      if (!supabase) {
        return { ok: false, message: "Supabase 연결 설정이 없습니다." };
      }
      const name = displayName.replace(/\s+/g, " ").trim();
      // 설치 단추로 만든 교회: 앱 서버가 계정을 만든 뒤 바로 로그인
      if (MANAGED_INSTALL) {
        const payload: SignupRequest = { email: email.trim(), password, name, ...firstSetup };
        try {
          const res = await fetch("/api/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => null)) as { message?: string } | null;
            return { ok: false, message: body?.message ?? "계정을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." };
          }
        } catch {
          return { ok: false, message: "인터넷 연결을 확인한 뒤 다시 시도해 주세요." };
        }
        return signIn(payload.email, password);
      }
      // 이름은 DB 신규 가입 트리거(handle_new_user)가 profiles.display_name 에 저장
      // (권한 관련 값은 메타데이터로 보내지 않음 — 서버가 첫 가입자 1명만 담임목사, 그 외는 승인 대기로 생성)
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { name, full_name: name, display_name: name },
          emailRedirectTo:
            typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
        },
      });
      if (error) {
        return { ok: false, message: translateAuthError(error.message, "사용 신청 실패") };
      }
      // 이메일 인증을 켠 상태에서 이미 가입된 이메일이면 오류 없이 identities 가 빈 배열로 옴
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          ok: false,
          message: "이미 신청(가입)된 이메일입니다. 로그인 탭에서 로그인해 주세요.",
        };
      }
      if (!data.session) {
        return {
          ok: true,
          needsEmailConfirm: true,
          message:
            "신청이 접수되었습니다. 입력하신 메일함(스팸함 포함)에서 인증 링크를 누른 뒤 로그인해 주세요.",
        };
      }
      return {
        ok: true,
        message:
          "가입이 완료되었습니다. 첫 관리자는 바로 시작할 수 있고, 그 외에는 담임목사님 승인 후 이용하실 수 있습니다.",
      };
    },
    [supabase, signIn]
  );

  const signOut = useCallback(async () => {
    setPreviewState(null);
    writePreview(mode, null);
    if (supabase) {
      await clearAllSnapshots();
      await supabase.auth.signOut();
      setProfile(null);
      setPendingCount(0);
    }
  }, [mode, supabase]);

  const changePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      if (!supabase || !session) {
        return { ok: false, message: "로그인한 클라우드 계정에서만 비밀번호를 변경할 수 있습니다." };
      }
      if (newPassword.length < PASSWORD_MIN_LENGTH) {
        return { ok: false, message: `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.` };
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, message: translateAuthError(error.message, "비밀번호 변경 실패") };
      }
      return { ok: true, message: "비밀번호가 변경되었습니다. 다음 로그인부터 새 비밀번호를 사용해 주세요." };
    },
    [supabase, session]
  );

  // 3) 담임목사: 승인 대기 계정 수 (홈 배너·사이드바·모바일 메뉴·설정 탭 배지)
  const isPastorAccount = mode === "cloud" && status === "ready" && actualRole === "pastor";
  const refreshPendingCount = useCallback(async () => {
    if (!supabase || !isPastorAccount) {
      setPendingCount(0);
      return;
    }
    // 4-2.37: count(exact) 대신 대기 계정 id 만 소량 조회해 개수 계산 (statement timeout 방지)
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "pending")
      .limit(500);
    if (!error) setPendingCount((data ?? []).length);
  }, [supabase, isPastorAccount]);

  useEffect(() => {
    if (!supabase || !isPastorAccount) {
      setPendingCount(0);
      return;
    }
    void refreshPendingCount();
    // 새 사용 신청·권한 지정을 새로고침 없이 반영 (실시간 + 포커스 + 2분 간격 보조)
    const channel = supabase
      .channel(`church-profiles-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => void refreshPendingCount()
      )
      .subscribe();
    const onFocus = () => void refreshPendingCount();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => void refreshPendingCount(), 120_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, isPastorAccount, refreshPendingCount]);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode,
      status,
      user,
      profile,
      actualRole,
      actualRoles,
      effectiveRole,
      effectiveRoles,
      effectiveLeaderGroupId,
      isPreviewing: Boolean(activePreview),
      canPreview,
      setPreview,
      signIn,
      signUp,
      signOut,
      changePassword,
      refreshProfile: loadProfile,
      pendingCount,
      refreshPendingCount,
      multiRoleReady,
      session,
    }),
    [
      mode,
      status,
      user,
      profile,
      actualRole,
      actualRoles,
      effectiveRole,
      effectiveRoles,
      effectiveLeaderGroupId,
      activePreview,
      canPreview,
      setPreview,
      signIn,
      signUp,
      signOut,
      changePassword,
      loadProfile,
      pendingCount,
      refreshPendingCount,
      multiRoleReady,
      session,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
