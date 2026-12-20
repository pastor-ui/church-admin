import type React from "react";
import {
  House,
  UsersRound,
  CalendarCheck,
  HandHeart,
  ChartColumnIncreasing,
  Wallet,
  ChartPie,
  ReceiptText,
  Settings,
  Users,
} from "lucide-react";

/**
 * 좌측 메뉴 · 모바일 탭 · 페이지 상단 타이틀이 함께 쓰는 메뉴 정의
 *  - 메뉴 이름·아이콘·구역 색을 한 곳에서 관리해 사이드바와 페이지 제목이 항상 일치합니다.
 */
export type NavSection = "home" | "registry" | "finance" | "system";

export interface NavItem {
  href: string;
  label: string;
  /** 모바일 하단 탭 라벨 (360px 6칸에서도 한 줄 — 2~3자) */
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  section: NavSection;
}

export const NAV_ITEMS: NavItem[] = [
  // 상단 단독
  { href: "/", label: "메인 홈", mobileLabel: "홈", icon: House, section: "home" },
  // 교적 구역
  { href: "/attendance", label: "출석 체크", mobileLabel: "출석", icon: CalendarCheck, section: "registry" },
  // 목장 리더 겸직자 전용 (열람 전용·재정 담당자 + 목장 리더) — 담당 목장 출석 체크·1줄 보고
  { href: "/my-group", label: "내 목장 (리더)", mobileLabel: "목장", icon: Users, section: "registry" },
  { href: "/members", label: "교적 관리", mobileLabel: "교적", icon: UsersRound, section: "registry" },
  { href: "/pastoral", label: "심방 관리", mobileLabel: "심방", icon: HandHeart, section: "registry" },
  {
    href: "/attendance-reports",
    label: "출석 통계·보고서",
    mobileLabel: "보고서",
    icon: ChartColumnIncreasing,
    section: "registry",
  },
  // 재정 구역
  { href: "/finance", label: "재정 관리", mobileLabel: "재정", icon: Wallet, section: "finance" },
  {
    href: "/finance-reports",
    label: "재정 보고서",
    mobileLabel: "보고서",
    icon: ChartPie,
    section: "finance",
  },
  { href: "/tax-receipts", label: "기부금 영수증", mobileLabel: "기부금", icon: ReceiptText, section: "finance" },
  // 하단 고정
  { href: "/settings", label: "교회 설정", mobileLabel: "설정", icon: Settings, section: "system" },
];

/**
 * 구역별 색 — 메인 홈은 차분한 인디고(indigo), 교적은 청록(teal), 재정은 호박색(amber), 설정은 기본(회색·청록).
 * Tailwind 가 클래스를 찾을 수 있도록 전체 문자열로 적어 둡니다.
 */
export const ZONE_STYLES: Record<
  NavSection,
  {
    label: string; // 구역 소제목
    icon: string; // 평상시 아이콘
    iconActive: string; // 선택된 아이콘
    link: string; // 사이드바 선택 상태
    linkIdle: string; // 사이드바 평상시 상태
    tile: string; // 전체 메뉴 시트 선택 상태
    tab: string; // 하단 탭 선택 상태
    titleBadge: string; // 페이지 상단 타이틀 옆 아이콘 배지
  }
> = {
  home: {
    label: "text-indigo-600",
    icon: "text-indigo-600",
    iconActive: "text-indigo-600",
    // 선택 시 테두리가 생기므로 평상시에도 투명 테두리를 두어 글자 위치가 흔들리지 않게 함
    link: "bg-indigo-50/90 text-indigo-700 border border-indigo-200/80",
    linkIdle:
      "border border-transparent text-slate-700 hover:bg-indigo-50/50 hover:text-slate-900",
    tile: "bg-indigo-50/90 border-indigo-200 text-indigo-700",
    tab: "text-indigo-700 bg-indigo-50/80",
    titleBadge: "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200",
  },
  registry: {
    label: "text-teal-700",
    icon: "text-teal-700",
    iconActive: "text-teal-700",
    link: "bg-teal-50 text-teal-800 ring-1 ring-teal-200/80",
    linkIdle: "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
    tile: "bg-teal-50 border-teal-300 text-teal-800",
    tab: "text-teal-700 bg-teal-50/70",
    titleBadge: "bg-teal-50 text-teal-700 ring-1 ring-teal-200",
  },
  finance: {
    label: "text-amber-700",
    icon: "text-amber-700",
    iconActive: "text-amber-700",
    link: "bg-amber-50 text-amber-900 ring-1 ring-amber-300/80",
    linkIdle: "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
    tile: "bg-amber-50 border-amber-300 text-amber-900",
    tab: "text-amber-800 bg-amber-50/80",
    titleBadge: "bg-amber-50 text-amber-700 ring-1 ring-amber-300",
  },
  system: {
    label: "text-slate-400",
    icon: "text-slate-400",
    iconActive: "text-teal-700",
    link: "bg-teal-50 text-teal-800 ring-1 ring-teal-200/80",
    linkIdle: "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
    tile: "bg-teal-50 border-teal-300 text-teal-800",
    tab: "text-teal-700 bg-teal-50/70",
    titleBadge: "bg-slate-100 text-slate-600 ring-1 ring-slate-300",
  },
};

export function findNavItem(href: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => i.href === href);
}
