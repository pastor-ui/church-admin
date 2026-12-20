"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  X,
  Phone,
  MessageSquare,
  Copy,
  Check,
  Pencil,
  Users,
  Award,
  Plus,
  RotateCcw,
  Sparkles,
  UserMinus,
  History,
  Camera,
  Eye,
  EyeOff,
  CalendarCheck2,
  Wallet,
  FileText,
  ZoomIn,
  Printer,
  Search,
  GitBranch,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "@/modules/auth/AuthProvider";
import { FamilyTreeView } from "./FamilyTreeView";
import { FAITH_BADGE_STYLES, FAITH_DOT_STYLES, externalFamilyLabel } from "./ExternalFamilyEditor";
import { getMapSearchAddress } from "../address";
import {
  STATUS_BADGE_STYLES,
  getMemberStatusLabel,
  getMemberTreeFaith,
  type Member,
} from "../types";
import {
  getSafeCellGroupStyle,
  isNewcomerTeamGroup,
} from "@/modules/groups";
import { PastoralNoteCard, VisitationTimeline } from "@/modules/pastoral";
import { MemberProgramProgress } from "@/modules/programs";
import {
  afternoonOffNote,
  getAfternoonOffMap,
  secondaryServiceSessions,
} from "@/modules/attendance/types";
import {
  formatDotDate,
  formatKRW,
  formatNewcomerWeekLabel,
  formatShortDate,
  getNewcomerWeekCount,
  useChurchStore,
} from "@/lib/mock-store";
import { resizeMemberPhotoToDataUrl } from "@/lib/image-utils";
import { MemberAvatar } from "./MemberAvatar";
import { MemberPhotoLightbox } from "./MemberPhotoLightbox";
import { MemberCardPrintModal } from "./MemberCardPrintModal";
import { maskResidentId } from "../resident-id";
import { getMemberAgeLabel } from "../age";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

interface MemberDetailDrawerProps {
  member: Member | null;
  onClose: () => void;
  onEdit: (member: Member) => void;
  onSelectMember: (memberId: string) => void;
}

type DrawerTab = "pastoral" | "tree" | "attendance" | "offerings";

/** 목회노트 히스토리 단계 (window.history.state 안에 Next.js 상태와 함께 보관) */
const DRAWER_HISTORY_KEY = "__memberDrawer";
interface DrawerHistoryEntry {
  id: string;
  tab: DrawerTab;
  prevId?: string;
  depth: number;
}
const DRAWER_TABS: DrawerTab[] = ["pastoral", "tree", "attendance", "offerings"];
function readDrawerEntry(state: unknown): DrawerHistoryEntry | null {
  if (!state || typeof state !== "object") return null;
  const raw = (state as Record<string, unknown>)[DRAWER_HISTORY_KEY];
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<DrawerHistoryEntry>;
  if (typeof e.id !== "string" || typeof e.depth !== "number") return null;
  return {
    id: e.id,
    depth: e.depth,
    tab: DRAWER_TABS.includes(e.tab as DrawerTab) ? (e.tab as DrawerTab) : "pastoral",
    prevId: typeof e.prevId === "string" ? e.prevId : undefined,
  };
}

/** 주보 표기 이름 뒤에 붙는 호칭 (예: 홍길동집사 → 홍길동) */
const NAME_SUFFIX_RE =
  /(가정|집사님|집사|권사님|권사|장로님|장로|성도님|성도|목사님|목사|사모님|사모|전도사님|전도사|님)$/;

/** 공동명의 표기(예: 이름A·이름B, 이름A, 이름B 가정)를 이름 단위로 분리 */
function splitDonorNames(text: string | undefined): string[] {
  if (!text) return [];
  return text
    .split(/[·・,/&+\s]+/)
    .map((t) => {
      const raw = t.trim();
      const stripped = raw.replace(NAME_SUFFIX_RE, "").trim();
      return stripped.length >= 2 ? stripped : raw;
    })
    .filter(Boolean);
}

