"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  House,
  Wallet,
  UsersRound,
  Settings,
  LayoutGrid,
  X,
  ChevronRight,
  Eye,
  Loader2,
  Lock,
  TriangleAlert,
  RefreshCw,
  LogOut,
} from "lucide-react";
import { DEFAULT_AUTH_USER } from "@/modules/auth";
import { PUBLIC_CHURCH_NAME, buildAppTitle } from "@/lib/church-name";
import { useAuth } from "@/modules/auth/AuthProvider";
import {
  canAccessPath,
  canWritePath,
  getHomePath,
  LEADER_PATH,
} from "@/modules/auth/permissions";
import { formatRoleCombo } from "@/modules/auth/types";
import { LoginScreen } from "@/modules/auth/components/LoginScreen";
import { ReadOnlyGuard } from "@/modules/auth/components/ReadOnlyGuard";
import {
  AccountFooter,
  SyncStatusLine,
} from "@/modules/auth/components/AccountFooter";
import { LeaderHomeView } from "@/modules/attendance/components/LeaderHomeView";
import {
  STORAGE_QUOTA_EVENT,
  useChurchStore,
  WRITE_BLOCKED_EVENT,
} from "@/lib/mock-store";
import { ChurchLogo } from "@/components/ChurchLogo";
import { CloudSaveBanner } from "@/components/CloudSaveBanner";
import { DemoNotice } from "@/components/DemoNotice";
import { ProgramInfoButton, ProgramInfoModal } from "@/components/ProgramInfoModal";
import { NAV_ITEMS, ZONE_STYLES, type NavItem } from "@/components/nav-config";
import {
  FINANCE_LOCK_MESSAGE,
  FINANCE_LOCKED_EVENT,
  formatMonthLabel,
} from "@/modules/finance/month-lock";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { useYoramNotifications } from "@/modules/yoram";

/**
 * 모바일 하단 고정 탭 — 상단 [교적]·[재정] 모드에 따라 구성이 바뀜 (우측 마지막은 전체 메뉴)
 *  - 교적 모드 6칸: 홈 · 출석 · 교적 · 심방 · 보고서 · 메뉴
 *  - 재정 모드 5칸: 홈 · 재정 · 보고서 · 기부금 · 메뉴
 *  권한이 없는 메뉴는 빠지고, 칸 수는 실제 표시되는 탭 수에 맞춤
 */
type MobileNavMode = "registry" | "finance";
const MOBILE_REGISTRY_HREFS = ["/", "/attendance", "/members", "/pastoral", "/attendance-reports"];
const MOBILE_FINANCE_HREFS = ["/", "/finance", "/finance-reports", "/tax-receipts"];
const MOBILE_TAB_GRID: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
};
/** 직전 교적 페이지 (재정 화면에서 [교적]을 누르면 돌아갈 곳) */
const LAST_REGISTRY_PATH_KEY = "church-admin-last-registry-path-v1";

/** 경로가 속한 메뉴 구역 (메인 홈·설정·기타 경로는 undefined) */
function sectionOfPath(pathname: string) {
  const item = NAV_ITEMS.find(
    (i) => i.href !== "/" && (pathname === i.href || pathname.startsWith(`${i.href}/`))
  );
  return item?.section;
}

function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 저장 공간 부족 등은 무시 (모드 기억만 안 될 뿐 동작에는 영향 없음)
  }
}

function Splash({ text }: { text: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100/80">
      <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
        {text}
      </div>
    </div>
  );
}

/** 쓰기 차단 안내 토스트 (스토어 쓰기 가드가 이벤트 발행) */
function WriteBlockedToast() {
  const tx = useLabelText();
  const { access } = useChurchStore();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const onBlocked = () => {
      setVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), 3200);
    };
    window.addEventListener(WRITE_BLOCKED_EVENT, onBlocked);
    return () => {
      window.removeEventListener(WRITE_BLOCKED_EVENT, onBlocked);
      window.clearTimeout(timer);
    };
  }, []);
  if (!visible) return null;
  return (
    <div className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg flex items-center gap-2">
      <Lock className="w-4 h-4 text-amber-300 shrink-0" />
      현재 권한({tx(formatRoleCombo(access.roles))})으로는 이 화면에서 이 변경을 할 수 없습니다.
    </div>
  );
}

