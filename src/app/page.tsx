"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckSquare,
  CalendarCheck,
  HandHeart,
  MessageSquareHeart,
  AlertTriangle,
  Users,
  ArrowRight,
  CalendarDays,
  Sparkles,
  PhoneCall,
  Cake,
  Flower2,
  UserPlus,
  Pin,
  MessageSquare,
  Copy,
  UserX,
  BellRing,
} from "lucide-react";
import {
  useChurchStore,
  getAfternoonDateSummary,
  getConsecutiveAbsences,
  getUpcomingBirthdays,
  getUpcomingMemorials,
  formatBirthdayMessage,
  buildBirthdaySmsHref,
  formatDateWithWeekday,
  formatShortDate,
  formatDotDate,
  isEligibleForAttendance,
} from "@/lib/mock-store";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { QuickVisitationModal, VISITATION_TYPES } from "@/modules/pastoral";
import { MemberAvatar } from "@/modules/members";
import {
  MemberNoteHostProvider,
  useInPageMemberNote,
} from "@/modules/members/components/MemberNoteHost";
import { DashboardCharts } from "@/components/DashboardCharts";
import { PageTitle } from "@/components/PageTitle";
import { LeaderReportsPanel } from "@/modules/attendance/components/LeaderReportsPanel";
import { canAccessPath } from "@/modules/auth/permissions";
import { useAuth } from "@/modules/auth/AuthProvider";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import { secondaryServiceSessions } from "@/modules/attendance/types";
import { countVisitors } from "@/modules/attendance/visitors";
import {
  YoramPrayerModal,
  YoramProfileRequestModal,
  useYoramNotifications,
} from "@/modules/yoram";
import { formatMemberRole } from "@/modules/members/roles";

/** 메인 홈 상단 요약 카드 클릭 효과 (권한이 있어 이동 가능한 카드에만 적용) */
const KPI_CARD_CLICKABLE =
  "cursor-pointer hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400";

/**
 * 요약 카드 래퍼 — 접근 가능한 경로면 Link(카드 전체 클릭 이동), 권한이 없으면 이동 없는 div.
 * 카드 안에 버튼을 넣게 되면 그 버튼 onClick에서 e.preventDefault()·e.stopPropagation()으로 이동과 분리할 것.
 */
function KpiCardShell({
  href,
  allowed,
  className,
  ariaLabel,
  children,
}: {
  href: string;
  allowed: boolean;
  className: string;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  if (!allowed) {
    return <div className={`${className} transition-all duration-200`}>{children}</div>;
  }
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={`group ${className} ${KPI_CARD_CLICKABLE}`}
    >
      {children}
    </Link>
  );
}

/** 메인 홈 — 성도 이름·[목회 노트] 클릭 시 교적 관리로 이동하지 않고 이 화면 위에 목회 노트를 엶 */
export default function DashboardPage() {
  return (
    <MemberNoteHostProvider>
      <DashboardContent />
    </MemberNoteHostProvider>
  );
}