export function MemberDetailDrawer({
  member,
  onClose,
  onEdit,
  onSelectMember,
}: MemberDetailDrawerProps) {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const {
    members,
    cellGroups,
    ministryTeams,
    visitations,
    programs,
    sundayMorningAttendance,
    afternoonSessions,
    offerings,
    updatePastoralNote,
    addVisitation,
    toggleVisitationPin,
    deleteVisitation,
    updateMember,
    returnMemberToActive,
    setNewcomerStage,
    completeNewcomerGraduation,
    addManualTraining,
    deleteManualTraining,
    externalDonors,
    updateExternalDonor,
  } = useChurchStore();

  const regularCellGroups = useMemo(
    () => cellGroups.filter((g) => !isNewcomerTeamGroup(g)),
    [cellGroups]
  );

  const [drawerTab, setDrawerTab] = useState<DrawerTab>("pastoral");
  const [targetGroupId, setTargetGroupId] = useState(
    regularCellGroups[0]?.id ?? "cg-1"
  );
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const { effectiveRole } = useAuth();
  const [isPhotoLightboxOpen, setIsPhotoLightboxOpen] = useState(false);
  const [isCardPrintOpen, setIsCardPrintOpen] = useState(false);
  const [newTrainingTitle, setNewTrainingTitle] = useState("");
  const [newTrainingYear, setNewTrainingYear] = useState(
    String(new Date().getFullYear())
  );
  const [showAddTraining, setShowAddTraining] = useState(false);

  // 탭 2: 올해 출석 상태
  const [attendanceYearPick, setAttendanceYear] = useState<number>(() =>
    new Date().getFullYear()
  );

  // 탭 3: 헌금 내역 상태 (프라이버시 금액 눈 토글 + 공동명의 포함 토글 + 연도·검색)
  const [offeringYearPick, setOfferingYear] = useState<number | "all">(() =>
    new Date().getFullYear()
  );
  const [offeringQuery, setOfferingQuery] = useState("");
  const [showAmounts, setShowAmounts] = useState<boolean>(false);
  const [includeJointOfferings, setIncludeJointOfferings] =
    useState<boolean>(true);

  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  // ── 목회노트 브라우저 히스토리 연동 (마우스·브라우저·모바일 뒤로가기) ──
  //  - 열 때 1단계, 가계도·가족 카드로 다른 성도로 이동할 때마다 1단계씩 쌓음
  //  - 뒤로가기: 직전 성도 + 당시 보던 탭 복원, 첫 단계에서 뒤로가기 → 모달만 닫힘
  //  - ×·배경 클릭으로 닫으면 쌓인 단계만큼 되돌려 이후 페이지 이동이 꼬이지 않게 정리
  const memberId = member?.id ?? null;
  const drawerTabRef = useRef<DrawerTab>(drawerTab);
  drawerTabRef.current = drawerTab;
  const pendingTabRef = useRef<DrawerTab | null>(null);
  const navRef = useRef({ depth: 0, restoring: false, closing: false });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSelectRef = useRef(onSelectMember);
  onSelectRef.current = onSelectMember;
  const memberIdRef = useRef<string | null>(memberId);
  memberIdRef.current = memberId;
  const [prevMemberId, setPrevMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const nav = navRef.current;
    const writeState = (
      mode: "push" | "replace",
      entry: DrawerHistoryEntry
    ) => {
      const base = (window.history.state ?? {}) as Record<string, unknown>;
      const next = { ...base, [DRAWER_HISTORY_KEY]: entry };
      if (mode === "push") window.history.pushState(next, "", window.location.href);
      else window.history.replaceState(next, "", window.location.href);
    };

    if (!memberId) {
      // ×·배경 클릭·삭제 등으로 닫힘 → 남은 목회노트 히스토리 정리
      if (nav.depth > 0) {
        const steps = nav.depth;
        nav.depth = 0;
        nav.closing = true;
        window.history.go(-steps);
      }
      setPrevMemberId(null);
      return;
    }
    if (nav.restoring) {
      // 뒤로/앞으로 가기로 복원된 이동 → 히스토리는 그대로
      nav.restoring = false;
      return;
    }
    const cur = readDrawerEntry(window.history.state);
    if (nav.depth === 0 || !cur) {
      writeState("push", { id: memberId, tab: "pastoral", depth: 1 });
      nav.depth = 1;
      setPrevMemberId(null);
    } else if (cur.id !== memberId) {
      writeState("replace", { ...cur, tab: drawerTabRef.current });
      writeState("push", {
        id: memberId,
        tab: "pastoral",
        prevId: cur.id,
        depth: cur.depth + 1,
      });
      nav.depth = cur.depth + 1;
      setPrevMemberId(cur.id);
    }
  }, [memberId]);

  useEffect(() => {
    const nav = navRef.current;
    const onPop = (e: PopStateEvent) => {
      if (nav.closing) {
        nav.closing = false;
        return;
      }
      const entry = readDrawerEntry(e.state);
      if (!memberIdRef.current) {
        // 닫힌 상태에서 앞으로 가기 등으로 목회노트 단계에 도착 → 그 성도 다시 열기
        if (entry) {
          nav.depth = entry.depth;
          nav.restoring = true;
          pendingTabRef.current = entry.tab;
          setPrevMemberId(entry.prevId ?? null);
          onSelectRef.current(entry.id);
        }
        return;
      }
      if (!entry) {
        nav.depth = 0;
        onCloseRef.current();
        return;
      }
      nav.depth = entry.depth;
      setPrevMemberId(entry.prevId ?? null);
      if (entry.id !== memberIdRef.current) {
        nav.restoring = true;
        pendingTabRef.current = entry.tab;
        onSelectRef.current(entry.id);
      } else {
        setDrawerTab(entry.tab);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    setDrawerTab(pendingTabRef.current ?? "pastoral");
    pendingTabRef.current = null;
    setOfferingQuery("");
  }, [member?.id]);

  // ESC 로 닫기 (사진 확대·인쇄 창이 열려 있거나 다른 창에 입력 중이면 무시)
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!member) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (isPhotoLightboxOpen || isCardPrintOpen) return;
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        rootRef.current &&
        !rootRef.current.contains(active)
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [member, isPhotoLightboxOpen, isCardPrintOpen, onClose]);

  // 연도 선택지: 실제 기록이 있는 연도만 (미래 연도 제외, 최신순)
  const currentYear = new Date().getFullYear();
  const attendanceYearOptions = useMemo(() => {
    const set = new Set<number>();
    for (const r of sundayMorningAttendance) {
      const y = Number(r.date.slice(0, 4));
      if (y >= 2000 && y <= currentYear) set.add(y);
    }
    if (set.size === 0) set.add(currentYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [sundayMorningAttendance, currentYear]);
  const attendanceYear = attendanceYearOptions.includes(attendanceYearPick)
    ? attendanceYearPick
    : attendanceYearOptions[0];

  const offeringYearOptions = useMemo(() => {
    const set = new Set<number>();
    for (const o of offerings) {
      const y = Number(o.date.slice(0, 4));
      if (y >= 2000 && y <= currentYear) set.add(y);
    }
    if (set.size === 0) set.add(currentYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [offerings, currentYear]);
  const offeringYear: number | "all" =
    offeringYearPick === "all" || offeringYearOptions.includes(offeringYearPick)
      ? offeringYearPick
      : offeringYearOptions[0];
  const offeringYearRangeLabel =
    offeringYearOptions.length > 1
      ? `${offeringYearOptions[offeringYearOptions.length - 1]}~${offeringYearOptions[0]}`
      : `${offeringYearOptions[0]}`;
  const offeringPeriodLabel =
    offeringYear === "all" ? `전체 연도(${offeringYearRangeLabel})` : `${offeringYear}년`;

  // 탭 2 출석 집계
  const memberAttendanceStats = useMemo(() => {
    if (!member) {
      return {
        totalSundays: 0,
        afternoonSundays: 0,
        morningAttended: 0,
        morningRate: 0,
        afternoonAttended: 0,
        afternoonRate: 0,
        recentStatusLabel: "기록 없음",
        byMonth: [] as {
          month: number;
          weeks: {
            date: string;
            shortDate: string;
            morning: boolean;
            afternoon: boolean;
            afternoonOff?: string;
          }[];
        }[],
      };
    }

    const prefix = `${attendanceYear}-`;
    const yearMorning = [...sundayMorningAttendance]
      .filter((r) => r.date.startsWith(prefix))
      .sort((a, b) => b.date.localeCompare(a.date));

    const yearAfternoonByDate = new Map<string, Set<string>>();
    for (const s of secondaryServiceSessions(afternoonSessions)) {
      if (!s.date.startsWith(prefix)) continue;
      const existing = yearAfternoonByDate.get(s.date) ?? new Set<string>();
      for (const id of s.memberIds) existing.add(id);
      yearAfternoonByDate.set(s.date, existing);
    }

    let morningAttended = 0;
    let afternoonAttended = 0;

    const monthMap = new Map<
      number,
      {
        date: string;
        shortDate: string;
        morning: boolean;
        afternoon: boolean;
        afternoonOff?: string;
      }[]
    >();
    const offMap = getAfternoonOffMap(afternoonSessions);

    for (const rec of yearMorning) {
      const mPresent = rec.memberIds.includes(member.id);
      const aPresent =
        yearAfternoonByDate.get(rec.date)?.has(member.id) ?? false;
      if (mPresent) morningAttended += 1;
      if (aPresent) afternoonAttended += 1;

      const m = Number(rec.date.slice(5, 7) || 1);
      const arr = monthMap.get(m) ?? [];
      arr.push({
        date: rec.date,
        shortDate: formatShortDate(rec.date),
        morning: mPresent,
        afternoon: aPresent,
        afternoonOff: offMap.get(rec.date),
      });
      monthMap.set(m, arr);
    }

    const totalSundays = yearMorning.length;
    const morningRate =
      totalSundays > 0 ? Math.round((morningAttended / totalSundays) * 100) : 0;
    // 오후예배 없음(휴회) 주일은 오후 출석률 분모에서 제외
    const afternoonSundays = yearMorning.filter((r) => !offMap.has(r.date)).length;
    const afternoonRate =
      afternoonSundays > 0
        ? Math.round((afternoonAttended / afternoonSundays) * 100)
        : 0;

    let recentStatusLabel = "출석 기록 없음";
    if (yearMorning.length > 0) {
      if (yearMorning[0].memberIds.includes(member.id)) {
        recentStatusLabel = `최근 주일(${formatShortDate(
          yearMorning[0].date
        )}) 출석`;
      } else {
        let streak = 0;
        for (const r of yearMorning) {
          if (!r.memberIds.includes(member.id)) streak += 1;
          else break;
        }
        recentStatusLabel = `최근 ${streak}주 결석`;
      }
    }

    const byMonth = Array.from(monthMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([month, weeks]) => ({
        month,
        weeks: weeks.sort((a, b) => a.date.localeCompare(b.date)),
      }));

    return {
      totalSundays,
      afternoonSundays,
      morningAttended,
      morningRate,
      afternoonAttended,
      afternoonRate,
      recentStatusLabel,
      byMonth,
    };
  }, [member, attendanceYear, sundayMorningAttendance, afternoonSessions]);

  // 탭 3 개인 헌금 집계 (본인 귀속 + 공동명의 표기 · 연도/전체 · 항목·메모 검색)
  const memberOfferingsData = useMemo(() => {
    const empty = {
      rows: [] as typeof offerings,
      totalAmount: 0,
      byYear: [] as { year: number; count: number; amount: number }[],
    };
    if (!member) return empty;
    const memberById = new Map(members.map((m) => [m.id, m]));
    // 가족(양방향 연결) · 같은 세대 — 동명이인일 때 공동명의 귀속 판단에 사용
    const familyIds = new Set(member.familyLinks.map((l) => l.memberId));
    for (const m of members) {
      if (m.familyLinks.some((l) => l.memberId === member.id)) familyIds.add(m.id);
    }
    const hasHomonym =
      members.filter((m) => m.id !== member.id && m.name === member.name).length > 0;
    const isRelatedPrimary = (primaryId: string | undefined) => {
      if (!primaryId) return false;
      if (familyIds.has(primaryId)) return true;
      const primary = memberById.get(primaryId);
      return Boolean(
        primary && member.household && primary.household === member.household
      );
    };

    const matched = offerings
      .filter((o) => {
        if (offeringYear !== "all" && !o.date.startsWith(`${offeringYear}-`)) {
          return false;
        }
        if (o.donorType === "anonymous") return false;
        const isPrimary =
          o.memberId === member.id ||
          (!o.memberId &&
            o.donorType === "member" &&
            o.donorName.trim() === member.name);
        if (isPrimary) return true;
        if (!includeJointOfferings) return false;
        const jointText = [o.bulletinName, /[·,/&+]/.test(o.donorName) ? o.donorName : ""]
          .filter(Boolean)
          .join("·");
        if (!jointText) return false;
        if (jointText.includes(`${member.name} 가정`)) return true;
        const names = splitDonorNames(jointText);
        if (!names.includes(member.name)) return false;
        // 동명이인이 있으면 대표 헌금자가 내 가족·같은 세대일 때만 포함 (다른 사람 헌금 혼입 방지)
        return !hasHomonym || isRelatedPrimary(o.memberId);
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const q = offeringQuery.trim().toLowerCase();
    const rows = q
      ? matched.filter((o) =>
          [
            o.categoryName,
            o.memo ?? "",
            o.bulletinName ?? "",
            o.donorName,
            o.method,
            o.date,
            formatDotDate(o.date),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)
        )
      : matched;

    const yearMap = new Map<number, { count: number; amount: number }>();
    for (const o of rows) {
      const y = Number(o.date.slice(0, 4));
      const cur = yearMap.get(y) ?? { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += o.amount;
      yearMap.set(y, cur);
    }
    const totalAmount = rows.reduce((s, o) => s + o.amount, 0);
    return {
      rows,
      totalAmount,
      byYear: Array.from(yearMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([year, v]) => ({ year, ...v })),
    };
  }, [member, members, offeringYear, offerings, includeJointOfferings, offeringQuery]);

  if (!member) return null;

  const handleQuickPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const resized = await resizeMemberPhotoToDataUrl(file);
      updateMember(member.id, { photoDataUrl: resized });
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "사진 처리 중 오류가 발생했습니다."
      );
    }
  };

  const isDeceased = member.status === "소천";
  const isNewcomer = member.status === "새가족";
  const group = cellGroups.find((g) => g.id === member.cellGroupId);
  const prevGroup = cellGroups.find((g) => g.id === member.previousGroupId);
  const groupStyle = getSafeCellGroupStyle(group?.color);
  // 장결자 소속 목장 배지 — 상태는 이름 옆 [장결자] 배지로 보이므로 목장 고유 색으로 이름만 표시
  const prevGroupStyle = getSafeCellGroupStyle(prevGroup?.color);

  const memberTeams = ministryTeams.filter((t) =>
    member.ministryTeamIds.includes(t.id)
  );
  const memberVisitations = visitations.filter(
    (v) => v.memberId === member.id
  );

  const newcomerWeeks = isNewcomer
    ? getNewcomerWeekCount(member.id, sundayMorningAttendance)
    : 0;
  const newcomerWeekLabel = formatNewcomerWeekLabel(newcomerWeeks);

  const linkedFamilyCards = member.familyLinks
    .map((fl) => {
      const target = members.find((m) => m.id === fl.memberId);
      return target ? { member: target, relation: fl.relation } : null;
    })
    .filter(
      (
        item
      ): item is {
        member: Member;
        relation: Member["familyLinks"][number]["relation"];
      } => item !== null
    );

  const handleCopyPhone = async () => {
    if (!member.phone) return;
    try {
      await navigator.clipboard.writeText(member.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyAddress = async () => {
    if (!member.address) return;
    try {
      await navigator.clipboard.writeText(member.address);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // ignore
    }
  };

  const upsertExternalFamily = (
    ownerId: string,
    entry: NonNullable<Member["externalFamily"]>[number]
  ) => {
    const owner = members.find((m) => m.id === ownerId);
    if (!owner) return;
    const list = owner.externalFamily ?? [];
    const next = list.some((x) => x.id === entry.id)
      ? list.map((x) => (x.id === entry.id ? entry : x))
      : [...list, entry];
    updateMember(ownerId, { externalFamily: next });
  };

  const deleteExternalFamily = (ownerId: string, entryId: string) => {
    const owner = members.find((m) => m.id === ownerId);
    if (!owner) return;
    updateMember(ownerId, {
      externalFamily: (owner.externalFamily ?? []).filter((x) => x.id !== entryId),
    });
  };

  const handleGraduate = () => {
    const selectedGroup =
      regularCellGroups.find((g) => g.id === targetGroupId) ??
      regularCellGroups[0];
    if (!selectedGroup) return;
    if (
      window.confirm(
        `${member.name} 성도님을 '${selectedGroup.name}'으로 배정하고 정착 완료 처리할까요?\n(상태가 '출석'으로 전환되고 새가족 교육 수료 이력이 자동 추가됩니다.)`
      )
    ) {
      completeNewcomerGraduation(member.id, selectedGroup.id);
    }
  };

  const handleEndNewcomerVisit = () => {
    if (
      window.confirm(
        `${member.name} 성도님을 보관함의 '미정착' 상태로 전환하시겠습니까?`
      )
    ) {
      updateMember(member.id, { status: "미정착(방문종료)" });
    }
  };

  const handleQuickAddTraining = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrainingTitle.trim()) return;
    addManualTraining(member.id, {
      title: newTrainingTitle.trim(),
      year: newTrainingYear.trim() || String(new Date().getFullYear()),
    });
    setNewTrainingTitle("");
    setShowAddTraining(false);
  };

  const activeTargetGroupId = regularCellGroups.some(
    (g) => g.id === targetGroupId
  )
    ? targetGroupId
    : regularCellGroups[0]?.id ?? "";

  return (
    <>
    <div
      className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center sm:p-4 lg:p-6 bg-slate-900/45 backdrop-blur-xs member-detail-drawer-root"
      onMouseDown={(e) => {
        // 배경(창 바깥) 클릭 시 닫기
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${member.name} 목회 노트`}
        className="w-full max-w-5xl h-[100dvh] sm:h-[88vh] bg-slate-100 shadow-2xl sm:rounded-3xl border border-slate-300 flex flex-col overflow-hidden"
      >
        {/* 정돈된 상단 프로필 헤더 (이름+상태 / 직분·소속목장 / 연락처·퀵버튼, 상단 휴지통 삭제 아이콘 제거) */}
        <div
          className={`border-b px-5 pt-5 sm:pt-4 pb-3 shrink-0 space-y-3 ${
            isDeceased
              ? "bg-slate-100 border-slate-300"
              : "bg-white border-slate-300"
          }`}
        >
          <div className="flex flex-col-reverse sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
              {/* 3:4 증명사진 크기(96×128px) 프로필 사진 + 클릭 확대 팝업 / 카메라 교체 */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <input
                  ref={quickPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQuickPhotoUpload}
                  className="hidden"
                />
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      if (member.photoDataUrl) {
                        setIsPhotoLightboxOpen(true);
                      } else {
                        quickPhotoInputRef.current?.click();
                      }
                    }}
                    title={
                      member.photoDataUrl
                        ? "클릭하여 큰 사진으로 보기"
                        : "클릭하여 3:4 프로필 사진 등록"
                    }
                    className="block relative rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  >
                    <MemberAvatar member={member} size="drawer" />
                    {member.photoDataUrl && (
                      <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/25 transition-colors flex items-center justify-center">
                        <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 drop-shadow transition-opacity" />
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      quickPhotoInputRef.current?.click();
                    }}
                    title="프로필 사진 등록 · 변경"
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-teal-700 hover:bg-teal-800 text-white border-2 border-white flex items-center justify-center shadow-sm transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                {member.photoDataUrl && (
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => quickPhotoInputRef.current?.click()}
                      className="text-slate-500 hover:text-teal-700 transition-colors"
                    >
                      변경
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("프로필 사진을 삭제할까요?")) {
                          updateMember(member.id, { photoDataUrl: undefined });
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      삭제
                    </button>
                  </div>
                )}
              </div>

              {/* 3단 위계 정돈: 1줄 이름+상태 / 2줄 직분·성별·소속목장 / 3줄 연락처 */}
              <div className="space-y-1.5 min-w-0 flex-1 pt-0.5">
                {/* 1줄: 이름 + 상태 배지 */}
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className={`text-xl font-extrabold tracking-tight break-keep ${
                      isDeceased ? "text-slate-700" : "text-slate-900"
                    }`}
                  >
                    {isDeceased ? `故 ${member.name}` : member.name}
                  </h2>

                  {isDeceased ? (
                    <span className="whitespace-nowrap text-xs font-semibold px-2.5 py-0.5 rounded-md border bg-slate-200/80 text-slate-600 border-slate-300 tabular-nums">
                      故 ·{" "}
                      {member.deceasedDate
                        ? `${formatDotDate(member.deceasedDate)} 소천`
                        : "소천"}
                    </span>
                  ) : isNewcomer ? (
                    <span
                      className={`whitespace-nowrap text-xs font-semibold px-2 py-0.5 rounded-md border ${
                        member.newcomerStage === "보류·중단"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {newcomerWeekLabel} · {member.newcomerStage ?? "진행중"}
                    </span>
                  ) : (
                    <span
                      className={`whitespace-nowrap text-xs font-semibold px-2 py-0.5 rounded-md border ${STATUS_BADGE_STYLES[member.status]}`}
                    >
                      {getMemberStatusLabel(member.status)}
                    </span>
                  )}
                </div>

                {/* 2줄(소속): 직분(성별) · 목장 배지만 깔끔하게 나란히 */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    {member.role} ({member.gender})
                    {getMemberAgeLabel(member) && (
                      <span className="tabular-nums"> · {getMemberAgeLabel(member)}</span>
                    )}
                  </span>
                  {member.status === "출석" && group && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`whitespace-nowrap font-semibold px-2 py-0.5 rounded-md border ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                      >
                        {isNewcomerTeamGroup(group)
                          ? `${group.name} (섬김이)`
                          : group.name}
                      </span>
                    </>
                  )}
                  {member.status === "장결자" && prevGroup && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`whitespace-nowrap font-semibold px-2 py-0.5 rounded-md border ${prevGroupStyle.bg} ${prevGroupStyle.text} ${prevGroupStyle.border}`}
                      >
                        {prevGroup.name}
                      </span>
                    </>
                  )}
                  {member.status === "해외·기타" && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="whitespace-nowrap font-medium px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                        해외·기타{prevGroup ? ` (기존 ${prevGroup.name})` : ""}
                      </span>
                    </>
                  )}
                </div>

                {/* 3줄(사역): 소속 사역팀이 있을 경우 '사역' 라벨 + 사역 배지 가지런히 정렬 */}
                {!isDeceased && memberTeams.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[11px] font-bold text-slate-400 shrink-0">
                      사역
                    </span>
                    {memberTeams.map((team) => (
                      <span
                        key={team.id}
                        className="whitespace-nowrap text-[12px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700"
                      >
                        {team.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* 3줄: 연락처(1줄 단독) + 전화·문자·복사(2줄 가지런한 1줄 그룹) */}
                {member.phone && (
                  <div className="space-y-1.5 pt-0.5">
                    <div>
                      <a
                        href={`tel:${member.phone}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-bold text-slate-800 hover:text-teal-700 tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        {member.phone}
                      </a>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                      <a
                        href={`tel:${member.phone}`}
                        className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        <Phone className="w-3 h-3 shrink-0" />
                        전화
                      </a>
                      <a
                        href={`sms:${member.phone}`}
                        className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="w-3 h-3 shrink-0" />
                        문자
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyPhone}
                        className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        {copiedPhone ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 shrink-0" />
                            복사
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {(member.status === "장결자" || member.status === "해외·기타") && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => returnMemberToActive(member.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      출석 상태로 복귀 ({prevGroup?.name ?? "미배정"})
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 우측 상단: 개인 교적 카드 인쇄 + 수정 버튼 + 닫기 */}
            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setIsCardPrintOpen(true)}
                title="성도 개인 교적 카드 A4 인쇄 · PDF 저장"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs"
              >
                <Printer className="w-3.5 h-3.5 text-teal-700" />
                인쇄
              </button>
              <button
                type="button"
                onClick={() => onEdit(member)}
                title="성도 프로필 수정"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs"
              >
                <Pencil className="w-3.5 h-3.5" />
                수정
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 가계도·가족 카드로 이동해 온 경우: ← 이전 (성도명) — 브라우저 뒤로가기와 동일 */}
          {prevMemberId && (
            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex items-center gap-1 -mt-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              이전 ({members.find((m) => m.id === prevMemberId)?.name ?? "성도"})
            </button>
          )}

          {/* 4개 전환 단추: [기본 · 심방 | 가계도 | 올해 출석 | 헌금 내역] */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-300">
            <button
              type="button"
              onClick={() => setDrawerTab("pastoral")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                drawerTab === "pastoral"
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">기본 · 심방</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("tree")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                drawerTab === "tree"
                  ? "bg-white text-emerald-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">가계도</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("attendance")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                drawerTab === "attendance"
                  ? "bg-white text-blue-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">올해 출석</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("offerings")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                drawerTab === "offerings"
                  ? "bg-white text-emerald-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">헌금 내역</span>
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:p-5 space-y-4">
          {drawerTab === "pastoral" && (
            <>
              {/* 새가족 정착 관리 */}
              {isNewcomer && (
                <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-emerald-950">
                          새가족 정착 관리 · {newcomerWeekLabel}
                        </h3>
                        <p className="text-[13px] text-emerald-800">
                          {tx("정착 단계 조정 및 수료 후 일반 목장 원클릭 배정")}
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex rounded-lg border border-emerald-200 bg-white p-0.5 shrink-0">
                      {(["진행중", "보류·중단"] as const).map((st) => {
                        const active = (member.newcomerStage ?? "진행중") === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setNewcomerStage(member.id, st)}
                            className={`px-2.5 py-1 rounded-md text-[13px] font-bold transition-colors ${
                              active
                                ? st === "진행중"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-amber-500 text-white"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <select
                      value={activeTargetGroupId}
                      onChange={(e) => setTargetGroupId(e.target.value)}
                      className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      {regularCellGroups.map((cg) => (
                        <option key={cg.id} value={cg.id}>
                          {cg.name}{tx(" (리더 ")}{cg.leaderName || "-"})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleGraduate}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 transition-colors shadow-2xs shrink-0"
                    >
                      <Check className="w-4 h-4" />
                      {tx("목장 배정 · 정착 완료")}
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-emerald-200/70">
                    <span className="text-[13px] text-emerald-800/90">
                      더 이상 방문하지 않는 경우 장결자와 섞이지 않게 분리합니다.
                    </span>
                    <button
                      type="button"
                      onClick={handleEndNewcomerVisit}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-stone-600 hover:bg-stone-100 text-[13px] font-semibold shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      미정착
                    </button>
                  </div>
                </section>
              )}

              {/* 집주소: 2단 위 전체 폭 한 줄 + 지도 바로가기(네이버·카카오)·복사 */}
              <div className="rounded-2xl border border-slate-300 bg-white px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-500 whitespace-nowrap shrink-0">
                  <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  집주소
                </span>
                {member.address ? (
                  <>
                    <a
                      href={`https://map.naver.com/p/search/${encodeURIComponent(
                        getMapSearchAddress(member.address)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="네이버지도에서 보기"
                      className="min-w-0 flex-1 basis-[220px] font-medium text-slate-900 break-words leading-relaxed hover:text-teal-700 hover:underline underline-offset-2"
                    >
                      {member.address}
                    </a>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://map.naver.com/p/search/${encodeURIComponent(
                          getMapSearchAddress(member.address)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[12px] font-bold whitespace-nowrap"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        네이버지도
                      </a>
                      <a
                        href={`https://map.kakao.com/link/search/${encodeURIComponent(
                          getMapSearchAddress(member.address)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 text-[12px] font-bold whitespace-nowrap"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        카카오맵
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 text-[12px] font-bold whitespace-nowrap"
                      >
                        {copiedAddress ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            복사
                          </>
                        )}
                      </button>
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">미입력</span>
                )}
              </div>

              {/* 넓은 화면: 왼쪽 목회 노트·심방 / 오른쪽 가족·교적 정보·양육 이력 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <div className="space-y-4 min-w-0">
              {/* 1. 상시 목회 노트 카드 */}
              <PastoralNoteCard
                memberId={member.id}
                initialNote={member.pastoralNote}
                updatedAt={member.pastoralNoteUpdatedAt}
                onSave={updatePastoralNote}
              />

              {/* 2. 심방 타임라인 (📌 기억 핀 지원) */}
              <VisitationTimeline
                memberId={member.id}
                records={memberVisitations}
                onAdd={addVisitation}
                onTogglePin={toggleVisitationPin}
                onDelete={deleteVisitation}
              />

              </div>
              <div className="space-y-4 min-w-0">
              {/* 3. 위 독립 카드: 가족 */}
              <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">가족</h3>
                      <p className="text-xs text-slate-500">
                        세대 묶음 · {member.household}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerTab("tree")}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                  >
                    가계도 보기
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {linkedFamilyCards.length === 0 &&
                (member.externalFamily ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400 py-1">
                    연동된 가족 구성원이 없습니다. (상단 &apos;수정&apos;에서
                    가족을 연결할 수 있습니다)
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {linkedFamilyCards.map(({ member: fm, relation }) => {
                      const fmDeceased = fm.status === "소천";
                      const fmTreeFaith = getMemberTreeFaith(fm);
                      if (fmTreeFaith) {
                        return (
                          <button
                            key={fm.id}
                            type="button"
                            onClick={() => onSelectMember(fm.id)}
                            title={`교적: ${getMemberStatusLabel(fm.status)}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-stone-300 bg-stone-50 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-all"
                          >
                            <span>{fm.name}</span>
                            <span className="text-[12px] font-normal text-stone-500">
                              ({relation})
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 rounded border leading-4 ${FAITH_BADGE_STYLES[fmTreeFaith]}`}
                            >
                              {fmTreeFaith}
                            </span>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={fm.id}
                          type="button"
                          onClick={() => onSelectMember(fm.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all ${
                            fmDeceased
                              ? "bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200/70"
                              : "bg-teal-50/70 border-teal-200 text-teal-900 hover:bg-teal-100"
                          }`}
                        >
                          <span>{fmDeceased ? `故 ${fm.name}` : fm.name}</span>
                          <span
                            className={`text-[12px] font-normal ${
                              fmDeceased ? "text-slate-500" : "text-teal-700"
                            }`}
                          >
                            ({relation}
                            {fmDeceased ? " · 소천" : ""})
                          </span>
                        </button>
                      );
                    })}
                    {(member.externalFamily ?? []).map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        onClick={() => setDrawerTab("tree")}
                        title={x.memo ? `${externalFamilyLabel(x)} · ${x.memo}` : externalFamilyLabel(x)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-stone-300 bg-stone-50 text-[12px] font-semibold text-stone-700 hover:bg-stone-100 tabular-nums"
                      >
                        <span>{externalFamilyLabel(x)}</span>
                        <span
                          className={`ml-0.5 w-1.5 h-1.5 rounded-full ${FAITH_DOT_STYLES[x.faith]}`}
                          aria-hidden
                        />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* 4. 아래 독립 카드: 교적 정보 (넓은 세로 1열 표 — 주소/이메일 잘림 없음) */}
              <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                  <h3 className="text-sm font-bold text-slate-900">
                    교적 정보
                  </h3>
                </div>
                <dl className="divide-y divide-slate-200 text-xs sm:text-sm">
                  <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">등록일</dt>
                    <dd className="font-medium text-slate-900 tabular-nums">
                      {member.registeredDate
                        ? formatDotDate(member.registeredDate)
                        : "미입력"}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">인도자</dt>
                    <dd className="font-medium text-slate-900">
                      {member.referrer || (
                        <span className="text-slate-400">미입력</span>
                      )}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">생년월일</dt>
                    <dd className="font-medium text-slate-900 tabular-nums">
                      {member.birthDate
                        ? `${formatDotDate(member.birthDate)} (${
                            member.birthCalendar ?? "양력"
                          })`
                        : "미입력"}
                      {getMemberAgeLabel(member) && (
                        <span className="ml-1.5 text-[12px] font-semibold text-teal-700">
                          {getMemberAgeLabel(member)}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">세례</dt>
                    <dd className="font-medium text-slate-900 tabular-nums">
                      {member.baptismType ?? "미세례"}
                      {member.baptismDate
                        ? ` (${
                            /^\d{4}-\d{2}-\d{2}$/.test(member.baptismDate)
                              ? formatDotDate(member.baptismDate)
                              : member.baptismDate
                          })`
                        : ""}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">이메일</dt>
                    <dd className="font-medium text-slate-900 break-all">
                      {member.email || (
                        <span className="text-slate-400">미입력</span>
                      )}
                    </dd>
                  </div>
                  {(member.residentId || effectiveRole === "pastor") && (
                    <div className="grid grid-cols-[84px_1fr] gap-3 px-4 py-2.5">
                      <dt className="font-semibold text-slate-500">주민번호</dt>
                      <dd className="font-medium text-slate-900 tabular-nums tracking-wide">
                        {member.residentId ? (
                          maskResidentId(member.residentId)
                        ) : (
                          <span className="text-slate-400 tracking-normal">미입력</span>
                        )}
                        <span className="ml-1.5 text-[12px] font-normal text-slate-400 tracking-normal">
                          기부금 영수증 전용
                        </span>
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {/* 5. 슬림화된 오후 양육 과정 출석 도장 */}
              <MemberProgramProgress
                memberId={member.id}
                programs={programs}
                afternoonSessions={afternoonSessions}
              />

              {/* 6. 제자훈련 · 양육 수료 이력 */}
              <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <Award className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        제자훈련 · 양육 수료 이력
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddTraining((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    이력 추가
                  </button>
                </div>

                {showAddTraining && (
                  <form
                    onSubmit={handleQuickAddTraining}
                    className="flex gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-300"
                  >
                    <input
                      type="text"
                      value={newTrainingTitle}
                      onChange={(e) => setNewTrainingTitle(e.target.value)}
                      placeholder="예: 2024 제자훈련 수료"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                    <input
                      type="text"
                      value={newTrainingYear}
                      onChange={(e) => setNewTrainingYear(e.target.value)}
                      placeholder="연도"
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-center text-slate-800 tabular-nums"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      저장
                    </button>
                  </form>
                )}

                {member.manualTrainings.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-1.5">
                    등록된 수료 이력이 없습니다.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {member.manualTrainings.map((tr) => (
                      <span
                        key={tr.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs text-indigo-900"
                      >
                        <strong className="text-indigo-700 tabular-nums">
                          {tr.year}
                        </strong>
                        <span>{tr.title}</span>
                        <button
                          type="button"
                          onClick={() => deleteManualTraining(member.id, tr.id)}
                          className="text-indigo-400 hover:text-rose-600 ml-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* 7. 연도별 목장 이력 */}
              <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                    <History className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {tx("목장 이력")}
                  </h3>
                </div>

                {(() => {
                  const currentYear = new Date().getFullYear();
                  const savedHistory = [...(member.groupHistory ?? [])].sort(
                    (a, b) => b.year - a.year
                  );
                  const hasCurrentYearSaved = savedHistory.some(
                    (h) => h.year === currentYear
                  );
                  const showLiveCurrent =
                    member.status === "출석" && group && !hasCurrentYearSaved;

                  if (!showLiveCurrent && savedHistory.length === 0) {
                    return (
                      <p className="text-xs text-slate-400 text-center py-1.5">
                        {tx("기록된 목장 이력이 없습니다.")}
                      </p>
                    );
                  }

                  return (
                    <ul className="space-y-2">
                      {showLiveCurrent && group && (
                        <li className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-teal-50/60 border border-teal-200/80 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${
                                getSafeCellGroupStyle(group.color).dot
                              }`}
                            />
                            <strong className="text-teal-900 tabular-nums">
                              {currentYear}년
                            </strong>
                            <span className="font-semibold text-slate-800">
                              {group.name}
                            </span>
                            <span className="text-slate-500">
                              {tx("(리더 ")}{group.leaderName || "-"})
                            </span>
                          </div>
                          <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-teal-700 text-white">
                            현재 소속
                          </span>
                        </li>
                      )}
                      {savedHistory.map((item) => {
                        const style = getSafeCellGroupStyle(item.color);
                        return (
                          <li
                            key={`${item.year}-${item.groupName}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-full ${style.dot}`}
                              />
                              <strong className="text-slate-700 tabular-nums">
                                {item.year}년
                              </strong>
                              <span className="font-semibold text-slate-800">
                                {item.groupName}
                              </span>
                              <span className="text-slate-500">
                                {tx("(리더 ")}{item.leaderName || "-"})
                              </span>
                            </div>
                            <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-300 text-slate-500">
                              스냅샷 기록
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
              </section>
              </div>
              </div>
            </>
          )}

          {/* ================= 탭 2: 올해 출석 ================= */}
          {drawerTab === "attendance" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white rounded-2xl border border-slate-300 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    개인별 연간 출석 현황
                  </h3>
                  <p className="text-xs text-slate-500">
                    {memberAttendanceStats.recentStatusLabel}
                  </p>
                </div>
                <select
                  value={attendanceYear}
                  onChange={(e) => setAttendanceYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 tabular-nums"
                >
                  {attendanceYearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}년
                    </option>
                  ))}
                </select>
              </div>

              <div className={`grid gap-3 ${secondaryOn ? "grid-cols-2" : "grid-cols-1"}`}>
                <div className="rounded-2xl bg-white border border-blue-200 p-4 space-y-1">
                  <p className="text-xs font-semibold text-blue-700">
                    주일 오전 출석
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {memberAttendanceStats.morningAttended}회{" "}
                    <span className="text-sm font-bold text-blue-700">
                      ({memberAttendanceStats.morningRate}%)
                    </span>
                  </p>
                  <p className="text-[12px] text-slate-500 tabular-nums">
                    기록된 {memberAttendanceStats.totalSundays}주 기준
                  </p>
                </div>

                {secondaryOn && (
                  <div className="rounded-2xl bg-white border border-orange-200 p-4 space-y-1">
                    <p className="text-xs font-semibold text-orange-700">
                      {separate ? tx("오후예배 출석") : tx("오후예배 · 과정 출석")}
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {memberAttendanceStats.afternoonAttended}회{" "}
                      <span className="text-sm font-bold text-orange-600">
                        ({memberAttendanceStats.afternoonRate}%)
                      </span>
                    </p>
                    <p className="text-[12px] text-slate-500 tabular-nums">
                      기록된 {memberAttendanceStats.afternoonSundays}주 기준
                    </p>
                  </div>
                )}
              </div>

              <section className="rounded-2xl bg-white border border-slate-300 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">
                    월별 · 주차별 출석 내역
                  </h4>
                  <div className="flex items-center gap-2 text-[12px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      오전
                    </span>
                    {secondaryOn && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-orange-500" />
                        {tx("오후")}
                      </span>
                    )}
                  </div>
                </div>

                {memberAttendanceStats.byMonth.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    {attendanceYear}년에 기록된 주일 출석 데이터가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {memberAttendanceStats.byMonth.map(({ month, weeks }) => (
                      <div
                        key={month}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <strong className="text-slate-800">{month}월</strong>
                          <span className="text-slate-500 tabular-nums">
                            오전 {weeks.filter((w) => w.morning).length}/
                            {weeks.length}회
                            {secondaryOn && (
                              <>
                                {tx(" · 오후")} {weeks.filter((w) => w.afternoon).length}회
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {weeks.map((wk) => (
                            <div
                              key={wk.date}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs tabular-nums flex items-center gap-1.5 ${
                                wk.morning
                                  ? "bg-white border-blue-300 text-slate-900 font-semibold"
                                  : "bg-slate-100/80 border-slate-200 text-slate-400"
                              }`}
                            >
                              <span>{wk.shortDate}</span>
                              <span
                                title="주일 오전"
                                className={`w-2 h-2 rounded-full ${
                                  wk.morning ? "bg-blue-600" : "bg-slate-300"
                                }`}
                              />
                              {!secondaryOn ? null : wk.afternoonOff === undefined ? (
                                <span
                                  title={tx("오후예배")}
                                  className={`w-2 h-2 rounded-full ${
                                    wk.afternoon
                                      ? "bg-orange-500"
                                      : "bg-slate-200"
                                  }`}
                                />
                              ) : (
                                <span
                                  title={wk.afternoonOff ? afternoonOffNote(wk.afternoonOff) : tx(afternoonOffNote(""))}
                                  className="text-[11px] font-medium leading-none text-slate-400"
                                >
                                  휴회
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ================= 탭 3: 헌금 내역 ================= */}
          {drawerTab === "tree" && (
            <FamilyTreeView
              member={member}
              members={members}
              onSelectMember={onSelectMember}
              onUpsertExternal={upsertExternalFamily}
              onDeleteExternal={deleteExternalFamily}
              onChangeMemberTreeStatus={(id, faith) =>
                updateMember(id, { familyTreeStatus: faith })
              }
              externalDonors={externalDonors}
              onLinkDonorFamily={(donorId, extId) =>
                updateExternalDonor(donorId, { linkedExternalFamilyId: extId })
              }
            />
          )}

          {drawerTab === "offerings" && (
            <div className="space-y-3">
              {/* 상단 연도 선택 + 프라이버시 눈 토글 + 공동명의 포함 토글 */}
              <div className="bg-white rounded-2xl border border-slate-300 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <select
                      value={offeringYear}
                      onChange={(e) =>
                        setOfferingYear(
                          e.target.value === "all" ? "all" : Number(e.target.value)
                        )
                      }
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 tabular-nums"
                    >
                      {offeringYearOptions.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}년 헌금 내역
                        </option>
                      ))}
                      <option value="all">
                        전체 연도 ({offeringYearRangeLabel})
                      </option>
                    </select>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={offeringQuery}
                        onChange={(e) => setOfferingQuery(e.target.value)}
                        placeholder="항목·메모·이름 검색"
                        className="w-44 sm:w-52 rounded-xl border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIncludeJointOfferings((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        includeJointOfferings
                          ? "bg-teal-50 border-teal-300 text-teal-900"
                          : "bg-white border-slate-300 text-slate-500"
                      }`}
                    >
                      공동명의 포함 {includeJointOfferings ? "ON" : "OFF"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAmounts((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                        showAmounts
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                      }`}
                    >
                      {showAmounts ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          금액 표시 중
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          금액 가림 (클릭 표시)
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 연간 총계 박스 */}
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-300 px-3.5 py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-950">
                      {offeringPeriodLabel} 헌금 합계 (
                      {memberOfferingsData.rows.length}건)
                      {offeringQuery.trim() && (
                        <span className="ml-1 font-semibold text-emerald-700">
                          · &apos;{offeringQuery.trim()}&apos; 검색
                        </span>
                      )}
                    </p>
                    <p className="text-[12px] text-slate-500">
                      {includeJointOfferings
                        ? "대표 헌금 및 가족 공동명의 표기 내역 포함"
                        : "본인 대표 헌금자 귀속분만 집계"}
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-lg font-extrabold text-emerald-800 tabular-nums">
                    {showAmounts
                      ? formatKRW(memberOfferingsData.totalAmount)
                      : "•••••••원"}
                  </span>
                </div>

                {/* 전체 연도 보기: 연도별 소계 */}
                {offeringYear === "all" && memberOfferingsData.byYear.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {memberOfferingsData.byYear.map((y) => (
                      <button
                        key={y.year}
                        type="button"
                        onClick={() => setOfferingYear(y.year)}
                        title={`${y.year}년만 보기`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 text-[12px] font-semibold text-slate-700 hover:bg-slate-100 tabular-nums"
                      >
                        <strong className="text-slate-900">{y.year}</strong>
                        {y.count}건
                        <span className="text-emerald-800">
                          {showAmounts ? formatKRW(y.amount) : "•••원"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 헌금 내역 표 */}
              <div className="bg-white rounded-2xl border border-slate-300 overflow-hidden">
                {memberOfferingsData.rows.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">
                    {offeringQuery.trim()
                      ? `${offeringPeriodLabel} 헌금 중 '${offeringQuery.trim()}' 검색 결과가 없습니다.`
                      : `${offeringPeriodLabel}에 등록된 헌금 내역이 없습니다.`}
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="py-1.5 px-2 sm:px-3 font-semibold whitespace-nowrap">날짜</th>
                        <th className="hidden sm:table-cell py-1.5 px-2 font-semibold whitespace-nowrap">명의</th>
                        <th className="py-1.5 px-2 font-semibold whitespace-nowrap">항목</th>
                        <th className="py-1.5 px-1.5 sm:px-2 font-semibold whitespace-nowrap">구분</th>
                        <th className="py-1.5 px-2 sm:px-3 font-semibold text-right whitespace-nowrap">금액</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {memberOfferingsData.rows.map((row) => {
                        const isJointViaFamily =
                          row.memberId !== member.id &&
                          row.donorName.trim() !== member.name;
                        const nameLabel = row.bulletinName
                          ? `${row.bulletinName}${isJointViaFamily ? " (공동)" : ""}`
                          : "";
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2 sm:px-3 text-slate-700 font-medium whitespace-nowrap align-top sm:align-middle">
                              {formatDotDate(row.date)}
                              {nameLabel && (
                                <span className="sm:hidden block text-[11px] font-normal text-slate-400">
                                  {nameLabel}
                                </span>
                              )}
                            </td>
                            <td className="hidden sm:table-cell py-1.5 px-2 text-slate-500 whitespace-nowrap max-w-[150px] truncate">
                              {nameLabel || <span className="text-slate-300">-</span>}
                            </td>
                            <td className="py-1.5 px-2 text-slate-800 align-top sm:align-middle">
                              <span className="font-bold whitespace-nowrap">{row.categoryName}</span>
                              {row.memo && (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-500 break-words">
                                  {row.memo}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-1.5 sm:px-2 whitespace-nowrap align-top sm:align-middle">
                              <span
                                className={`whitespace-nowrap px-1.5 py-px rounded text-[11px] font-semibold border ${
                                  row.method === "계좌"
                                    ? "bg-sky-50 text-sky-800 border-sky-200"
                                    : "bg-slate-100 text-slate-700 border-slate-300"
                                }`}
                              >
                                {row.method}
                              </span>
                            </td>
                            <td className="py-1.5 px-2 sm:px-3 text-right font-extrabold text-slate-900 whitespace-nowrap align-top sm:align-middle">
                              {showAmounts
                                ? row.amount === 0
                                  ? "헌물 (0원)"
                                  : formatKRW(row.amount)
                                : "••••••원"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 큰 사진 확대 팝업 */}
      <MemberPhotoLightbox
        member={isPhotoLightboxOpen ? member : null}
        groupLabel={
          member.status === "새가족"
            ? newcomerWeekLabel
            : group?.name ?? getMemberStatusLabel(member.status)
        }
        onClose={() => setIsPhotoLightboxOpen(false)}
      />
    </div>

    {/* 성도 개인 교적 카드 A4 인쇄 모달 */}
    <MemberCardPrintModal
      isOpen={isCardPrintOpen}
      member={member}
      onClose={() => setIsCardPrintOpen(false)}
    />
    </>
  );
}