/** 로컬 모드 브라우저 저장 공간(약 5MB) 부족 안내 토스트 */
function StorageQuotaToast() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const onQuota = () => {
      setVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), 8000);
    };
    window.addEventListener(STORAGE_QUOTA_EVENT, onQuota);
    return () => {
      window.removeEventListener(STORAGE_QUOTA_EVENT, onQuota);
      window.clearTimeout(timer);
    };
  }, []);
  if (!visible) return null;
  return (
    <div
      role="alert"
      className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] rounded-xl bg-amber-900 text-white px-4 py-3 text-sm font-semibold shadow-lg"
    >
      브라우저 저장 공간(약 5MB)이 부족해 이 기기에 자동 저장되지 않았습니다. 백업
      파일을 내려받거나 클라우드 모드를 사용해 주세요.
    </div>
  );
}

/** 월별 확인 잠금(결재 완료) 차단 안내 토스트 */
function FinanceLockedToast() {
  const [months, setMonths] = useState<string[] | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    const onLocked = (e: Event) => {
      const detail = (e as CustomEvent<{ months?: string[] }>).detail;
      setMonths(detail?.months ?? []);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMonths(null), 5200);
    };
    window.addEventListener(FINANCE_LOCKED_EVENT, onLocked);
    return () => {
      window.removeEventListener(FINANCE_LOCKED_EVENT, onLocked);
      window.clearTimeout(timer);
    };
  }, []);
  if (!months) return null;
  return (
    <div
      role="alert"
      className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[61] w-[min(92vw,560px)] rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg flex items-start gap-2"
    >
      <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
      <span className="leading-relaxed">
        {months.length > 0 && (
          <strong className="text-amber-300 mr-1">
            [{months.map(formatMonthLabel).join(", ")}]
          </strong>
        )}
        {FINANCE_LOCK_MESSAGE}
      </span>
    </div>
  );
}

function CloudLoadError({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  const { signOut } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100/80 px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
          <TriangleAlert className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          클라우드 데이터를 불러오지 못했습니다
        </h1>
        <p className="text-xs text-slate-500 leading-relaxed break-words">
          {message ?? "알 수 없는 오류"}
          <br />
          Supabase 에 <code>supabase/install.sql</code> 이 적용되었는지, 네트워크
          상태가 정상인지 확인해 주세요.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-sm font-bold text-white"
          >
            <RefreshCw className="w-4 h-4" />
            다시 시도
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700"
          >
            <LogOut className="w-4 h-4" />
            로그아웃
          </button>
        </div>
      </div>
    </div>
  );
}

/** 목장 리더 전용 간편 셸 — 전체 메뉴 없이 본인 목장 화면만 */
function LeaderShell() {
  const tx = useLabelText();
  const { settings } = useChurchStore();
  return (
    <div className="min-h-screen bg-slate-100/80">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-300 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ChurchLogo className="w-8 h-8 rounded-lg" />
          <div>
            <span className="text-sm font-bold text-slate-900 block leading-tight">
              {settings.shortName || DEFAULT_AUTH_USER.churchName}
            </span>
            <span className="text-[12px] text-slate-500 block leading-tight">
              {tx("목장 리더 · ")}<SyncStatusLine />
            </span>
          </div>
        </div>
      </header>
      <DemoNotice />
      <main className="px-4 py-5 pb-10">
        <CloudSaveBanner edgeClassName="-mx-4 px-4" />
        <LeaderHomeView />
        <div className="max-w-2xl mx-auto mt-5">
          <AccountFooter />
        </div>
      </main>
      <WriteBlockedToast />
      <FinanceLockedToast />
      <StorageQuotaToast />
    </div>
  );
}