function DashboardContent() {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const {
    members,
    cellGroups,
    visitations,
    programs,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    settings,
    access,
  } = useChurchStore();

  // 요약 카드 이동 경로 (권한 없는 화면은 클릭 이동 차단)
  const KPI_LINKS = {
    morning: "/attendance?tab=morning",
    afternoon: "/attendance?tab=afternoon",
    absence: "/attendance-reports?tab=analytics&focus=absence",
    newcomer: "/members?filter=newcomer",
  } as const;
  // 담임목사(미리보기 아님): 승인 대기 계정 수 — 권한 지정 시 실시간 갱신(AuthProvider)
  const { pendingCount } = useAuth();
  const pendingApprovals = access.isAdmin && !access.isPreviewing ? pendingCount : 0;
  // 담임목사(미리보기 아님): 모바일 요람 실시간 기도요청 · 정보 수정요청 알림
  const {
    prayers: yoramPrayers,
    unreadPastorPrayers,
    profileRequests: yoramProfileRequests,
    pendingProfileRequests,
    markPrayerRead,
    reviewProfileRequest,
  } = useYoramNotifications();
  const [prayerModalOpen, setPrayerModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const canOpen = (href: string) =>
    !access.isLeaderOnly && canAccessPath(access.roles, href.split("?")[0]);

  // 제자리 목회 노트 (심방 관리·출석 통계와 같은 MemberDetailDrawer 재사용) — 닫으면 보던 탭·스크롤 그대로
  const noteHost = useInPageMemberNote();
  const openNote = (memberId: string) => noteHost?.openMemberNote(memberId);

  const [quickVisitOpen, setQuickVisitOpen] = useState(false);
  const [quickVisitMemberId, setQuickVisitMemberId] = useState<
    string | undefined
  >(undefined);
  const [absenceTab, setAbsenceTab] = useState<"attention" | "longTerm">(
    "attention"
  );
  const [careTab, setCareTab] = useState<"birthdays" | "memorials">(
    "birthdays"
  );
  const [visitationTab, setVisitationTab] = useState<"pinned" | "recent">(
    "pinned"
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // 활동 재적 성도 (출석 + 새가족 진행중)
  const activeMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === "출석" ||
          (m.status === "새가족" && m.newcomerStage !== "보류·중단")
      ),
    [members]
  );

  const eligibleIds = useMemo(
    () =>
      new Set(
        members
          .filter((m) => isEligibleForAttendance(m.status))
          .map((m) => m.id)
      ),
    [members]
  );

  const sortedMorning = useMemo(
    () =>
      // 새 주일에 아직 체크한 사람이 없으면 지난 주일을 그대로 보여줌
      sundayMorningAttendance
        .filter((r) => r.memberIds.length > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [sundayMorningAttendance]
  );
  const latestMorning = sortedMorning[0];
  const prevMorning = sortedMorning[1];

  // 출석 인원 = 성도 + 방문자, 출석률은 성도만으로 계산
  const morningMemberCount = (latestMorning?.memberIds ?? []).filter((id) =>
    eligibleIds.has(id)
  ).length;
  const morningVisitorCount = latestMorning
    ? countVisitors(attendanceVisitors, latestMorning.date, "morning")
    : 0;
  const morningCount = morningMemberCount + morningVisitorCount;
  const prevMorningCount = prevMorning
    ? prevMorning.memberIds.filter((id) => eligibleIds.has(id)).length +
      countVisitors(attendanceVisitors, prevMorning.date, "morning")
    : 0;
  const morningDiff = morningCount - prevMorningCount;
  const morningRate =
    activeMembers.length > 0
      ? Math.round((morningMemberCount / activeMembers.length) * 100)
      : 0;

  // 성도 ID 중복 제거 기준 오후예배·양육과정 통합 집계 (최근 주일 출석 추이 그래프와 100% 일치)
  const latestAfternoonTargetDate = useMemo(() => {
    if (latestMorning?.date) return latestMorning.date;
    const latestSess = [...secondaryServiceSessions(afternoonSessions)]
      .filter((s) => s.memberIds.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return latestSess?.date ?? "";
  }, [latestMorning, afternoonSessions]);

  const latestAfternoonSummary = useMemo(
    () =>
      latestAfternoonTargetDate
        ? getAfternoonDateSummary(
            latestAfternoonTargetDate,
            afternoonSessions,
            programs,
            eligibleIds,
            tx,
            countVisitors(attendanceVisitors, latestAfternoonTargetDate, "afternoon")
          )
        : {
            count: 0,
            visitorCount: 0,
            memberIds: [],
            mode: "none" as const,
            label: "기록 없음",
            shortLabel: "기록 없음",
          },
    [latestAfternoonTargetDate, afternoonSessions, attendanceVisitors, programs, eligibleIds, tx]
  );

  const afternoonCount = latestAfternoonSummary.count;
  const latestAfternoonLabel = latestAfternoonSummary.label;
  const latestAfternoonOff = latestAfternoonSummary.mode === "off";

  const activeAbsenceAlerts = useMemo(
    () =>
      getConsecutiveAbsences(members, sundayMorningAttendance, 2, {
        includeAbsentees: false,
      }),
    [members, sundayMorningAttendance]
  );

  // 장결자 단독 리스트 (결석 주의 성도와 섞지 않고 장결자 상태만 표시)
  const longTermAbsentees = useMemo(() => {
    const sortedRecords = [...sundayMorningAttendance].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    return members
      .filter((m) => m.status === "장결자")
      .map((member) => {
        const lastRec = sortedRecords.find((r) =>
          r.memberIds.includes(member.id)
        );
        return {
          member,
          lastAttendedDate: lastRec?.date ?? null,
        };
      })
      .sort((a, b) => a.member.name.localeCompare(b.member.name, "ko"));
  }, [members, sundayMorningAttendance]);

  const upcomingBirthdays = useMemo(
    () => getUpcomingBirthdays(members, 14),
    [members]
  );

  // 소천일 기준 3년 이내(1~3주기)만 표시 (4주기 이상 자동 제외)
  const upcomingMemorials = useMemo(
    () => getUpcomingMemorials(members, 30, 3),
    [members]
  );

  const pinnedVisitations = useMemo(() => {
    return [...visitations]
      .filter((v) => v.pinned)
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
      });
  }, [visitations]);

  const recentVisitations = useMemo(() => {
    return [...visitations]
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 6);
  }, [visitations]);

  const effectiveVisitationTab =
    visitationTab === "pinned" && pinnedVisitations.length === 0
      ? "recent"
      : visitationTab;
  const displayedVisitations =
    effectiveVisitationTab === "pinned" ? pinnedVisitations : recentVisitations;

  const openQuickVisit = (memberId?: string) => {
    setQuickVisitMemberId(memberId);
    setQuickVisitOpen(true);
  };

  const handleVisitSaved = (memberId: string) => {
    const member = members.find((m) => m.id === memberId);
    showToast(`${member?.name ?? "성도"}님의 심방 기록이 저장되었습니다.`);
  };

  const handleCopyBirthdayKakao = async (
    member: Pick<(typeof members)[number], "name" | "role">
  ) => {
    const text = formatBirthdayMessage(
      settings.birthdayMessageTemplate,
      member,
      settings.shortName
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      showToast("축하 문구가 복사되었습니다. 카톡에 붙여넣기 하세요");
    } catch {
      showToast("문구 복사에 실패했습니다. 다시 시도해 주세요.");
    }
  };

  const newcomerSummary = useMemo(() => {
    const newcomers = members.filter((m) => m.status === "새가족");
    const activeCount = newcomers.filter(
      (m) => m.newcomerStage !== "보류·중단"
    ).length;
    const pausedCount = newcomers.filter(
      (m) => m.newcomerStage === "보류·중단"
    ).length;
    return { total: newcomers.length, activeCount, pausedCount };
  }, [members]);

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium shadow-lg flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* Top Header + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <PageTitle
          href="/"
          titleAside={
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] leading-normal tracking-normal whitespace-nowrap">
              <CalendarDays className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span className="text-xs font-medium text-slate-500">기준 주일</span>
              <span className="w-px h-3 bg-slate-200" aria-hidden />
              <span className="text-xs font-semibold text-slate-800 tabular-nums">
                {latestMorning
                  ? formatDateWithWeekday(latestMorning.date)
                  : "기록 없음"}
              </span>
            </span>
          }
          subtitle={`${settings.shortName} 주일 출석, 재정 흐름, 생일·추모일 및 결석 성도 돌봄 현황을 한눈에 살펴보세요.`}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/attendance"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors shadow-sm"
          >
            <CalendarCheck className="w-4 h-4" />
            출석 체크 바로가기
          </Link>
          <Link
            href="/pastoral"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 hover:border-teal-300 transition-colors shadow-2xs"
          >
            <HandHeart className="w-4 h-4 text-teal-700" />
            심방 관리 바로가기
          </Link>
        </div>
      </div>

      {/* 담임목사: 새 계정 사용 신청(승인 대기) · 요람 실시간 알림 — 0건이면 숨김 */}
      {(pendingApprovals > 0 ||
        unreadPastorPrayers.length > 0 ||
        pendingProfileRequests.length > 0) && (
        <div className="no-print space-y-2.5">
          {pendingApprovals > 0 && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-amber-300/90 bg-amber-50 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <p className="flex items-center gap-2.5 text-sm font-semibold text-amber-950 break-keep">
                <span className="relative flex w-8 h-8 shrink-0 items-center justify-center rounded-xl bg-white text-amber-600 ring-1 ring-amber-200">
                  <BellRing className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-amber-50" />
                </span>
                새 계정 사용 신청(승인 대기) {pendingApprovals}명이 있습니다
              </p>
              <Link
                href="/settings?tab=users"
                className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold whitespace-nowrap transition-colors shadow-sm"
              >
                권한 지정하기
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {unreadPastorPrayers.length > 0 && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <p className="flex items-center gap-2.5 text-sm font-semibold text-indigo-950 break-keep">
                <span className="relative flex w-8 h-8 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 ring-1 ring-indigo-200">
                  <HandHeart className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-indigo-600 ring-2 ring-indigo-50" />
                </span>
                🙏 새 기도요청 {unreadPastorPrayers.length}건이 도착했습니다
              </p>
              <button
                type="button"
                onClick={() => setPrayerModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold whitespace-nowrap transition-colors shadow-sm"
              >
                기도요청 확인하기
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {pendingProfileRequests.length > 0 && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-teal-200 bg-teal-50/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <p className="flex items-center gap-2.5 text-sm font-semibold text-teal-950 break-keep">
                <span className="relative flex w-8 h-8 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-teal-200">
                  <MessageSquareHeart className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-teal-600 ring-2 ring-teal-50" />
                </span>
                ✏️ 요람 정보 수정요청 {pendingProfileRequests.length}건이 있습니다
              </p>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold whitespace-nowrap transition-colors shadow-sm"
              >
                비교 · 승인하기
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Summary KPI Cards — 테두리 없이 카드별 차분한 파스텔 면 채움 (청록·하늘·로즈·앰버)
          모바일 2열 2줄(한 화면에 4개 지표), PC(xl ≥1280px) 4열 — 1024~1279px는 사이드바 때문에 4열이면 제목이 3줄로 꺾여 기존대로 2열. 카드 안은 세로 flex + 하단 설명 mt-auto로 같은 줄 높이 균형 */}
      <div
        className={`grid grid-cols-2 gap-2.5 sm:gap-3 xl:gap-4 ${
          secondaryOn
            ? "xl:grid-cols-4"
            : "xl:grid-cols-3 max-xl:[&>*:first-child]:col-span-2"
        }`}
      >
        {/* Card 1: Sunday Morning → 출석 체크(주일 오전예배 탭) */}
        <KpiCardShell
          href={KPI_LINKS.morning}
          allowed={canOpen(KPI_LINKS.morning)}
          ariaLabel="주일 오전예배 출석 체크로 이동"
          className="min-w-0 flex flex-col gap-2 sm:gap-3 rounded-2xl border-0 p-3.5 sm:p-5 shadow-sm bg-teal-100/50"
        >
          <div className="flex items-start sm:items-center justify-between gap-1.5 sm:gap-2">
            <span className="min-w-0 text-[13px] sm:text-[15px] leading-snug font-bold tracking-tight text-teal-950">
              <span className="hidden sm:inline">이번 주 </span>주일 오전 출석
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-white/90 text-teal-700 flex items-center justify-center">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-bold leading-tight text-slate-900 tabular-nums whitespace-nowrap">
              {morningCount}명
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-teal-900/75 tabular-nums">
              {morningVisitorCount > 0 && `방문 ${morningVisitorCount}명 포함 `}/ 활동{" "}
              {activeMembers.length}명 ({morningRate}%)
            </span>
          </div>
          <div className="mt-auto space-y-1.5">
            <div className="w-full h-1.5 rounded-full bg-white/75 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-600 transition-all"
                style={{ width: `${Math.min(100, morningRate)}%` }}
              />
            </div>
            <p className="text-[11px] sm:text-xs leading-snug text-slate-700 tabular-nums">
              지난주({prevMorningCount}명) 대비{" "}
              <span
                className={`font-bold ${
                  morningDiff >= 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {morningDiff > 0
                  ? `+${morningDiff}명`
                  : morningDiff === 0
                  ? "동일"
                  : `${morningDiff}명`}
              </span>
            </p>
          </div>
        </KpiCardShell>

        {/* Card 2: Sunday Afternoon → 출석 체크(오후예배 · 양육 과정 탭) */}
        {secondaryOn && (
          <KpiCardShell
            href={KPI_LINKS.afternoon}
            allowed={canOpen(KPI_LINKS.afternoon)}
            ariaLabel={
              separate
                ? tx("오후예배 출석 체크로 이동")
                : tx("오후예배 · 양육 과정 출석 체크로 이동")
            }
            className="min-w-0 flex flex-col gap-2 sm:gap-3 rounded-2xl border-0 p-3.5 sm:p-5 shadow-sm bg-sky-100/55"
          >
            <div className="flex items-start sm:items-center justify-between gap-1.5 sm:gap-2">
              <span className="min-w-0 text-[13px] sm:text-[15px] leading-snug font-bold tracking-tight text-sky-950">
                <span className="hidden sm:inline">이번 주 </span>{separate ? tx("오후예배") : tx("오후예배 · 과정")}
              </span>
              <div className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-white/90 text-sky-700 flex items-center justify-center">
                <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2 gap-y-0.5">
              {latestAfternoonOff ? (
                <span className="text-xl leading-[1.875rem] sm:text-2xl sm:leading-[2.35rem] font-bold text-slate-900 whitespace-nowrap">
                  {latestAfternoonSummary.shortLabel}
                </span>
              ) : (
                <>
                  <span className="text-2xl sm:text-3xl font-bold leading-tight text-slate-900 tabular-nums whitespace-nowrap">
                    {afternoonCount}명
                  </span>
                  <span className="text-[11px] sm:text-xs font-medium text-sky-900/75">
                    참여
                    {latestAfternoonSummary.visitorCount > 0 &&
                      ` (방문 ${latestAfternoonSummary.visitorCount}명 포함)`}
                  </span>
                </>
              )}
            </div>
            <p
              title={latestAfternoonLabel}
              className="mt-auto text-[11px] sm:text-xs leading-snug text-slate-700 font-medium truncate"
            >
              {latestAfternoonLabel}
            </p>
          </KpiCardShell>
        )}

        {/* Card 3: Consecutive Absence Alert — 0명이어도 로즈 톤 유지 → 출석 통계·보고서 연속 결석 주의 구역 */}
        <KpiCardShell
          href={KPI_LINKS.absence}
          allowed={canOpen(KPI_LINKS.absence)}
          ariaLabel="출석 통계·보고서의 연속 결석 주의 구역으로 이동"
          className="min-w-0 flex flex-col gap-2 sm:gap-3 rounded-2xl border-0 p-3.5 sm:p-5 shadow-sm bg-rose-100/50"
        >
          <div className="flex items-start sm:items-center justify-between gap-1.5 sm:gap-2">
            <span className="min-w-0 text-[13px] sm:text-[15px] leading-snug font-bold tracking-tight text-rose-950">
              <span className="hidden sm:inline">2~3주 </span>연속 결석 주의
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-white/90 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-bold leading-tight text-slate-900 tabular-nums whitespace-nowrap">
              {activeAbsenceAlerts.length}명
            </span>
            <span className="text-[11px] sm:text-xs font-medium text-rose-900/75">
              현역 돌봄 대상
            </span>
          </div>
          <p className="mt-auto text-[11px] sm:text-xs leading-snug text-slate-700 line-clamp-2 sm:line-clamp-none">
            {/* 모바일 2열 카드에서는 짧은 문구 */}
            <span className="sm:hidden">
              {activeAbsenceAlerts.length > 0
                ? "2주 이상 결석 (장결자 제외)"
                : "연속 결석 성도가 없습니다."}
            </span>
            <span className="hidden sm:inline">
              {activeAbsenceAlerts.length > 0
                ? "출석·새가족 중 2주 이상 결석 성도 (장결자 제외)"
                : "현재 현역 연속 결석 주의 성도가 없습니다."}
            </span>
          </p>
        </KpiCardShell>

        {/* Card 4: 새가족 정착 현황 — 출석 체크 새가족팀과 같은 앰버 계열 → 교적 관리(새가족 필터) */}
        <KpiCardShell
          href={KPI_LINKS.newcomer}
          allowed={canOpen(KPI_LINKS.newcomer)}
          ariaLabel="교적 관리 새가족 목록으로 이동"
          className="min-w-0 flex flex-col gap-2 sm:gap-3 rounded-2xl border-0 p-3.5 sm:p-5 shadow-sm bg-amber-100/55"
        >
          <div className="flex items-start sm:items-center justify-between gap-1.5 sm:gap-2">
            <span className="min-w-0 text-[13px] sm:text-[15px] leading-snug font-bold tracking-tight text-amber-950">
              새가족 정착 현황
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded-lg sm:rounded-xl bg-white/90 text-amber-700 flex items-center justify-center">
              <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 sm:gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-bold leading-tight text-slate-900 tabular-nums whitespace-nowrap">
              {newcomerSummary.total}명
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-amber-900">
              등록 새가족
            </span>
          </div>
          <div className="mt-auto flex items-center justify-between gap-1 text-[11px] sm:text-xs leading-snug">
            <span className="min-w-0 text-slate-700 font-medium tabular-nums">
              진행중{" "}
              <strong className="text-teal-800">
                {newcomerSummary.activeCount}명
              </strong>{" "}
              · 보류{" "}
              <strong className="text-amber-900">
                {newcomerSummary.pausedCount}명
              </strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0 text-amber-700/60 group-hover:text-amber-800 transition-colors" />
          </div>
        </KpiCardShell>
      </div>

      {/* 2열 통계 그래프 & 교회 재정 영역 */}
      <DashboardCharts />

      {/* 목장 리더 보고 (최근 주일 결석 사유 · 기도제목) */}
      <LeaderReportsPanel />

      {/* 하단 2열 돌봄 영역: 왼쪽 [이번 주 생일 (N) | 소천 기일 (N)] + 오른쪽 [결석 주의 (N) | 장결자 (N)] — items-stretch + 행 높이 통일 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* 왼쪽 (6 cols): [이번 주 생일 (N) | 소천 기일 (N)] 통합 전환 카드 */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2.5 min-h-[60px] shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-300">
              {/* 이번 주 생일 (N) 단추 */}
              <button
                type="button"
                onClick={() => setCareTab("birthdays")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  careTab === "birthdays"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Cake className="w-3.5 h-3.5 text-rose-500" />
                <span>이번 주 생일</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[12px] font-extrabold tabular-nums ${
                    upcomingBirthdays.length > 0
                      ? "bg-rose-100 text-rose-700"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {upcomingBirthdays.length}
                </span>
              </button>

              {/* 소천 기일 (N) 단추 — 0이면 차분한 회색, 1 이상이면 눈에 띄는 보라 포인트 배지 상시 표시 */}
              <button
                type="button"
                onClick={() => setCareTab("memorials")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  careTab === "memorials"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Flower2
                  className={`w-3.5 h-3.5 ${
                    upcomingMemorials.length > 0
                      ? "text-violet-600"
                      : "text-slate-400"
                  }`}
                />
                <span>소천 기일</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[12px] font-extrabold tabular-nums ${
                    upcomingMemorials.length > 0
                      ? "bg-violet-600 text-white shadow-2xs"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {upcomingMemorials.length}
                </span>
              </button>
            </div>

            <span className="text-xs text-slate-400">
              {careTab === "birthdays"
                ? "양력 2주 이내"
                : "30일 이내 · 3주기까지"}
            </span>
          </div>

          {careTab === "birthdays" ? (
            <div className="divide-y divide-slate-200">
              {upcomingBirthdays.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">
                  2주 이내 예정된 양력 생일 성도가 없습니다.
                </p>
              ) : (
                upcomingBirthdays.map(
                  ({ member, daysUntil, month, day, weekdayLabel, age }) => {
                    const group = cellGroups.find(
                      (g) => g.id === member.cellGroupId
                    );
                    const dateStr = `${String(month).padStart(2, "0")}.${String(
                      day
                    ).padStart(2, "0")}`;
                    const birthdayMsg = formatBirthdayMessage(
                      settings.birthdayMessageTemplate,
                      member,
                      settings.shortName
                    );
                    const smsHref = member.phone
                      ? buildBirthdaySmsHref(member.phone, birthdayMsg)
                      : "";

                    return (
                      <div
                        key={member.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-5 py-3 min-h-[76px] hover:bg-rose-50/30 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openNote(member.id)}
                          title="목회 노트 열기"
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <MemberAvatar member={member} size="sm" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900 hover:text-teal-800">
                                {member.name}
                              </span>
                              <span className="text-xs text-slate-500">
                                {formatMemberRole(member)}
                              </span>
                              <span className="text-[12px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                {member.status === "새가족"
                                  ? "새가족"
                                  : group?.name ?? "장결자"}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                                  daysUntil === 0
                                    ? "bg-rose-600 text-white"
                                    : daysUntil <= 3
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {daysUntil === 0
                                  ? "오늘 생일!"
                                  : `D-${daysUntil}`}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-slate-600 mt-0.5 tabular-nums">
                              {dateStr} ({weekdayLabel})
                              {age !== null ? ` · 만 ${age}세` : ""}
                            </p>
                          </div>
                        </button>

                        {/* 원클릭 문자 · 카톡 복사 버튼 */}
                        <div className="flex items-center gap-1.5 shrink-0 pl-11 sm:pl-0">
                          {smsHref ? (
                            <a
                              href={smsHref}
                              title="생일 축하 문자 앱 열기"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              문자
                            </a>
                          ) : (
                            <span
                              title="등록된 연락처가 없습니다"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 border border-slate-200 text-xs font-semibold cursor-not-allowed"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              문자
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyBirthdayKakao(member)}
                            title="맞춤 생일 축하 문구를 복사해 카톡에 붙여넣기"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            카톡 복사
                          </button>
                        </div>
                      </div>
                    );
                  }
                )
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {upcomingMemorials.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">
                  30일 이내 다가오는 소천 기일(3주기 이내)이 없습니다.
                </p>
              ) : (
                upcomingMemorials.map(
                  ({
                    member,
                    daysUntil,
                    month,
                    day,
                    anniversaryYear,
                    survivingFamily,
                  }) => (
                    <div
                      key={member.id}
                      className="px-5 py-3 min-h-[76px] hover:bg-violet-50/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openNote(member.id)}
                            className="text-sm font-bold text-slate-900 hover:text-violet-700 text-left"
                          >
                            故 {member.name} {member.role}
                          </button>
                          <span className="text-[12px] font-bold px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 border border-violet-200 tabular-nums">
                            {anniversaryYear}주기
                          </span>
                          <span className="text-xs font-semibold text-slate-600 tabular-nums">
                            {month}월 {day}일 (
                            {daysUntil === 0 ? "오늘" : `D-${daysUntil}`})
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          소천일: {formatDotDate(member.deceasedDate ?? "")} ·
                          유가족:{" "}
                          {survivingFamily.length > 0 ? (
                            <span className="font-semibold text-slate-700">
                              {survivingFamily.map((f) => f.name).join(", ")}
                            </span>
                          ) : (
                            "연동 가족 없음"
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {survivingFamily[0] && (
                          <button
                            type="button"
                            onClick={() => openNote(survivingFamily[0].id)}
                            className="px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-semibold transition-colors"
                          >
                            유가족 보기
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openNote(member.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors"
                        >
                          추모 기록
                        </button>
                      </div>
                    </div>
                  )
                )
              )}
            </div>
          )}
        </section>

        {/* 오른쪽 (6 cols): [결석 주의 (N) | 장결자 (N)] 단독 전환 카드 */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2.5 min-h-[60px] shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-300">
              <button
                type="button"
                onClick={() => setAbsenceTab("attention")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  absenceTab === "attention"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>결석 주의</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[12px] font-extrabold tabular-nums ${
                    activeAbsenceAlerts.length > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {activeAbsenceAlerts.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAbsenceTab("longTerm")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  absenceTab === "longTerm"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <UserX className="w-3.5 h-3.5 text-slate-500" />
                <span>장결자</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[12px] font-extrabold tabular-nums ${
                    longTermAbsentees.length > 0
                      ? "bg-slate-700 text-white"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {longTermAbsentees.length}
                </span>
              </button>
            </div>

            <span className="text-xs text-slate-400">
              {absenceTab === "attention"
                ? "현역 2주 이상 연속 결석"
                : "장결자 단독 관리"}
            </span>
          </div>

          {absenceTab === "attention" ? (
            <div className="divide-y divide-slate-200 flex-1">
              {activeAbsenceAlerts.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  모든 현역 성도님이 최근 주일에 잘 출석하고 계십니다.
                </div>
              ) : (
                activeAbsenceAlerts.map(
                  ({ member, consecutiveWeeks, lastAttendedDate }) => {
                    const group = cellGroups.find(
                      (g) =>
                        g.id === (member.cellGroupId || member.previousGroupId)
                    );
                    const groupStyle = getSafeCellGroupStyle(group?.color);

                    return (
                      <div
                        key={member.id}
                        className="px-5 py-3 min-h-[76px] hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900">
                              {member.name}
                            </span>
                            <span className="text-xs text-slate-500">
                              {formatMemberRole(member)}
                            </span>
                            {group && (
                              <span
                                className={`text-[12px] font-semibold px-2 py-0.5 rounded-md border ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                              >
                                {group.name}
                              </span>
                            )}
                            <span
                              className={`text-[12px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                                consecutiveWeeks >= 3
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {consecutiveWeeks}주 연속 결석
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                            <span className="truncate text-slate-600">
                              {member.pastoralNote ||
                                "등록된 목회 노트가 없습니다."}
                            </span>
                            <span className="text-slate-300 shrink-0">·</span>
                            <span className="text-[12px] text-slate-400 shrink-0 tabular-nums">
                              마지막{" "}
                              {lastAttendedDate
                                ? formatShortDate(lastAttendedDate)
                                : "기록없음"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openQuickVisit(member.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition-colors"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            심방 입력
                          </button>
                          <button
                            type="button"
                            onClick={() => openNote(member.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors"
                          >
                            목회 노트
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }
                )
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 flex-1">
              {longTermAbsentees.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  등록된 장결자 성도가 없습니다.
                </div>
              ) : (
                longTermAbsentees.map(({ member, lastAttendedDate }) => {
                  const prevGroup = cellGroups.find(
                    (g) => g.id === member.previousGroupId
                  );
                  return (
                    <div
                      key={member.id}
                      className="px-5 py-3 min-h-[76px] hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => openNote(member.id)}
                        title="목회 노트 열기"
                        className="space-y-1 min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 hover:text-teal-800">
                            {member.name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {formatMemberRole(member)}
                          </span>
                          <span className="text-[12px] font-semibold px-2 py-0.5 rounded-md border bg-amber-50 text-amber-800 border-amber-200">
                            장결자
                          </span>
                          {prevGroup && (
                            <span className="text-[12px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              기존 {prevGroup.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                          <span className="truncate text-slate-600">
                            {member.pastoralNote ||
                              "등록된 목회 노트가 없습니다."}
                          </span>
                          <span className="text-slate-300 shrink-0">·</span>
                          <span className="text-[12px] text-slate-400 shrink-0 tabular-nums">
                            마지막{" "}
                            {lastAttendedDate
                              ? formatShortDate(lastAttendedDate)
                              : "기록없음"}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openQuickVisit(member.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition-colors"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          심방 입력
                        </button>
                        <button
                          type="button"
                          onClick={() => openNote(member.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors"
                        >
                          목회 노트
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Card: 📌 기억 핀 고정 돌봄 메모 | 최근 심방 기록 전환 카드 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/80 border border-slate-300">
            <button
              type="button"
              onClick={() => setVisitationTab("pinned")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                effectiveVisitationTab === "pinned"
                  ? "bg-white text-amber-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Pin
                className={`w-3.5 h-3.5 ${
                  pinnedVisitations.length > 0
                    ? "text-amber-600 fill-amber-500"
                    : "text-slate-400"
                }`}
              />
              기억 핀 고정
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                  pinnedVisitations.length > 0
                    ? "bg-amber-100 text-amber-900 font-extrabold"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {pinnedVisitations.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setVisitationTab("recent")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                effectiveVisitationTab === "recent"
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquareHeart className="w-3.5 h-3.5 text-teal-600" />
              최근 심방 기록
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">
                {recentVisitations.length}
              </span>
            </button>
          </div>

          <Link
            href="/pastoral"
            className="text-xs font-bold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
          >
            심방 관리 전체 보기
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-slate-200">
          {displayedVisitations.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              표시할 심방 기록이 없습니다.
            </div>
          ) : (
            displayedVisitations.map((v) => {
              const member = members.find((m) => m.id === v.memberId);
              const typeMeta =
                VISITATION_TYPES.find((t) => t.type === v.type) ??
                VISITATION_TYPES[4];
              return (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => openNote(v.memberId)}
                  title="목회 노트 열기"
                  className={`w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 transition-colors ${
                    effectiveVisitationTab === "pinned"
                      ? "bg-amber-50/25 hover:bg-amber-50/60"
                      : "hover:bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span
                      className={`text-[12px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${typeMeta.badgeClass}`}
                    >
                      {typeMeta.label}
                    </span>
                    <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                      {v.pinned && (
                        <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0 fill-amber-500" />
                      )}
                      <span className="text-sm font-bold text-slate-800 mr-1">
                        {member?.status === "소천"
                          ? `故 ${member.name}`
                          : member?.name ?? "성도"}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-600">
                        {v.memo}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 font-medium shrink-0 pl-10 sm:pl-0 tabular-nums">
                    {formatDotDate(v.date)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      <QuickVisitationModal
        isOpen={quickVisitOpen}
        defaultMemberId={quickVisitMemberId}
        onClose={() => setQuickVisitOpen(false)}
        onSuccess={handleVisitSaved}
      />

      <YoramPrayerModal
        open={prayerModalOpen}
        onClose={() => setPrayerModalOpen(false)}
        prayers={yoramPrayers}
        onMarkRead={(id) => markPrayerRead(id, "pastor")}
      />

      <YoramProfileRequestModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        requests={yoramProfileRequests}
        onReview={reviewProfileRequest}
        onApprovedToast={showToast}
      />
    </div>
  );
}