/** 로그인은 되어 있으나 인터넷 문제로 권한을 확인하지 못한 화면 — 연결되면 자동으로 넘어감 */
function ConnectionError({ onRetry }: { onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100/80 px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-300 shadow-sm p-6 space-y-4 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
          <TriangleAlert className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">인터넷 연결을 확인해 주세요</h1>
        <p className="text-sm text-slate-600 leading-relaxed break-keep">
          서버에 연결하지 못했습니다. 저장된 자료는 그대로 있으며, 연결되면 자동으로
          열립니다.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onRetry();
            setBusy(false);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-70 text-sm font-bold text-white"
        >
          <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
          다시 연결
        </button>
      </div>
    </div>
  );
}

/** 권한·로그인·클라우드 로딩 게이트 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const auth = useAuth();
  const { isHydrated, cloud, access, dataMode, settings } = useChurchStore();

  // 브라우저 탭 제목: 로그인 전에는 환경변수 이름(없으면 범용 이름), 로그인 후에는 교회 설정의 이름
  const signedIn = auth.status === "ready" && isHydrated && dataMode === "cloud";
  const tabTitle = buildAppTitle(
    signedIn ? settings.shortName || PUBLIC_CHURCH_NAME : PUBLIC_CHURCH_NAME
  );
  useEffect(() => {
    document.title = tabTitle;
  }, [tabTitle, pathname]);

  if (auth.status === "loading") return <Splash text="불러오는 중…" />;
  if (auth.status === "unreachable") return <ConnectionError onRetry={auth.refreshProfile} />;
  if (auth.status === "signedOut" || auth.status === "pending") {
    return <LoginScreen />;
  }
  if (dataMode === "cloud" && !isHydrated) {
    return cloud.status === "error" ? (
      <CloudLoadError message={cloud.error} onRetry={cloud.retry} />
    ) : (
      <Splash text="클라우드 데이터를 불러오는 중…" />
    );
  }
  // 로그인(권한 선택) 전용 화면은 셸 없이 단독 표시
  if (pathname === "/login") return <>{children}</>;
  // 목장 리더 단독 계정만 간편 셸 (다른 권한과 겸직하면 전체 메뉴 + 내 목장 메뉴)
  if (access.isLeaderOnly) return <LeaderShell />;
  return <MainShell>{children}</MainShell>;
}

function MainShell({ children }: { children: React.ReactNode }) {
  const tx = useLabelText();
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const { resetSampleData, settings, access, cloud } = useChurchStore();
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isProgramInfoOpen, setIsProgramInfoOpen] = useState(false);
  const closeProgramInfo = useCallback(() => setIsProgramInfoOpen(false), []);

  const roles = access.roles;
  const pathAllowed = canAccessPath(roles, pathname);
  // 겸직이면 화면마다 쓰기 범위가 다름 (예: 열람 전용 + 재정 → 재정 메뉴만 입력 가능)
  const pathWritable = canWritePath(roles, pathname);
  const isMultiRole = roles.length > 1;
  const homePath = getHomePath(roles);
  useEffect(() => {
    if (!pathAllowed) router.replace(homePath);
  }, [pathAllowed, homePath, router]);

  const visibleNavItems = NAV_ITEMS.filter((i) => canAccessPath(roles, i.href));
  const pendingCount = access.isAdmin && !access.isPreviewing ? auth.pendingCount : 0;
  const { totalPastorPending } = useYoramNotifications();
  const yoramPendingCount =
    access.isAdmin && !access.isPreviewing ? totalPastorPending : 0;
  const totalSettingsBadge = pendingCount + yoramPendingCount;
  const settingsHref =
    pendingCount > 0
      ? "/settings?tab=users"
      : yoramPendingCount > 0
      ? "/settings?tab=yoram"
      : "/settings";
  const canRegistry = visibleNavItems.some((i) => i.section === "registry");
  const canFinance = visibleNavItems.some((i) => i.section === "finance");

  // ── 모바일 교적/재정 모드 ──
  // 교적 계열 경로면 교적 모드, 재정 계열이면 재정 모드로 자동 동기화.
  // 메인 홈·교회 설정 등에서는 앱을 쓰는 동안의 직전 모드 유지.
  // 저장하지 않으므로 앱을 새로 열거나 새로고침하면 항상 교적 모드로 시작 (재정 권한만 있는 계정은 재정)
  const pathSection = sectionOfPath(pathname);
  const [lastMode, setLastMode] = useState<MobileNavMode>("registry");
  useEffect(() => {
    if (pathSection === "registry" || pathSection === "finance") {
      setLastMode(pathSection);
    }
    if (pathSection === "registry") writeLocal(LAST_REGISTRY_PATH_KEY, pathname);
  }, [pathSection, pathname]);

  const mobileMode: MobileNavMode =
    canRegistry && canFinance
      ? pathSection === "registry" || pathSection === "finance"
        ? pathSection
        : lastMode
      : canFinance
      ? "finance"
      : "registry";

  const chooseMobileMode = (mode: MobileNavMode) => {
    setLastMode(mode);
    setIsMobileDrawerOpen(false);
    if (mode === "registry" && pathSection === "finance") {
      const last = readLocal(LAST_REGISTRY_PATH_KEY);
      const target =
        last && sectionOfPath(last) === "registry" && canAccessPath(roles, last)
          ? last
          : visibleNavItems.find((i) => i.section === "registry")?.href ?? "/attendance";
      router.push(target);
    } else if (
      mode === "finance" &&
      (pathSection === "registry" || pathname === "/")
    ) {
      router.push("/finance");
    }
  };

  // 목장 리더 겸직: 교적 모드 하단 바의 출석(읽기 전용) 자리에 내 목장(출석 체크·보고)
  const registryHrefs =
    roles.includes("leader") && !roles.includes("pastor")
      ? MOBILE_REGISTRY_HREFS.map((h) => (h === "/attendance" ? LEADER_PATH : h))
      : MOBILE_REGISTRY_HREFS;
  const MOBILE_PRIMARY_HREFS =
    mobileMode === "finance" ? MOBILE_FINANCE_HREFS : registryHrefs;
  const MOBILE_PRIMARY_TABS = MOBILE_PRIMARY_HREFS
    .map((href) => visibleNavItems.find((i) => i.href === href))
    .filter((i): i is NavItem => Boolean(i));
  const mobileTabGridClass =
    MOBILE_TAB_GRID[MOBILE_PRIMARY_TABS.length + 1] ?? "grid-cols-6";
  const mobileMenuActiveClass =
    mobileMode === "finance"
      ? { tab: ZONE_STYLES.finance.tab, icon: "text-amber-700" }
      : { tab: ZONE_STYLES.registry.tab, icon: "text-teal-700" };

  const churchDisplayName = settings.shortName || DEFAULT_AUTH_USER.churchName;

  // 정확한 경로 매칭 (/attendance와 /attendance-reports, /finance와 /finance-reports 충돌 방지)
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const isSecondaryRouteActive = !MOBILE_PRIMARY_HREFS.some((href) =>
    isActive(href)
  );

  const handleReset = () => {
    if (
      window.confirm(
        "브라우저에 저장된 변경 사항을 초기화하고 기본 가상 샘플 데이터로 되돌리시겠습니까?"
      )
    ) {
      resetSampleData();
    }
  };

  const homeItem = visibleNavItems.find((i) => i.section === "home");
  const registryItems = visibleNavItems.filter((i) => i.section === "registry");
  const financeItems = visibleNavItems.filter((i) => i.section === "finance");
  const systemItems = visibleNavItems.filter((i) => i.section === "system");

  const renderSidebarLink = (item: NavItem) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    const zone = ZONE_STYLES[item.section];
    const isSettings = item.href === "/settings";
    const badge = isSettings && totalSettingsBadge > 0 ? totalSettingsBadge : 0;
    const settingsBadgeTitle = [
      pendingCount > 0 ? `승인 대기 ${pendingCount}명` : null,
      yoramPendingCount > 0 ? `요람 요청 ${yoramPendingCount}건` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={item.href}>
        <Link
          href={isSettings ? settingsHref : item.href}
          prefetch={false}
          title={badge > 0 ? settingsBadgeTitle : undefined}
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[15px] font-medium transition-colors ${
            active ? `${zone.link} font-semibold shadow-2xs` : zone.linkIdle
          }`}
        >
          <Icon
            className={`w-5 h-5 shrink-0 ${
              active ? zone.iconActive : zone.icon
            }`}
          />
          <span className="truncate">{tx(item.label)}</span>
          {badge > 0 && (
            <span
              aria-label={settingsBadgeTitle}
              className={`ml-auto inline-flex min-w-[22px] h-[22px] items-center justify-center rounded-full px-1.5 text-[12px] font-bold leading-none text-white tabular-nums shadow-sm ${
                pendingCount > 0 ? "bg-rose-500" : "bg-indigo-600"
              }`}
            >
              {badge}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-100/80">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-slate-300 z-40 pointer-events-auto">
        {/* Brand Header — 누르면 메인 홈 (메인 홈이 없는 권한은 그 계정의 첫 화면) */}
        <Link
          href={homePath}
          prefetch={false}
          title={homePath === "/" ? "메인 홈으로" : undefined}
          className="flex items-center gap-3 px-5 h-[72px] border-b border-slate-300 shrink-0 hover:bg-slate-50 transition-colors"
        >
          <ChurchLogo className="w-10 h-10 rounded-xl shadow-sm" />
          <div className="min-w-0">
            <p className="text-xl leading-tight font-bold text-slate-900 tracking-tight truncate">
              {churchDisplayName}
            </p>
            <p className="text-[11px] leading-tight text-slate-400 font-medium mt-0.5">
              교적 · 목회 · 재정 관리
            </p>
          </div>
        </Link>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            {/* 상단 단독: 메인 홈 */}
            {homeItem && (
              <ul className="space-y-1">{renderSidebarLink(homeItem)}</ul>
            )}

            {/* 구역 소제목: 교적 */}
            {registryItems.length > 0 && (
              <div>
                <p className={`px-3 mb-1.5 text-[12px] font-bold tracking-wider ${ZONE_STYLES.registry.label}`}>
                  교적
                </p>
                <ul className="space-y-1">
                  {registryItems.map(renderSidebarLink)}
                </ul>
              </div>
            )}

            {/* 구역 소제목: 재정 */}
            {financeItems.length > 0 && (
              <div>
                <p className={`px-3 mb-1.5 text-[12px] font-bold tracking-wider ${ZONE_STYLES.finance.label}`}>
                  재정
                </p>
                <ul className="space-y-1">
                  {financeItems.map(renderSidebarLink)}
                </ul>
              </div>
            )}
          </div>

          {/* 하단 고정: 교회 설정 */}
          {systemItems.length > 0 && (
            <div className="pt-4 mt-5 border-t border-slate-300">
              <ul className="space-y-1">{systemItems.map(renderSidebarLink)}</ul>
            </div>
          )}
        </nav>

        {/* Sidebar Footer: 계정 · 권한 미리보기 · 로그아웃 */}
        <div className="p-3 border-t border-slate-300 shrink-0" data-ro-ignore>
          <AccountFooter onReset={handleReset} />
          <ProgramInfoButton onClick={() => setIsProgramInfoOpen(true)} className="mt-1.5 -mb-1" />
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print lg:hidden sticky top-0 z-[45] pointer-events-auto bg-white/95 backdrop-blur border-b border-slate-300 px-4 h-14 flex items-center justify-between">
        <Link href="/" prefetch={false} className="flex items-center gap-2.5 min-w-0">
          <ChurchLogo className="w-8 h-8 rounded-lg shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-900 block leading-tight">
              {churchDisplayName}
            </span>
            <span className="text-[12px] text-slate-500 block leading-tight">
              {cloud.backgroundSync ? (
                <span className="text-slate-400 animate-pulse">동기화 중...</span>
              ) : (
                "교적 · 목회 · 재정"
              )}
            </span>
          </div>
        </Link>
        {/* 교적·재정 모드 전환 — 접근 가능한 구역 버튼만 표시 (전체 메뉴는 하단 바에서) */}
        {(canRegistry || canFinance) && (
          <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="교적·재정 모드 전환">
            {canRegistry && (
              <button
                type="button"
                onClick={() => chooseMobileMode("registry")}
                aria-pressed={mobileMode === "registry"}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  mobileMode === "registry"
                    ? "bg-teal-50 text-teal-700 border-teal-200"
                    : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <UsersRound
                  className={`w-4 h-4 ${
                    mobileMode === "registry" ? "text-teal-600" : "text-slate-400"
                  }`}
                />
                교적
              </button>
            )}
            {canFinance && (
              <button
                type="button"
                onClick={() => chooseMobileMode("finance")}
                aria-pressed={mobileMode === "finance"}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  mobileMode === "finance"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Wallet
                  className={`w-4 h-4 ${
                    mobileMode === "finance" ? "text-amber-600" : "text-slate-400"
                  }`}
                />
                재정
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="relative lg:z-0 min-w-0 w-full flex-1 overflow-x-clip lg:pl-64 pb-20 lg:pb-10 print:pl-0 print:pb-0 print:overflow-visible">
        <DemoNotice />
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 print:max-w-none print:px-0 print:py-0">
          <CloudSaveBanner />
          {access.isPreviewing && (
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900">
              <span className="inline-flex items-center gap-2">
                <Eye className="w-4 h-4" />
                권한 미리보기 중 · {tx(formatRoleCombo(roles))} 화면으로 보고 있습니다
              </span>
              <button
                type="button"
                onClick={() => {
                  auth.setPreview(null);
                  router.push("/");
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
              >
                담임목사 화면으로 돌아가기
              </button>
            </div>
          )}
          {access.isReadOnly && !access.isPreviewing && (
            <div className="no-print mb-4 inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-900">
              <Eye className="w-4 h-4" />
              열람 전용 계정입니다 · 조회와 출력만 가능하며 등록·수정·삭제는 차단됩니다
            </div>
          )}
          {isMultiRole && !pathWritable && pathAllowed && !access.isPreviewing && (
            <div className="no-print mb-4 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-900">
              <Eye className="w-4 h-4 shrink-0" />
              <span>이 화면은 열람 전용입니다</span>
              <span className="text-xs font-medium text-sky-800/80">
                ({tx(formatRoleCombo(roles))} ·{" "}
                {[
                  roles.includes("finance") ? "재정 메뉴" : null,
                  roles.includes("leader") ? tx("내 목장") : null,
                ]
                  .filter(Boolean)
                  .join("·")}
                에서만 입력·수정할 수 있습니다)
              </span>
            </div>
          )}
          {pathAllowed ? (
            <ReadOnlyGuard active={!pathWritable}>{children}</ReadOnlyGuard>
          ) : (
            <div className="py-16 text-center text-sm font-semibold text-slate-400">
              허용된 화면으로 이동 중입니다…
            </div>
          )}
        </div>
      </main>

      <WriteBlockedToast />
      <FinanceLockedToast />
      <StorageQuotaToast />

      {/* Mobile Bottom Tab Bar — 교적 모드 6칸 / 재정 모드 5칸 (마지막은 전체 메뉴) */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-[45] pointer-events-auto bg-white/95 backdrop-blur border-t border-slate-300 px-1 py-1.5 shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.08)]">
        <ul className={`grid gap-0.5 ${mobileTabGridClass}`}>
          {MOBILE_PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const zone = ZONE_STYLES[item.section];
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={false}
                  onClick={() => setIsMobileDrawerOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                    active ? zone.tab : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      active ? zone.iconActive : zone.icon
                    }`}
                  />
                  <span
                    className={`whitespace-nowrap text-[11px] leading-none ${
                      active ? "font-semibold" : "font-medium"
                    }`}
                  >
                    {tx(item.mobileLabel)}
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen((v) => !v)}
              aria-label="전체 메뉴 열기"
              className={`w-full flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                isMobileDrawerOpen || isSecondaryRouteActive
                  ? mobileMenuActiveClass.tab
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <span className="relative">
                <LayoutGrid
                  className={`w-5 h-5 shrink-0 ${
                    isMobileDrawerOpen || isSecondaryRouteActive
                      ? mobileMenuActiveClass.icon
                      : "text-slate-400"
                  }`}
                />
                {totalSettingsBadge > 0 && (
                  <span
                    aria-label={`미처리 알림 ${totalSettingsBadge}건`}
                    className={`absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                      pendingCount > 0 ? "bg-rose-500" : "bg-indigo-600"
                    }`}
                  />
                )}
              </span>
              <span
                className={`whitespace-nowrap text-[11px] leading-none ${
                  isMobileDrawerOpen || isSecondaryRouteActive
                    ? "font-semibold"
                    : "font-medium"
                }`}
              >
                메뉴
              </span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile Full Menu Bottom Sheet */}
      {isMobileDrawerOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/45 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          <div className="bg-white rounded-t-3xl border-t border-slate-300 shadow-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ChurchLogo className="w-8 h-8 rounded-xl" />
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {churchDisplayName} 전체 메뉴
                  </p>
                  <p className="text-xs text-slate-500">
                    교적 · 재정 · 설정 메뉴 바로가기
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {/* 메인 홈 */}
              {homeItem && (
              <div>
                <Link
                  href="/"
                  prefetch={false}
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl border text-sm font-bold ${
                    isActive("/")
                      ? ZONE_STYLES.home.tile
                      : "bg-slate-50/70 border-slate-200 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <House className="w-4 h-4 text-indigo-600" />
                    메인 홈
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
              </div>
              )}

              {/* 교적 구역 */}
              {registryItems.length > 0 && (
              <div className="space-y-1.5">
                <p className={`px-2 text-xs font-bold ${ZONE_STYLES.registry.label}`}>교적</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {registryItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    const zone = ZONE_STYLES[item.section];
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        onClick={() => setIsMobileDrawerOpen(false)}
                        className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-semibold ${
                          active
                            ? `${zone.tile} font-bold`
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? zone.iconActive : zone.icon
                          }`}
                        />
                        <span className="truncate">{tx(item.label)}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
              )}

              {/* 재정 구역 */}
              {financeItems.length > 0 && (
              <div className="space-y-1.5">
                <p className={`px-2 text-xs font-bold ${ZONE_STYLES.finance.label}`}>재정</p>
                {/* 교적 구역과 같은 2열 버튼 카드 (아이콘 + 메뉴명) */}
                <div className="grid grid-cols-2 gap-2.5">
                  {financeItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    const zone = ZONE_STYLES[item.section];
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        onClick={() => setIsMobileDrawerOpen(false)}
                        className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-semibold ${
                          active
                            ? `${zone.tile} font-bold`
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? zone.iconActive : zone.icon
                          }`}
                        />
                        <span className="truncate">{tx(item.label)}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
              )}

              {/* 하단 교회 설정 + 계정 */}
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                {systemItems.length > 0 && (
                <Link
                  href={settingsHref}
                  prefetch={false}
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl border text-sm font-semibold ${
                    isActive("/settings")
                      ? "bg-teal-50 border-teal-300 text-teal-800 font-bold"
                      : "bg-slate-50 border-slate-300 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-slate-600" />
                    교회 설정
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {pendingCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-rose-500 px-2 py-0.5 text-[11.5px] font-bold text-white whitespace-nowrap">
                        승인 대기 {pendingCount}명
                      </span>
                    )}
                    {yoramPendingCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-indigo-600 px-2 py-0.5 text-[11.5px] font-bold text-white whitespace-nowrap">
                        요람 {yoramPendingCount}건
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </span>
                </Link>
                )}
                <div data-ro-ignore>
                  <AccountFooter
                    onNavigate={() => setIsMobileDrawerOpen(false)}
                    onReset={() => {
                      setIsMobileDrawerOpen(false);
                      handleReset();
                    }}
                  />
                </div>
                <ProgramInfoButton
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    setIsProgramInfoOpen(true);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {isProgramInfoOpen && <ProgramInfoModal onClose={closeProgramInfo} />}
    </div>
  );
}
