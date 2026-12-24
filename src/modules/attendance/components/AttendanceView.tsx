"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sun,
  BookOpenCheck,
  CalendarOff,
  Check,
  GraduationCap,
  Grid2x2Check,
  CheckSquare,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  UserX,
  X,
  ArrowUpDown,
  Plane,
  UserPlus,
} from "lucide-react";
import {
  useChurchStore,
  formatDotDate,
  formatShortDate,
  formatNewcomerWeekLabel,
  getAfternoonDateSummary,
  getNewcomerWeekCount,
  isEligibleForAttendance,
} from "@/lib/mock-store";
import { DateBadgePicker } from "@/components/DateBadgePicker";
import { useSundaySelection, useTodayISO } from "@/lib/use-today";
import { PageTitle } from "@/components/PageTitle";
import {
  UI_DATE_SHORTCUT_BTN,
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TABLE_CTRL_BTN,
  UI_TABLE_SEGMENT_GROUP,
  UI_TABLE_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_ICON,
  UI_TOOLBAR_SELECT,
} from "@/lib/ui-tokens";
import {
  getSafeCellGroupStyle,
  isCellGroupLeader,
  isNewcomerTeamGroup,
  putLeadersFirst,
} from "@/modules/groups";
import { ProgramStampBoard } from "@/modules/programs";
import { ConfirmDialog } from "@/modules/settings/components/ConfirmDialog";
import { getAbsenteeGroupId, type Member } from "@/modules/members/types";
import {
  formatMemberRole,
  getMemberRoleRank,
  getRoleRank,
  isClergyRole,
  PASTOR_FAMILY_LABEL,
  UNASSIGNED_GROUP_LABEL,
} from "@/modules/members/roles";
import type { ChurchSettings } from "@/modules/settings/types";
import {
  defaultAfternoonTarget,
  nextOpenLesson,
  type AfternoonTarget,
} from "../afternoon-default";
import {
  AFTERNOON_OFF_LABEL,
  getAfternoonOffMap,
  isAttendanceLocked,
  type AttendanceService,
} from "../types";
import { projectTrackSessions, trackLockService, type AttendanceTrack } from "../session-tracks";
import { countVisitors } from "../visitors";
import { AfternoonOffCard } from "./AfternoonOffCard";
import { AttendanceDoneButton, AttendanceStateText } from "./AttendanceDoneButton";
import { LeaderReportsPanel } from "./LeaderReportsPanel";
import { VisitorSection } from "./VisitorSection";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

type AttendanceTab = "morning" | "afternoon" | "program";
type AfternoonSubView = "check" | "board";
type AfternoonSortMode = "group" | "name" | "role";

// v2: 기본값을 `목장별`로 바꾸면서 키를 새로 씀 (예전 가나다순 저장값이 새 기본값을 덮지 않도록)
const AFTERNOON_SORT_STORAGE_KEY = "church-admin-afternoon-sort-v2";

/** 출석 완료 상태의 성도 카드: 누름·마우스 반응 없음 */
const LOCKED_CARD = "cursor-default pointer-events-none";
/** 출석 완료 상태의 결석 성도 카드 (종류와 관계없이 차분한 회색) */
const DONE_ABSENT_CARD = "bg-slate-100 border-slate-200 text-slate-500";

type RoleSettings = Pick<ChurchSettings, "memberRoles">;

/** 장결자 카드 — 주일 오전예배 · 오후예배(목장별 · 가나다순 · 직분순 · 하단 접기) 공통 따뜻한 앰버 톤 */
const ABSENTEE_CARD_STYLE = {
  present:
    "bg-amber-100/80 border-amber-400 ring-1 ring-amber-400/30 text-amber-950 shadow-2xs",
  idle: "bg-amber-50/70 border-amber-200 text-amber-800 hover:bg-amber-100/60",
  subPresent: "text-amber-800 font-medium",
  subIdle: "text-amber-700/80",
  circlePresent: "bg-amber-500 text-white",
  circleIdle: "border border-amber-300 bg-white",
};

/** 장결자 [장결] 배지 */
function AbsenteeTag() {
  return (
    <span className="shrink-0 text-[10px] font-extrabold px-1 py-px rounded border bg-amber-50 text-amber-800 border-amber-200 leading-tight">
      장결
    </span>
  );
}

/** 출석 인원 옆 한 줄 — 짧게 `활동 N명, 방문 N명`만. 좁으면 쉼표 뒤에서 줄이 바뀜 */
function AttendanceBasisText({ active, visitors }: { active: number; visitors: number }) {
  return (
    <>
      <span className="whitespace-nowrap">
        활동 {active}명{visitors > 0 && ","}
      </span>{" "}
      {visitors > 0 && <span className="whitespace-nowrap">방문 {visitors}명</span>}
    </>
  );
}

/** 출석 완료 옆 단추 — 방문자 칸을 열고 닫음. 고칠 수 없을 때는 적힌 방문자가 있어야 `방문자 보기`로 나옴 */
function VisitorToggleButton({
  open,
  count,
  editable,
  onToggle,
}: {
  open: boolean;
  count: number;
  editable: boolean;
  onToggle: () => void;
}) {
  if (!editable && count === 0) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`${UI_TOOLBAR_BTN} max-sm:px-2.5 border ${
        open
          ? "bg-indigo-50 text-indigo-900 border-indigo-400 ring-1 ring-indigo-400/25"
          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
      }`}
    >
      <UserPlus className={`${UI_TOOLBAR_ICON} text-indigo-600`} />
      {editable ? "방문자 추가" : "방문자 보기"}
    </button>
  );
}

function sortAfternoonMembers(
  list: Member[],
  sortMode: AfternoonSortMode,
  settings: RoleSettings
): Member[] {
  return [...list].sort((a, b) => {
    if (sortMode === "role") {
      const rankDiff = getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings);
      if (rankDiff !== 0) return rankDiff;
    }
    return a.name.localeCompare(b.name, "ko");
  });
}

/** 목회자 카드 정렬: 같은 가정끼리 나란히, 가정 안에서는 직분 순서 */
function sortClergyMembers(list: Member[], settings: RoleSettings): Member[] {
  const householdRank = new Map<string, number>();
  for (const m of list) {
    const r = getRoleRank(m.role, settings);
    const key = m.household || m.id;
    householdRank.set(key, Math.min(householdRank.get(key) ?? 999, r));
  }
  return [...list].sort((a, b) => {
    const ka = a.household || a.id;
    const kb = b.household || b.id;
    const hr = (householdRank.get(ka) ?? 999) - (householdRank.get(kb) ?? 999);
    if (hr !== 0) return hr;
    if (ka !== kb) return ka.localeCompare(kb, "ko");
    const rr = getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings);
    if (rr !== 0) return rr;
    return a.name.localeCompare(b.name, "ko");
  });
}

export function AttendanceView() {
  const tx = useLabelText();
  const searchParams = useSearchParams();
  const {
    members,
    cellGroups,
    programs,
    sundayMorningAttendance,
    afternoonSessions,
    attendanceVisitors,
    toggleSundayMorningAttendance,
    toggleAfternoonAttendance,
    switchAfternoonDateMode,
    setAfternoonOff,
    returnMemberToActive,
    setNewcomerStage,
    settings,
    access,
    attendanceLocks,
    setAttendanceLock,
  } = useChurchStore();

  const { secondaryOn, separate } = useServiceOptions();
  const [pickedTab, setActiveTab] = useState<AttendanceTab>("morning");
  // 교회 설정에서 숨긴 탭이 골라져 있으면 볼 수 있는 탭으로
  const activeTab: AttendanceTab =
    pickedTab === "afternoon" && !secondaryOn
      ? separate
        ? "program"
        : "morning"
      : pickedTab === "program" && !separate
      ? secondaryOn
        ? "afternoon"
        : "morning"
      : pickedTab;
  /** 보조 예배 · 양육 과정 탭이 다루는 기록 범위 (통합 운영이 기본) */
  const track: AttendanceTrack = !separate
    ? "integrated"
    : activeTab === "program"
    ? "program"
    : "service";

  // Morning tab state — 기본 날짜 = 이번 주일 (기록이 없어도 주일 00:00에 자동 전환)
  const todayISO = useTodayISO();
  const { thisSunday, date: morningDate, setDate: setMorningDate } = useSundaySelection();
  /** 단축 버튼: 이번 주일 + 오전 출석 기록이 있는 날짜 최신순 */
  const shortcutDates = useMemo(
    () =>
      [
        thisSunday,
        ...sundayMorningAttendance
          .map((r) => r.date)
          .filter((d) => d !== thisSunday && d <= todayISO)
          .sort((a, b) => b.localeCompare(a)),
      ].slice(0, 4),
    [sundayMorningAttendance, thisSunday, todayISO]
  );
  const [showPausedNewcomers, setShowPausedNewcomers] = useState(false);
  const [showAbsenteesMorning, setShowAbsenteesMorning] = useState(false);
  // 해외·기타 방문 체크 (기본 접힘)
  const [showOverseasMorning, setShowOverseasMorning] = useState(false);
  const [showOverseasAfternoon, setShowOverseasAfternoon] = useState(false);

  // Prompts when checking in 장결자 or 보류·중단 새가족
  const [returnPromptMember, setReturnPromptMember] = useState<Member | null>(
    null
  );
  const [resumeNewcomerMember, setResumeNewcomerMember] =
    useState<Member | null>(null);

  // Afternoon tab state
  const [afternoonSubView, setAfternoonSubView] =
    useState<AfternoonSubView>("check");
  const { date: serviceDate, setDate: setServiceDate } = useSundaySelection();
  // 분리 운영 양육 과정 탭: 기본은 오늘, 요일 상관없이 선택 (null = 오늘을 따라감)
  const [pickedProgramDate, setPickedProgramDate] = useState<string | null>(null);
  const afternoonDate = track === "program" ? pickedProgramDate ?? todayISO : serviceDate;
  const setAfternoonDate = (date: string) =>
    track === "program"
      ? setPickedProgramDate(date === todayISO ? null : date)
      : setServiceDate(date);
  /** 분리 운영 양육 과정 탭에서 체크하는 과정 (과정마다 따로 기록) */
  const [trackProgramId, setTrackProgramId] = useState<string | null>(null);
  const trackProgram =
    programs.find((p) => p.id === trackProgramId) ??
    programs.find((p) => p.status === "진행중") ??
    programs[0];
  const trackSessions = useMemo(
    () => projectTrackSessions(afternoonSessions, track, trackProgram?.id),
    [afternoonSessions, track, trackProgram?.id]
  );
  /** 직접 고른 과정·강의 — 고른 날짜에서만 유효, 그 외에는 날짜별 기본값 */
  const [picked, setPicked] = useState<
    (AfternoonTarget & { date: string; track: AttendanceTrack }) | null
  >(null);
  const setPickedTarget = (next: (AfternoonTarget & { date: string }) | null) =>
    setPicked(next && { ...next, track });
  const pickedHere =
    picked?.date === afternoonDate && picked.track === track ? picked : null;
  /** 이 날짜에 이미 기록이 있으면 화면은 항상 그 기록(강의·예배)을 보여 줌 */
  const hasRecordHere = useMemo(
    () => trackSessions.some((s) => s.date === afternoonDate && s.memberIds.length > 0),
    [trackSessions, afternoonDate]
  );
  const defaultTarget = useMemo((): AfternoonTarget => {
    const base = defaultAfternoonTarget(
      afternoonDate,
      trackSessions,
      track === "program" && trackProgram ? [trackProgram] : programs,
      afternoonSessions
    );
    return track === "integrated"
      ? base
      : { ...base, mode: track === "program" ? "program" : "general" };
  }, [afternoonDate, trackSessions, track, trackProgram, programs, afternoonSessions]);
  /** 단축 버튼: 양육 과정 탭은 오늘 + 이 과정이 기록된 날짜, 그 외에는 주일 */
  const trackShortcutDates = useMemo(
    () =>
      track !== "program"
        ? shortcutDates
        : [
            todayISO,
            ...Array.from(
              new Set(trackSessions.filter((s) => s.memberIds.length > 0).map((s) => s.date))
            )
              .filter((d) => d !== todayISO)
              .sort((a, b) => b.localeCompare(a)),
          ].slice(0, 4),
    [track, shortcutDates, todayISO, trackSessions]
  );
  const target: AfternoonTarget = hasRecordHere ? defaultTarget : pickedHere ?? defaultTarget;
  const afternoonMode = target.mode;
  /** 과정 선택·강의 번호·진도표에 보여 줄 과정 (기록된 과정과 다를 수 있음) */
  const selectedProgramId = pickedHere?.programId || target.programId;
  const [showAbsenteesAfternoon, setShowAbsenteesAfternoon] = useState(false);
  const [afternoonSort, setAfternoonSort] = useState<AfternoonSortMode>("group");

  // 마지막 선택한 오후예배 정렬 기준(가나다순 / 직분순) localStorage 복원
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(AFTERNOON_SORT_STORAGE_KEY);
      if (saved === "group" || saved === "role" || saved === "name") {
        setAfternoonSort(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChangeAfternoonSort = (mode: AfternoonSortMode) => {
    setAfternoonSort(mode);
    try {
      window.localStorage.setItem(AFTERNOON_SORT_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const viewParam = searchParams.get("view");
    if (tabParam === "afternoon") {
      setActiveTab("afternoon");
    } else if (tabParam === "program") {
      setActiveTab("program");
    } else if (tabParam === "morning") {
      setActiveTab("morning");
    }
    if (viewParam === "board") {
      setAfternoonSubView("board");
    }
  }, [searchParams]);

  // 출석 완료: 날짜·예배별 · 담임목사만 켜고 끔 (목장 리더의 본인 목장 입력은 막지 않음)
  const morningLocked = isAttendanceLocked(attendanceLocks, morningDate, "morning");
  const lockService = trackLockService(track, afternoonSessions, afternoonDate, trackProgram?.id);
  const afternoonLocked = isAttendanceLocked(attendanceLocks, afternoonDate, lockService);
  /** 이 주일 오전 출석을 리더가 완료한 목장 (확인용 표시) */
  const leaderDoneGroupIds = useMemo(
    () =>
      new Set(
        attendanceLocks
          .filter((l) => l.scope === "group" && l.service === "morning" && l.date === morningDate)
          .map((l) => l.groupId)
      ),
    [attendanceLocks, morningDate]
  );
  /** 오후예배 없음(휴회)으로 기록된 주일이면 사유, 아니면 undefined */
  const afternoonOffReason = useMemo(
    () => getAfternoonOffMap(trackSessions).get(afternoonDate),
    [trackSessions, afternoonDate]
  );
  const afternoonOff = afternoonOffReason !== undefined;
  /** 이미 체크된 오후예배 출석이 있을 때 띄우는 해제 확인창 */
  const [offConfirm, setOffConfirm] = useState<{
    date: string;
    count: number;
    /** count 가운데 방문자 */
    visitors: number;
  } | null>(null);

  /** 방문자 칸은 접어 두고 `방문자 추가`를 눌렀을 때만 엶. 탭·날짜를 바꾸거나 출석 완료를 누르면 다시 접음 */
  const [visitorPanelOpen, setVisitorPanelOpen] = useState(false);
  useEffect(() => {
    setVisitorPanelOpen(false);
  }, [activeTab, morningDate, afternoonDate, morningLocked, afternoonLocked]);
  const morningVisitorEditable = access.isAdmin && !morningLocked;
  const afternoonVisitorEditable = access.isAdmin && !afternoonLocked;

  const renderDoneButton = (service: AttendanceService) => {
    if (!access.isAdmin) return null;
    // 오후예배 없음 주일은 완료할 출석이 없음 (이미 완료된 날짜는 풀 수 있게 남겨 둠)
    if (service !== "morning" && afternoonOff && !afternoonLocked) return null;
    const date = service === "morning" ? morningDate : afternoonDate;
    return (
      <AttendanceDoneButton
        done={service === "morning" ? morningLocked : afternoonLocked}
        label={`${formatShortDate(date)} ${
          service === "morning"
            ? "주일 오전예배"
            : track === "program"
            ? trackProgram?.shortTitle ?? "양육 과정"
            : tx("오후예배")
        }`}
        onChange={(done) => setAttendanceLock({ date, service, locked: done })}
      />
    );
  };

  const activeProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? programs[0],
    [programs, selectedProgramId]
  );

  /** 실제로 체크되는 과정 */
  const targetProgram = programs.find((p) => p.id === target.programId) ?? programs[0];
  const isTargetProgram = activeProgram?.id === targetProgram?.id;
  const selectedLesson =
    targetProgram && target.lesson > targetProgram.totalLessons ? 1 : target.lesson;

  /** 강의 번호를 고르기 전 확인창 (이 날짜에 체크된 명단이 있거나, 다른 날짜에 기록된 강의일 때) */
  const [lessonMove, setLessonMove] = useState<{
    date: string;
    programId: string;
    lesson: number;
    /** 바꿀 강의가 이미 기록된 다른 날짜 */
    otherDate?: string;
  } | null>(null);

  const [batchToast, setBatchToast] = useState<string | null>(null);
  const showToast = (message: string, ms = 2600) => {
    setBatchToast(message);
    setTimeout(() => setBatchToast((cur) => (cur === message ? null : cur)), ms);
  };
  const openRecordedDate = (date: string, label: string) => {
    setPickedTarget(null);
    setAfternoonDate(date);
    if (date !== afternoonDate) {
      showToast(`${label}은 ${formatShortDate(date)}에 기록되어 있어 그날 명단을 열었습니다.`, 4000);
    }
  };

  const handleSelectProgram = (programId: string) => {
    if (track === "program") {
      setPickedTarget(null);
      setTrackProgramId(programId);
      return;
    }
    const existingSessions = trackSessions
      .filter((s) => s.type === "program" && s.programId === programId)
      .sort((a, b) => (b.lessonNumber ?? 0) - (a.lessonNumber ?? 0));
    const last = existingSessions[0]?.lessonNumber ? existingSessions[0] : null;
    if (last) {
      const title = programs.find((p) => p.id === programId)?.shortTitle ?? "과정";
      openRecordedDate(last.date, `${title} ${last.lessonNumber}강`);
    } else {
      setPickedTarget({ date: afternoonDate, mode: "program", programId, lesson: 1 });
    }
  };

  const handleSelectLesson = (lessonNum: number) => {
    if (!activeProgram) return;
    if (hasRecordHere && isTargetProgram && selectedLesson === lessonNum) return;
    const otherDate = trackSessions
      .filter(
        (s) =>
          s.type === "program" &&
          s.programId === activeProgram.id &&
          s.lessonNumber === lessonNum &&
          s.memberIds.length > 0
      )
      .map((s) => s.date)
      .sort()
      .at(-1);
    if (!afternoonLocked && (hasRecordHere || (otherDate && otherDate !== afternoonDate))) {
      // 명단을 조용히 옮기거나 다른 날짜로 넘어가지 않고 먼저 물어봄
      setLessonMove({
        date: afternoonDate,
        programId: activeProgram.id,
        lesson: lessonNum,
        otherDate,
      });
    } else if (otherDate) {
      openRecordedDate(otherDate, `${lessonNum}강`);
    } else {
      setPickedTarget({
        date: afternoonDate,
        mode: "program",
        programId: activeProgram.id,
        lesson: lessonNum,
      });
    }
  };

  // 날짜 변경: 그날 기록이 있으면 그 기록대로, 없으면 직접 골라 둔 과정을 이어 가되
  // 이미 다른 날짜에 기록된 강의는 다음 강의로 넘김 (지난 도장이 지워지지 않게)
  const handleChangeAfternoonDate = (nextDate: string) => {
    const hasRecord = trackSessions.some(
      (s) => s.date === nextDate && s.memberIds.length > 0
    );
    if (pickedHere && !hasRecordHere && !hasRecord) {
      const lesson =
        pickedHere.mode === "general"
          ? pickedHere.lesson
          : nextOpenLesson(targetProgram, afternoonSessions, selectedLesson - 1);
      setPickedTarget(lesson ? { ...pickedHere, lesson, date: nextDate } : null);
    } else {
      setPickedTarget(null);
    }
    setAfternoonDate(nextDate);
  };

  // 양육과정 <-> 일반 오후예배 전환 시 체크 명단 자동 인계
  const handleSwitchAfternoonMode = (targetType: "program" | "general") => {
    // 이미 양육 과정으로 기록된 날짜의 강의 번호는 아래 강의 버튼으로만 바꿈
    if (hasRecordHere && targetType === "program" && afternoonMode === "program") return;
    const lesson = isTargetProgram
      ? selectedLesson
      : nextOpenLesson(activeProgram, afternoonSessions) ?? 1;
    setPickedTarget({
      date: afternoonDate,
      mode: targetType,
      programId: activeProgram?.id ?? "",
      lesson,
    });
    if (targetType === "general") {
      switchAfternoonDateMode({
        date: afternoonDate,
        targetType: "general",
        track,
      });
    } else if (activeProgram) {
      switchAfternoonDateMode({
        date: afternoonDate,
        targetType: "program",
        programId: activeProgram.id,
        lessonNumber: lesson,
        track,
      });
    }
  };

  const offTrack = track === "service" ? "service" : "integrated";
  const markAfternoonOff = (date: string) => {
    setPickedTarget(null);
    setAfternoonOff({ date, off: true, track: offTrack });
  };
  // 오후예배 없음: 이미 체크된 출석이 있으면 확인을 받은 뒤에만 정리
  const handleSelectAfternoonOff = () => {
    if (afternoonOff) return;
    const checked = new Set(
      trackSessions.filter((s) => s.date === afternoonDate).flatMap((s) => s.memberIds)
    );
    const count = checked.size + afternoonVisitorCount;
    if (count > 0) {
      setOffConfirm({ date: afternoonDate, count, visitors: afternoonVisitorCount });
    }
    else markAfternoonOff(afternoonDate);
  };
  const handleRevertAfternoonOff = () => {
    setPickedTarget(null);
    setAfternoonOff({ date: afternoonDate, off: false, track: offTrack });
  };

  // Dedicated 새가족팀 group vs Regular cell groups (1~4목장)
  const newcomerTeamGroup = useMemo(
    () => cellGroups.find((g) => isNewcomerTeamGroup(g)),
    [cellGroups]
  );
  const regularCellGroups = useMemo(
    () => cellGroups.filter((g) => !isNewcomerTeamGroup(g)),
    [cellGroups]
  );

  // 목회자: 출석 중인 교역자 직분(목사·사모·강도사·전도사) — 목장 배정과 무관하게 별도 카드
  const clergyMembers = useMemo(
    () =>
      sortClergyMembers(
        members.filter(
          (m) => m.status === "출석" && isClergyRole(m.role, settings)
        ),
        settings
      ),
    [members, settings]
  );
  const clergyIdSet = useMemo(
    () => new Set(clergyMembers.map((m) => m.id)),
    [clergyMembers]
  );

  // Partition members strictly excluding 소천, 이명/휴적, 미정착(방문종료)
  const newcomerHelpers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === "출석" &&
          !clergyIdSet.has(m.id) &&
          newcomerTeamGroup &&
          m.cellGroupId === newcomerTeamGroup.id
      ),
    [members, newcomerTeamGroup, clergyIdSet]
  );

  const activeNewcomers = useMemo(
    () =>
      members.filter(
        (m) => m.status === "새가족" && m.newcomerStage !== "보류·중단"
      ),
    [members]
  );

  const pausedNewcomers = useMemo(
    () =>
      members.filter(
        (m) => m.status === "새가족" && m.newcomerStage === "보류·중단"
      ),
    [members]
  );

  const regularMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === "출석" &&
          !clergyIdSet.has(m.id) &&
          (!newcomerTeamGroup || m.cellGroupId !== newcomerTeamGroup.id)
      ),
    [members, newcomerTeamGroup, clergyIdSet]
  );

  const absenteeMembers = useMemo(
    () => members.filter((m) => m.status === "장결자"),
    [members]
  );

  // 장결자 → 소속 목장 카드 맨 아래 (은은한 앰버 + [장결]) · 소속 목장이 없으면 하단 접기 구역
  const absenteesByGroup = useMemo(() => {
    const regularIds = new Set(regularCellGroups.map((g) => g.id));
    const map = new Map<string, Member[]>();
    for (const m of absenteeMembers) {
      const gid = getAbsenteeGroupId(m);
      if (!gid || !regularIds.has(gid) || isClergyRole(m.role, settings)) continue;
      map.set(gid, [...(map.get(gid) ?? []), m]);
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    return map;
  }, [absenteeMembers, regularCellGroups, settings]);
  const unhomedAbsentees = useMemo(() => {
    const homed = new Set(
      Array.from(absenteesByGroup.values()).flatMap((list) => list.map((m) => m.id))
    );
    return absenteeMembers.filter((m) => !homed.has(m.id));
  }, [absenteeMembers, absenteesByGroup]);

  // 해외·기타: 일반 목장 출석부·출석률 분모 제외, 맨 아래 접기식 방문 체크
  const overseasMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === "해외·기타")
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [members]
  );

  // 오후예배용 통합 활동 성도 (가나다순 / 직분순 정렬 지원, 제목줄 없이 카드 순서만 변경)
  const unifiedAfternoonMembers = useMemo(() => {
    const active = members.filter(
      (m) =>
        m.status === "출석" ||
        (m.status === "새가족" && m.newcomerStage !== "보류·중단")
    );
    return sortAfternoonMembers(
      active,
      afternoonSort === "group" ? "name" : afternoonSort,
      settings
    );
  }, [members, afternoonSort, settings]);

  // 오후 하단 장결자 접기 구역: 목장별은 소속 목장 없는 장결자만, 가나다순·직분순은 장결자 전원
  const sortedAbsenteeAfternoon = useMemo(
    () =>
      sortAfternoonMembers(
        afternoonSort === "group" ? unhomedAbsentees : absenteeMembers,
        afternoonSort === "group" ? "name" : afternoonSort,
        settings
      ),
    [absenteeMembers, unhomedAbsentees, afternoonSort, settings]
  );

  const activeTotalCount =
    newcomerHelpers.length +
    activeNewcomers.length +
    regularMembers.length +
    clergyMembers.length;

  // 목장별 카드: 실제 그 목장 소속(cellGroupId 정확히 일치)만 표시
  const membersByRegularCell = useMemo(() => {
    return regularCellGroups.map((group) => ({
      group,
      // 목장 리더(목자)는 항상 맨 앞
      members: putLeadersFirst(
        regularMembers.filter((m) => m.cellGroupId === group.id),
        group.leaderName
      ),
    }));
  }, [regularCellGroups, regularMembers]);

  // 미배정: 교역자가 아닌 출석 성도 중 목장이 비어 있거나 없는 목장을 가리키는 경우 (미성년 자녀 등) → 맨 끝 별도 카드
  const unassignedMembers = useMemo(() => {
    const regularIds = new Set(regularCellGroups.map((g) => g.id));
    return regularMembers
      .filter((m) => !m.cellGroupId || !regularIds.has(m.cellGroupId))
      .sort(
        (a, b) =>
          (a.household || "").localeCompare(b.household || "", "ko") ||
          a.name.localeCompare(b.name, "ko")
      );
  }, [regularCellGroups, regularMembers]);

  // 오후예배 `목장별`: 오전예배와 같은 규칙 — 목회자 1곳 + 교회 설정 목장 순서(새가족팀은 섬김이+새가족) + 미배정
  const afternoonGroupSections = useMemo(() => {
    type Sec = {
      key: string;
      title: string;
      subtitle?: string;
      leaderName?: string;
      dot: string;
      frame: string;
      dashed?: boolean;
      members: Member[];
      /** 소속 장결자 (카드 맨 아래 · 인원 분모 제외) */
      absentees?: Member[];
    };
    const byName = (a: Member, b: Member) => a.name.localeCompare(b.name, "ko");
    const secs: Sec[] = [];
    // 1) 새가족팀 (오전예배처럼 맨 앞 왼쪽)
    if (newcomerTeamGroup) {
      const style = getSafeCellGroupStyle(newcomerTeamGroup.color);
      secs.push({
        key: newcomerTeamGroup.id,
        title: newcomerTeamGroup.name,
        subtitle: `${tx("리더 ")}${newcomerTeamGroup.leaderName || "-"}`,
        leaderName: newcomerTeamGroup.leaderName,
        dot: style.dot,
        frame: style.frame,
        members: [
          ...putLeadersFirst(newcomerHelpers, newcomerTeamGroup.leaderName),
          ...[...activeNewcomers].sort(byName),
        ],
      });
    } else if (activeNewcomers.length > 0) {
      secs.push({
        key: "newcomers",
        title: "새가족",
        dot: "bg-emerald-500",
        frame: "border-emerald-300",
        members: [...activeNewcomers].sort(byName),
      });
    }
    // 2) 목회자 (맨 윗줄 오른쪽)
    if (clergyMembers.length > 0) {
      secs.push({
        key: "clergy",
        title: PASTOR_FAMILY_LABEL,
        subtitle: "교역자",
        dot: "bg-violet-500",
        frame: "border-violet-300",
        members: clergyMembers,
      });
    }
    // 3) 교회 설정 목장 순서
    for (const { group, members: gm } of membersByRegularCell) {
      const style = getSafeCellGroupStyle(group.color);
      secs.push({
        key: group.id,
        title: group.name,
        subtitle: `${tx("리더 ")}${group.leaderName || "-"}`,
        leaderName: group.leaderName,
        dot: style.dot,
        frame: style.frame,
        members: gm,
        absentees: absenteesByGroup.get(group.id) ?? [],
      });
    }
    // 4) 미배정
    if (unassignedMembers.length > 0) {
      secs.push({
        key: "unassigned",
        title: UNASSIGNED_GROUP_LABEL,
        subtitle: tx("목장 미배정 출석 성도"),
        dot: "bg-slate-400",
        frame: "border-slate-400",
        dashed: true,
        members: unassignedMembers,
      });
    }
    return secs;
  }, [
    clergyMembers,
    cellGroups,
    newcomerHelpers,
    activeNewcomers,
    membersByRegularCell,
    newcomerTeamGroup,
    unassignedMembers,
    absenteesByGroup,
    tx,
  ]);

  const eligibleIds = useMemo(
    () =>
      new Set(
        members
          .filter((m) => isEligibleForAttendance(m.status))
          .map((m) => m.id)
      ),
    [members]
  );

  const morningPresentSet = useMemo(() => {
    const rec = sundayMorningAttendance.find((r) => r.date === morningDate);
    return new Set((rec?.memberIds ?? []).filter((id) => eligibleIds.has(id)));
  }, [sundayMorningAttendance, morningDate, eligibleIds]);

  // 인원에는 방문자를 더하고, 출석률은 성도만으로 계산
  const morningVisitorCount = countVisitors(attendanceVisitors, morningDate, "morning");
  const morningCount = morningPresentSet.size + morningVisitorCount;
  const morningRate =
    activeTotalCount > 0
      ? Math.round((morningPresentSet.size / activeTotalCount) * 100)
      : 0;

  // 오후예배 선택 날짜(afternoonDate)의 당일 오전 출석자 집합 (오후예배 카드 표시 및 일괄 체크용)
  const afternoonDayMorningSet = useMemo(() => {
    const rec = sundayMorningAttendance.find((r) => r.date === afternoonDate);
    return new Set((rec?.memberIds ?? []).filter((id) => eligibleIds.has(id)));
  }, [sundayMorningAttendance, afternoonDate, eligibleIds]);

  /** 방문자는 보조 예배에만 기록 (따로 기록하는 양육 과정에는 없음) */
  const afternoonVisitorCount =
    track === "program" ? 0 : countVisitors(attendanceVisitors, afternoonDate, "afternoon");

  // 선택한 날짜의 오후예배·양육과정 통합 기록 상태 (성도 ID 중복 제거 기준)
  const afternoonDateSummary = useMemo(
    () =>
      getAfternoonDateSummary(
        afternoonDate,
        // 과정 탭의 기록은 예배 통계 대상이 아니므로 이 화면 집계에서만 구분 키를 뗌
        track === "program"
          ? trackSessions.map((s) => ({ ...s, serviceType: undefined }))
          : trackSessions,
        programs,
        eligibleIds,
        tx,
        afternoonVisitorCount
      ),
    [afternoonDate, trackSessions, track, programs, eligibleIds, tx, afternoonVisitorCount]
  );

  const afternoonPresentSet = useMemo(
    () => new Set(afternoonDateSummary.memberIds),
    [afternoonDateSummary]
  );

  const afternoonCount = afternoonDateSummary.count;

  const selectedLessonObj = targetProgram?.lessons.find(
    (l) => l.number === selectedLesson
  );

  const afternoonTitle = afternoonOff
    ? tx(AFTERNOON_OFF_LABEL)
    : afternoonMode === "program"
      ? `${targetProgram?.shortTitle} ${selectedLesson}강 출석`
      : track === "service"
        ? tx("오후예배 출석")
        : tx("일반 오후예배 출석");

  const showBoard = track !== "service" && afternoonSubView === "board";

  const handleToggleMorning = (member: Member) => {
    // (해외·기타 방문 체크는 상태 변경 확인 없이 출석만 기록)
    if (morningLocked) return;
    const wasPresent = morningPresentSet.has(member.id);
    toggleSundayMorningAttendance(morningDate, member.id);
    if (member.status === "장결자" && !wasPresent) {
      setResumeNewcomerMember(null);
      setReturnPromptMember(member);
    } else if (
      member.status === "새가족" &&
      member.newcomerStage === "보류·중단" &&
      !wasPresent
    ) {
      setReturnPromptMember(null);
      setResumeNewcomerMember(member);
    }
  };

  const handleToggleAfternoon = (member: Member) => {
    if (afternoonLocked) return;
    const wasPresent = afternoonPresentSet.has(member.id);
    // 모두 해제해도 지금 강의가 그대로 선택되어 있도록 고정
    setPickedTarget({
      date: afternoonDate,
      mode: afternoonMode,
      programId: targetProgram?.id ?? "",
      lesson: selectedLesson,
    });
    toggleAfternoonAttendance({
      date: afternoonDate,
      type: afternoonMode,
      programId: afternoonMode === "program" ? targetProgram?.id : undefined,
      lessonNumber: afternoonMode === "program" ? selectedLesson : undefined,
      memberId: member.id,
      track,
    });
    if (member.status === "장결자" && !wasPresent) {
      setResumeNewcomerMember(null);
      setReturnPromptMember(member);
    }
  };

  const handleConfirmReturnToActive = () => {
    if (!returnPromptMember) return;
    returnMemberToActive(returnPromptMember.id);
    setReturnPromptMember(null);
  };

  const handleConfirmResumeNewcomer = () => {
    if (!resumeNewcomerMember) return;
    setNewcomerStage(resumeNewcomerMember.id, "진행중");
    setResumeNewcomerMember(null);
  };

  // Pastel card renderer for Morning Newcomer Helpers (Amber) / Newcomers (Emerald) / Regular (Teal) / Absentee (Amber)
  const renderMorningCard = (
    member: Member,
    variant:
      | "helper"
      | "newcomer"
      | "regular"
      | "absentee"
      | "clergy"
      | "unassigned"
      | "overseas",
    isLeader = false
  ) => {
    const present = morningPresentSet.has(member.id);
    const weekCount =
      variant === "newcomer"
        ? getNewcomerWeekCount(member.id, sundayMorningAttendance)
        : 0;
    // 해외·기타는 기존 목장 이름을 함께 표시 (장결자는 소속 목장 카드 안에 있으므로 직분만)
    const prevGroup =
      variant === "overseas" && member.previousGroupId
        ? cellGroups.find((g) => g.id === member.previousGroupId)?.name
        : undefined;

    const subtitle =
      variant === "newcomer"
        ? formatNewcomerWeekLabel(weekCount)
        : prevGroup
        ? `${formatMemberRole(member)} · 기존 ${prevGroup}`
        : variant === "unassigned" && member.household
        ? `${formatMemberRole(member)} · ${member.household}`
        : formatMemberRole(member);

    const styleMap = {
      helper: {
        present:
          "bg-amber-50 border-amber-400 ring-1 ring-amber-400/25 text-amber-950 shadow-2xs",
        idle: "bg-slate-50/70 border-amber-300 text-slate-700 hover:bg-amber-50/60",
        subPresent: "text-amber-700",
        subIdle: "text-slate-500",
        circlePresent: "bg-amber-500 text-white",
        circleIdle: "border border-amber-300 bg-white",
      },
      newcomer: {
        present:
          "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400/25 text-emerald-950 shadow-2xs",
        idle: "bg-slate-50/70 border-emerald-300 text-slate-700 hover:bg-emerald-50/60",
        subPresent: "text-emerald-700 font-semibold",
        subIdle: "text-emerald-700/80 font-medium",
        circlePresent: "bg-emerald-500 text-white",
        circleIdle: "border border-emerald-300 bg-white",
      },
      regular: {
        present:
          "bg-teal-50 border-teal-400 ring-1 ring-teal-400/25 text-teal-950 shadow-2xs",
        idle: "bg-slate-50/70 border-slate-300 text-slate-700 hover:bg-slate-100",
        subPresent: "text-teal-700",
        subIdle: "text-slate-500",
        circlePresent: "bg-teal-600 text-white",
        circleIdle: "border border-slate-300 bg-white",
      },
      absentee: ABSENTEE_CARD_STYLE,
      overseas: {
        present:
          "bg-sky-50 border-sky-400 ring-1 ring-sky-400/25 text-sky-950 shadow-2xs",
        idle: "bg-sky-50/40 border-sky-200 text-slate-700 hover:bg-sky-50",
        subPresent: "text-sky-800",
        subIdle: "text-sky-700/80",
        circlePresent: "bg-sky-500 text-white",
        circleIdle: "border border-sky-300 bg-white",
      },
      clergy: {
        present:
          "bg-violet-50 border-violet-400 ring-1 ring-violet-400/25 text-violet-950 shadow-2xs",
        idle: "bg-slate-50/70 border-violet-300 text-slate-700 hover:bg-violet-50/60",
        subPresent: "text-violet-700 font-semibold",
        subIdle: "text-violet-700/85 font-medium",
        circlePresent: "bg-violet-600 text-white",
        circleIdle: "border border-violet-300 bg-white",
      },
      unassigned: {
        present:
          "bg-teal-50 border-teal-400 ring-1 ring-teal-400/25 text-teal-950 shadow-2xs",
        idle: "bg-slate-50/70 border-dashed border-slate-400 text-slate-700 hover:bg-slate-100",
        subPresent: "text-teal-700",
        subIdle: "text-slate-500",
        circlePresent: "bg-teal-600 text-white",
        circleIdle: "border border-slate-300 bg-white",
      },
    }[variant];

    return (
      <button
        key={member.id}
        type="button"
        onClick={() => handleToggleMorning(member)}
        disabled={morningLocked}
        aria-pressed={present}
        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all active:scale-[0.98] ${
          present ? styleMap.present : morningLocked ? DONE_ABSENT_CARD : styleMap.idle
        } ${morningLocked ? LOCKED_CARD : ""}`}
      >
        <div className="min-w-0">
          <p className="text-sm font-bold truncate flex items-center gap-1">
            <span className="truncate">{member.name}</span>
            {isLeader && (
              <span className="shrink-0 text-[10px] font-extrabold px-1 py-px rounded bg-teal-700 text-white leading-tight">
                {tx("리더")}
              </span>
            )}
            {variant === "absentee" && <AbsenteeTag />}
          </p>
          <p
            className={`text-[13px] truncate mt-0.5 ${
              present ? styleMap.subPresent : morningLocked ? "" : styleMap.subIdle
            }`}
          >
            {subtitle}
          </p>
        </div>
        {!morningLocked && (
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              present ? styleMap.circlePresent : styleMap.circleIdle
            }`}
          >
            {present && <Check className="w-3 h-3 stroke-[3]" />}
          </div>
        )}
      </button>
    );
  };

  const handleBatchCheckMorningAttendees = () => {
    if (afternoonLocked) return;
    const targets = unifiedAfternoonMembers.filter(
      (m) =>
        afternoonDayMorningSet.has(m.id) && !afternoonPresentSet.has(m.id)
    );
    if (targets.length === 0) {
      const msg =
        afternoonDayMorningSet.size === 0
          ? `${formatShortDate(afternoonDate)} 주일 오전 출석 기록이 없습니다.`
          : "당일 오전 출석자가 이미 모두 체크되어 있습니다.";
      setBatchToast(msg);
      setTimeout(() => setBatchToast(null), 2600);
      return;
    }
    for (const m of targets) {
      toggleAfternoonAttendance({
        date: afternoonDate,
        type: afternoonMode,
        programId: afternoonMode === "program" ? targetProgram?.id : undefined,
        lessonNumber: afternoonMode === "program" ? selectedLesson : undefined,
        memberId: m.id,
        track,
      });
    }
    setBatchToast(
      `${formatShortDate(afternoonDate)} 오전 출석자 ${targets.length}명이 일괄 체크되었습니다.`
    );
    setTimeout(() => setBatchToast(null), 2600);
  };

  // Gentle pastel card for Afternoon Worship (uniform for all members, no newcomer/helper split)
  // 장결자 카드는 주일 오전예배와 100% 같은 앰버 톤 (ABSENTEE_CARD_STYLE)
  const renderAfternoonCard = (
    member: Member,
    isLeader = false,
    variant: "normal" | "absentee" | "overseas" = member.status === "장결자"
      ? "absentee"
      : "normal"
  ) => {
    const present = afternoonPresentSet.has(member.id);
    const attendedMorning = afternoonDayMorningSet.has(member.id);
    const isAbsentee = variant === "absentee";
    return (
      <button
        key={member.id}
        type="button"
        onClick={() => handleToggleAfternoon(member)}
        disabled={afternoonLocked}
        aria-pressed={present}
        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all active:scale-[0.98] ${
          afternoonLocked && !present
            ? DONE_ABSENT_CARD
            : isAbsentee
            ? present
              ? ABSENTEE_CARD_STYLE.present
              : ABSENTEE_CARD_STYLE.idle
            : present
            ? "bg-sky-50 border-sky-400 ring-1 ring-sky-400/25 text-slate-900 shadow-2xs"
            : variant === "overseas"
            ? "bg-sky-50/40 border-sky-200 text-slate-700 hover:bg-sky-50"
            : "bg-slate-50/70 border-slate-300 text-slate-700 hover:bg-slate-100"
        } ${afternoonLocked ? LOCKED_CARD : ""}`}
      >
        <div className="min-w-0">
          {/* 1줄: 이름 + 리더 · 2줄: 직분 + ● 오전 (3열에서도 줄바꿈·겹침 없이) */}
          <p className="text-sm font-bold flex items-center gap-1 min-w-0 whitespace-nowrap">
            <span className="truncate">{member.name}</span>
            {isLeader && (
              <span className="shrink-0 text-[10px] font-extrabold px-1 py-px rounded bg-sky-700 text-white leading-tight">
                {tx("리더")}
              </span>
            )}
            {isAbsentee && <AbsenteeTag />}
          </p>
          <p className="text-[13px] mt-0.5 flex items-center gap-1 min-w-0 whitespace-nowrap">
            <span
              className={`truncate ${
                afternoonLocked && !present
                  ? ""
                  : isAbsentee
                  ? present
                    ? ABSENTEE_CARD_STYLE.subPresent
                    : ABSENTEE_CARD_STYLE.subIdle
                  : present
                  ? "text-sky-700 font-medium"
                  : "text-slate-500"
              }`}
            >
              {formatMemberRole(member)}
            </span>
            {attendedMorning && (
              <span
                title="당일 주일 오전예배 출석"
                className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 leading-none"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                오전
              </span>
            )}
          </p>
        </div>
        {!afternoonLocked && (
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isAbsentee
                ? present
                  ? ABSENTEE_CARD_STYLE.circlePresent
                  : ABSENTEE_CARD_STYLE.circleIdle
                : present
                ? "bg-sky-500 text-white"
                : "border border-slate-300 bg-white"
            }`}
          >
            {present && <Check className="w-3 h-3 stroke-[3]" />}
          </div>
        )}
      </button>
    );
  };

  /** 해외·기타 방문 체크 (기본 접힘) — 귀국·방문 시 펼쳐서 체크, 출석률 분모에는 넣지 않음 */
  const renderOverseasSection = (tab: "morning" | "afternoon") => {
    if (overseasMembers.length === 0) return null;
    const open = tab === "morning" ? showOverseasMorning : showOverseasAfternoon;
    const setOpen = tab === "morning" ? setShowOverseasMorning : setShowOverseasAfternoon;
    const presentSet = tab === "morning" ? morningPresentSet : afternoonPresentSet;
    const presentCount = overseasMembers.filter((m) => presentSet.has(m.id)).length;
    return (
      <section className="bg-sky-50/30 rounded-2xl border border-sky-200/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-sky-50/70 transition-colors"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center">
              <Plane className="w-3.5 h-3.5" />
            </div>
            <span className="text-sm font-bold text-sky-950">
              해외·기타 방문 체크 ({overseasMembers.length}명)
            </span>
            <span className="text-xs text-sky-700 hidden sm:inline">
              귀국·방문 시 펼쳐서 체크 · 출석률 분모 제외
            </span>
          </div>
          <div className="flex items-center gap-2">
            {presentCount > 0 && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 tabular-nums">
                방문 {presentCount}명
              </span>
            )}
            {open ? (
              <ChevronUp className="w-4 h-4 text-sky-700" />
            ) : (
              <ChevronDown className="w-4 h-4 text-sky-700" />
            )}
          </div>
        </button>
        {open && (
          <div className="p-4 pt-2 border-t border-sky-200/60 bg-white/75">
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {overseasMembers.map((member) =>
                tab === "morning"
                  ? renderMorningCard(member, "overseas")
                  : renderAfternoonCard(member, false, "overseas")
              )}
            </div>
          </div>
        )}
      </section>
    );
  };

  const topZonePresentCount =
    newcomerHelpers.filter((m) => morningPresentSet.has(m.id)).length +
    activeNewcomers.filter((m) => morningPresentSet.has(m.id)).length +
    pausedNewcomers.filter((m) => morningPresentSet.has(m.id)).length;

  return (
    <div className="w-full space-y-5">
      {batchToast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 rounded-xl bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
          {batchToast}
        </div>
      )}
      {/* 장결자 출석 시 복귀 확인 토스트 */}
      {returnPromptMember && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-40 rounded-2xl bg-slate-900 text-white p-4 shadow-2xl border border-slate-700 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-bold flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-emerald-400" />
                {returnPromptMember.name} 성도님이 출석 체크되었습니다
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                장결자에서 <strong>출석</strong> 상태로 복귀할까요?
                {returnPromptMember.previousGroupId && (
                  <>
                    {" "}
                    (기존{" "}
                    {cellGroups.find(
                      (g) => g.id === returnPromptMember.previousGroupId
                    )?.name ?? tx("목장")}
                    으로 자동 연결)
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReturnPromptMember(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setReturnPromptMember(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs font-semibold"
            >
              장결자 유지
            </button>
            <button
              type="button"
              onClick={handleConfirmReturnToActive}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 text-xs font-bold"
            >
              출석 상태로 복귀
            </button>
          </div>
        </div>
      )}

      {/* 보류·중단 새가족 재방문 시 진행중 전환 확인 토스트 */}
      {resumeNewcomerMember && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-40 rounded-2xl bg-slate-900 text-white p-4 shadow-2xl border border-slate-700 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                {resumeNewcomerMember.name} 새가족이 다시 방문하셨습니다
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                정착 단계를 <strong>보류·중단</strong>에서{" "}
                <strong>진행중</strong>으로 다시 이어갈까요?
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResumeNewcomerMember(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setResumeNewcomerMember(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs font-semibold"
            >
              유지
            </button>
            <button
              type="button"
              onClick={handleConfirmResumeNewcomer}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 text-xs font-bold"
            >
              진행중으로 재개
            </button>
          </div>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <PageTitle
          href="/attendance"
          subtitle="이름 카드를 눌러 원클릭으로 출석·해제합니다. (소천 · 이명/휴적 · 미정착은 자동 제외 · 해외·기타는 맨 아래 방문 체크)"
        />

        {/* Main Tab Switcher — 보조 예배·과정 탭이 모두 없으면(오전예배만) 숨김 */}
        <div
          className={`p-1 rounded-xl bg-slate-200/70 self-start sm:self-auto ${
            secondaryOn || separate ? "inline-flex" : "hidden"
          } ${
            // 탭이 3개일 때는 글자가 꺾이지 않게 한 줄 유지 (휴대폰은 아이콘 숨김)
            separate
              ? "shrink-0 max-w-full overflow-x-auto [&>button]:whitespace-nowrap max-sm:[&>button]:px-2.5 max-sm:[&_svg]:hidden"
              : ""
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab("morning")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              activeTab === "morning"
                ? "bg-white text-teal-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sun className="w-4 h-4" />
            주일 오전예배
          </button>
          {secondaryOn && (
            <button
              type="button"
              onClick={() => setActiveTab("afternoon")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "afternoon"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpenCheck className="w-4 h-4 text-sky-600" />
              {separate ? tx("오후예배") : tx("오후예배 · 양육 과정")}
            </button>
          )}
          {separate && (
            <button
              type="button"
              onClick={() => setActiveTab("program")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "program"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GraduationCap className="w-4 h-4 text-emerald-600" />
              양육 과정
            </button>
          )}
        </div>
      </div>

      {/* ================= TAB 1: SUNDAY MORNING ================= */}
      {activeTab === "morning" && (
        <div className="w-full space-y-5">
          {/* Control & Live Summary Bar (공통 44px 규격 · 오후예배 상단 1줄과 100% 동일) */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 xl:gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <DateBadgePicker
                value={morningDate}
                onChange={setMorningDate}
                ariaLabel="주일 오전 예배 날짜 선택"
                badgeText={
                  morningDate === thisSunday ? "최근" : undefined
                }
                tone="teal"
                fixedWidth
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {shortcutDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMorningDate(d)}
                    className={`${UI_DATE_SHORTCUT_BTN} ${
                      morningDate === d
                        ? "bg-teal-700 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                    }`}
                  >
                    {formatShortDate(d)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-stretch sm:items-center xl:justify-end gap-2">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 empty:hidden">
                <VisitorToggleButton
                  open={visitorPanelOpen}
                  count={morningVisitorCount}
                  editable={morningVisitorEditable}
                  onToggle={() => setVisitorPanelOpen((cur) => !cur)}
                />
                {renderDoneButton("morning")}
              </div>
              <div className="flex flex-wrap sm:flex-nowrap flex-1 xl:flex-none min-w-0 xl:shrink-0 items-center content-center justify-between gap-x-2.5 bg-teal-50/70 border border-teal-200/80 rounded-2xl px-2.5 sm:px-3.5 py-2 sm:py-2.5">
                <div>
                  <p className="text-[13px] font-semibold text-teal-700">
                    <AttendanceStateText
                      done={morningLocked}
                      before="주일 오전 출석"
                      after="주일 오전 출석 완료"
                    />
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    <AttendanceBasisText
                      active={activeTotalCount}
                      visitors={morningVisitorCount}
                    />
                  </p>
                </div>
                <div className="text-right whitespace-nowrap">
                  <span className="text-2xl sm:text-3xl font-extrabold text-teal-800 tabular-nums">
                    {morningCount}명
                  </span>
                  <span className="ml-1 text-xs font-bold text-teal-600 tabular-nums">
                    ({morningRate}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {visitorPanelOpen && (
            <VisitorSection
              key={morningDate}
              date={morningDate}
              service="morning"
              serviceLabel={`${formatShortDate(morningDate)} 주일 오전예배`}
              editable={morningVisitorEditable}
              onClose={() => setVisitorPanelOpen(false)}
            />
          )}

          {/* 목장별 출석 카드 (2열 그리드: 새가족팀 · 목회자 / 1목장 · 2목장 / … / 미배정) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {/* 첫 번째 목장 카드: 새가족팀 (1~4목장과 동일한 카드 크기)
                새가족팀을 삭제한 교회: 새가족이 있을 때만 '새가족' 카드로 표시, 없으면 숨김 */}
            {(() => {
              if (
                !newcomerTeamGroup &&
                activeNewcomers.length + pausedNewcomers.length === 0
              ) {
                return null;
              }
              const newcomerStyle = getSafeCellGroupStyle(
                newcomerTeamGroup?.color ?? "amber"
              );
              const helpersPresentCount = newcomerHelpers.filter((m) =>
                morningPresentSet.has(m.id)
              ).length;
              const activeNewcomersPresentCount = activeNewcomers.filter((m) =>
                morningPresentSet.has(m.id)
              ).length;
              const pausedNewcomersPresentCount = pausedNewcomers.filter((m) =>
                morningPresentSet.has(m.id)
              ).length;
              const activeTopPresentCount =
                helpersPresentCount + activeNewcomersPresentCount;
              const newcomerTeamTotalCount =
                newcomerHelpers.length + activeNewcomers.length;

              return (
                <section
                  className={`bg-white rounded-2xl border-[1.5px] ${newcomerStyle.frame} shadow-sm p-4 space-y-3`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-300">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${newcomerStyle.dot}`}
                      />
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {newcomerTeamGroup?.name ?? "새가족"}
                      </h2>
                      {newcomerTeamGroup && (
                        <span className="text-xs text-slate-400 truncate">
                          {tx("리더 ")}{newcomerTeamGroup.leaderName || "-"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 tabular-nums whitespace-nowrap">
                        {activeTopPresentCount} / {newcomerTeamTotalCount}명
                      </span>
                      {pausedNewcomersPresentCount > 0 && (
                        <span
                          title="보류·중단 새가족 중 금주 출석 인원"
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 tabular-nums whitespace-nowrap"
                        >
                          +보류 {pausedNewcomersPresentCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 위쪽 영역: 새가족 섬김이 (앰버/웜 파스텔) */}
                  {newcomerTeamGroup && (
                  <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-amber-800">
                        새가족 섬김이
                      </span>
                      <span className="text-[13px] font-medium text-slate-400">
                        {newcomerHelpers.length === 0
                          ? "배정된 섬김이 없음"
                          : `${helpersPresentCount} / ${newcomerHelpers.length}명`}
                      </span>
                    </div>
                    {newcomerHelpers.length === 0 ? null : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {newcomerHelpers.map((member) =>
                          renderMorningCard(member, "helper")
                        )}
                      </div>
                    )}
                  </div>

                  {/* 얇은 점선 구분선 1줄 */}
                  <div className="border-t border-dashed border-slate-300" />
                  </>
                  )}

                  {/* 아래쪽 영역: 새가족 (에메랄드/민트 파스텔 · 새가족 N주차 표시) */}
                  <div className="space-y-2">
                    {newcomerTeamGroup && (
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-emerald-800">
                        새가족
                      </span>
                      <span className="text-[13px] font-medium text-slate-400">
                        {activeNewcomers.length === 0
                          ? "진행 중인 새가족 없음"
                          : `${activeNewcomersPresentCount} / ${activeNewcomers.length}명`}
                      </span>
                    </div>
                    )}
                    {activeNewcomers.length === 0 ? null : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {activeNewcomers.map((member) =>
                          renderMorningCard(member, "newcomer")
                        )}
                      </div>
                    )}
                  </div>

                  {/* 카드 맨 아래: 보류·중단 새가족 슬림 접기/펼치기 링크 (기본 접힘) */}
                  {pausedNewcomers.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowPausedNewcomers((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
                      >
                        <span>보류·중단 {pausedNewcomers.length}명</span>
                        {pausedNewcomersPresentCount > 0 && (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 tabular-nums">
                            출석 {pausedNewcomersPresentCount}명
                          </span>
                        )}
                        {showPausedNewcomers ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                      {showPausedNewcomers && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                          {pausedNewcomers.map((member) =>
                            renderMorningCard(member, "newcomer")
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* 두 번째 카드: 목회자 (목사 · 사모 · 강도사 · 전도사 — 일반 목장과 분리) */}
            {clergyMembers.length > 0 && (
              <section className="bg-white rounded-2xl border-[1.5px] border-violet-300 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-violet-500" />
                    <h2 className="text-sm font-bold text-slate-900 truncate">
                      {PASTOR_FAMILY_LABEL}
                    </h2>
                    <span className="text-xs text-slate-400 truncate">
                      {tx("교역자 · 목장 배정 없음")}
                    </span>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0 tabular-nums">
                    {clergyMembers.filter((m) => morningPresentSet.has(m.id)).length}{" "}
                    / {clergyMembers.length}명
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {clergyMembers.map((member) =>
                    renderMorningCard(member, "clergy")
                  )}
                </div>
              </section>
            )}

            {/* 일반 목장 카드 (1목장 ~ 4목장 등) */}
            {membersByRegularCell.map(({ group, members: groupMembers }) => {
              const style = getSafeCellGroupStyle(group.color);
              const groupPresentCount = groupMembers.filter((m) =>
                morningPresentSet.has(m.id)
              ).length;
              // 소속 장결자: 카드 맨 아래 (출석률 분모 = 활동 목원만)
              const groupAbsentees = absenteesByGroup.get(group.id) ?? [];
              const absenteePresentCount = groupAbsentees.filter((m) =>
                morningPresentSet.has(m.id)
              ).length;

              return (
                <section
                  key={group.id}
                  className={`bg-white rounded-2xl border-[1.5px] ${style.frame} shadow-sm p-4 space-y-3`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`}
                      />
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {group.name}
                      </h2>
                      <span className="text-xs text-slate-400 truncate">
                        {tx("리더 ")}{group.leaderName || "-"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {leaderDoneGroupIds.has(group.id) && (
                        <span
                          title={tx("목장 리더가 본인 목장 출석을 완료했습니다")}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-300 bg-white text-slate-600 whitespace-nowrap"
                        >
                          {tx("리더 완료")}
                        </span>
                      )}
                      <span
                        title={tx("출석 / 활동 목원 (장결자는 분모 제외)")}
                        className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 tabular-nums whitespace-nowrap"
                      >
                        {groupPresentCount} / {groupMembers.length}명
                      </span>
                      {absenteePresentCount > 0 && (
                        <span
                          title="소속 장결자 중 금주 출석 인원 (출석률 분모 제외)"
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 tabular-nums whitespace-nowrap"
                        >
                          +장결 {absenteePresentCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {groupMembers.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">
                      배정된 출석 성도가 없습니다.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {groupMembers.map((member) =>
                        renderMorningCard(
                          member,
                          "regular",
                          isCellGroupLeader(member.name, group.leaderName)
                        )
                      )}
                    </div>
                  )}

                  {groupAbsentees.length > 0 && (
                    <div className="space-y-2 pt-0.5">
                      <div className="border-t border-dashed border-amber-200" />
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-bold text-amber-800">
                          장결자
                        </span>
                        <span className="text-[13px] font-medium text-amber-700/70">
                          출석 시 복귀 여부 확인 · 분모 제외
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {groupAbsentees.map((member) =>
                          renderMorningCard(member, "absentee")
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            {/* 맨 끝: 미배정 (교역자가 아닌 목장 미배정 출석 성도 — 미성년 자녀 등) */}
            {unassignedMembers.length > 0 && (
              <section className="bg-white rounded-2xl border-[1.5px] border-dashed border-slate-400 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-slate-400" />
                    <h2 className="text-sm font-bold text-slate-900 truncate">
                      {UNASSIGNED_GROUP_LABEL}
                    </h2>
                    <span className="text-xs text-slate-400 truncate">
                      {tx("목장 미배정 출석 성도 (교적 관리에서 목장 배정)")}
                    </span>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0 tabular-nums">
                    {unassignedMembers.filter((m) => morningPresentSet.has(m.id)).length}{" "}
                    / {unassignedMembers.length}명
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {unassignedMembers.map((member) =>
                    renderMorningCard(member, "unassigned")
                  )}
                </div>
              </section>
            )}
          </div>

          {/* 목장 리더 보고 (해당 주일 결석 사유 · 기도제목 실시간 연동) */}
          <LeaderReportsPanel date={morningDate} />

          {/* 3. 하단 접기/펼치기 장결자 구역 (소속 목장이 없는 장결자만) */}
          {unhomedAbsentees.length > 0 && (
            <section className="bg-amber-50/35 rounded-2xl border border-amber-200/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAbsenteesMorning((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-amber-50/70 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                    <UserX className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-bold text-amber-950">
                    {unhomedAbsentees.length === absenteeMembers.length
                      ? `장결자 (${unhomedAbsentees.length}명)`
                      : `${tx("소속 목장 없는 장결자 (")}${unhomedAbsentees.length}명)`}
                  </span>
                  <span className="text-xs text-amber-700 hidden sm:inline">
                    출석 체크 시 &apos;출석&apos; 상태 복귀 여부를 확인합니다
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    출석{" "}
                    {
                      unhomedAbsentees.filter((m) =>
                        morningPresentSet.has(m.id)
                      ).length
                    }
                    명
                  </span>
                  {showAbsenteesMorning ? (
                    <ChevronUp className="w-4 h-4 text-amber-700" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-700" />
                  )}
                </div>
              </button>

              {showAbsenteesMorning && (
                <div className="p-4 pt-2 border-t border-amber-200/60 bg-white/75">
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                    {unhomedAbsentees.map((member) =>
                      renderMorningCard(member, "absentee")
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 4. 맨 아래: 해외·기타 방문 체크 (기본 접힘 · 출석률 분모 제외) */}
          {renderOverseasSection("morning")}
        </div>
      )}

      {/* ================= TAB 2: AFTERNOON & PROGRAM (Soft Pastel UI) ================= */}
      {activeTab === "program" && !trackProgram && (
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm px-5 py-12 text-center text-sm font-semibold text-slate-500 break-keep">
          등록된 양육 과정이 없습니다. 교회 설정의 양육 과정 관리에서 과정을 먼저 추가해 주세요.
        </div>
      )}
      {(activeTab === "afternoon" || (activeTab === "program" && trackProgram)) && (
        <div className="w-full space-y-5">
          {/* Sub-view switcher + Program dropdown (공통 44px 규격) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className={`${UI_SEGMENT_GROUP} bg-white`}>
              <button
                type="button"
                onClick={() => setAfternoonSubView("check")}
                className={`${UI_SEGMENT_ITEM} gap-1.5 text-[14px] ${
                  !showBoard
                    ? "bg-slate-800 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <CheckSquare className={UI_TOOLBAR_ICON} />
                {track === "program" ? "과정 출석 체크" : tx("오후 출석 체크")}
              </button>
              {track !== "service" && (
                <button
                  type="button"
                  onClick={() => setAfternoonSubView("board")}
                  className={`${UI_SEGMENT_ITEM} gap-1.5 text-[14px] ${
                    showBoard
                      ? "bg-teal-700 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Grid2x2Check className={UI_TOOLBAR_ICON} />
                  도장형 진도표 ({activeProgram?.shortTitle ?? "과정"})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {programs.length > 0 && track !== "service" && (
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-slate-500 whitespace-nowrap">
                    과정 선택:
                  </span>
                  <select
                    value={activeProgram?.id ?? ""}
                    onChange={(e) => handleSelectProgram(e.target.value)}
                    className={UI_TOOLBAR_SELECT}
                  >
                    {programs.map((prog) => (
                      <option key={prog.id} value={prog.id}>
                        {prog.title} ({prog.totalLessons}주 · {prog.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!showBoard && (
                <div
                  className={`h-[44px] inline-flex items-center gap-1.5 text-[14px] px-3.5 rounded-xl border font-semibold tabular-nums whitespace-nowrap ${
                    afternoonDateSummary.mode === "program"
                      ? "bg-sky-50 border-sky-200 text-sky-900"
                      : afternoonDateSummary.mode === "general"
                      ? "bg-slate-100 border-slate-300 text-slate-800"
                      : "bg-white border-slate-300 text-slate-500"
                  }`}
                >
                  <Sparkles
                    className={`${UI_TOOLBAR_ICON} ${
                      afternoonDateSummary.mode === "program"
                        ? "text-sky-600"
                        : "text-teal-600"
                    }`}
                  />
                  <span>
                    {formatShortDate(afternoonDate)} 기록:{" "}
                    {afternoonDateSummary.mode === "none"
                      ? "아직 기록 없음"
                      : afternoonDateSummary.mode === "off"
                      ? `${tx(AFTERNOON_OFF_LABEL)}${afternoonOffReason ? ` (${afternoonOffReason})` : ""}`
                      : `${afternoonDateSummary.shortLabel} (${afternoonDateSummary.count}명)`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {showBoard && activeProgram ? (
            <ProgramStampBoard
              program={activeProgram}
              selectedDateForToggle={afternoonDate}
              track={track === "program" ? "program" : "integrated"}
            />
          ) : (
            <div className="w-full space-y-5">
              {/* Session Selector & Counter Card — 상단 첫 줄은 주일 오전예배와 100% 동일 양식 */}
              <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-3.5">
                {/* 공통 1줄: 날짜 선택 + 최근 주일 단축 버튼(44px) | 우측 실시간 출석 인원 카드 */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 xl:gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <DateBadgePicker
                      value={afternoonDate}
                      onChange={handleChangeAfternoonDate}
                      ariaLabel={
                        track === "program" ? "양육 과정 날짜 선택" : tx("오후예배 날짜 선택")
                      }
                      badgeText={
                        track === "program"
                          ? afternoonDate === todayISO
                            ? "오늘"
                            : undefined
                          : afternoonDate === thisSunday
                          ? "최근"
                          : undefined
                      }
                      tone="sky"
                      fixedWidth
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {trackShortcutDates.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleChangeAfternoonDate(d)}
                          className={`${UI_DATE_SHORTCUT_BTN} ${
                            afternoonDate === d
                              ? "bg-sky-700 text-white shadow-xs"
                              : "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                          }`}
                        >
                          {formatShortDate(d)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Soft Pastel Counter Box */}
                  <div className="flex items-stretch sm:items-center xl:justify-end gap-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 empty:hidden">
                      {track !== "program" && !afternoonOff && (
                        <VisitorToggleButton
                          open={visitorPanelOpen}
                          count={afternoonVisitorCount}
                          editable={afternoonVisitorEditable}
                          onToggle={() => setVisitorPanelOpen((cur) => !cur)}
                        />
                      )}
                      {renderDoneButton(lockService)}
                    </div>
                    <div className="flex flex-wrap sm:flex-nowrap flex-1 xl:flex-none min-w-0 xl:shrink-0 items-center content-center justify-between gap-x-2.5 bg-sky-50/70 border border-sky-200/90 rounded-2xl px-2.5 sm:px-3.5 py-2 sm:py-2.5">
                      <div>
                        <p className="text-[13px] font-semibold text-sky-800">
                          <AttendanceStateText
                            done={afternoonLocked}
                            before={afternoonTitle}
                            after={`${afternoonTitle} 완료`}
                          />
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {track === "program" || afternoonOff ? (
                            `${formatDotDate(afternoonDate)} 기준`
                          ) : (
                            <AttendanceBasisText
                              active={activeTotalCount}
                              visitors={afternoonVisitorCount}
                            />
                          )}
                        </p>
                      </div>
                      <div className="text-right whitespace-nowrap">
                        <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                          {afternoonOff ? "없음" : `${afternoonCount}명`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 오후 전용 컨트롤 영역 (얇은 구분선 아래 · 44px 규격) */}
                <div className="border-t border-slate-200 pt-3.5 space-y-2.5">
                  {track === "program" && (
                    <p className="text-[13px] text-slate-500 break-keep">
                      주일뿐 아니라 수·목·토 등 평일 날짜도 고를 수 있으며,{" "}
                      {secondaryOn ? tx("오후예배 출석과는") : "주일 예배 출석과는"} 따로 기록됩니다.
                    </p>
                  )}
                  <div
                    className={`flex flex-wrap items-center gap-2 ${
                      track === "program" ? "hidden" : ""
                    }`}
                  >
                    {activeProgram && track === "integrated" && (
                      <button
                        type="button"
                        onClick={() => handleSwitchAfternoonMode("program")}
                        disabled={afternoonLocked}
                        className={`${UI_TOOLBAR_BTN} border disabled:opacity-60 disabled:pointer-events-none ${
                          !afternoonOff && afternoonMode === "program"
                            ? "bg-sky-50 text-sky-900 border-sky-400 ring-1 ring-sky-400/25"
                            : "bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        양육 과정 ({activeProgram.title})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSwitchAfternoonMode("general")}
                      disabled={afternoonLocked}
                      className={`${UI_TOOLBAR_BTN} border disabled:opacity-60 disabled:pointer-events-none ${
                        !afternoonOff && afternoonMode === "general"
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {tx("일반 오후예배")}
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectAfternoonOff}
                      disabled={afternoonLocked}
                      aria-pressed={afternoonOff}
                      className={`${UI_TOOLBAR_BTN} border disabled:opacity-60 disabled:pointer-events-none ${
                        afternoonOff
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      <CalendarOff className={UI_TOOLBAR_ICON} />
                      {tx(AFTERNOON_OFF_LABEL)}
                    </button>
                  </div>

                  {!afternoonOff && afternoonMode === "program" && activeProgram && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {activeProgram.lessons.map((lesson) => {
                          const isSelected =
                            isTargetProgram && selectedLesson === lesson.number;
                          const recordDates = trackSessions
                            .filter(
                              (s) =>
                                s.type === "program" &&
                                s.programId === activeProgram.id &&
                                s.lessonNumber === lesson.number &&
                                s.memberIds.length > 0
                            )
                            .map((s) => s.date)
                            .sort();
                          const hasRecord = recordDates.length > 0;
                          return (
                            <button
                              key={lesson.number}
                              type="button"
                              onClick={() => handleSelectLesson(lesson.number)}
                              title={
                                hasRecord
                                  ? `${recordDates.map(formatShortDate).join(", ")} 기록`
                                  : "아직 기록 없음"
                              }
                              // 출석 완료된 날짜에서는 기록이 있는 강의(그 날짜로 이동)만 고를 수 있음
                              disabled={afternoonLocked && !hasRecord && !isSelected}
                              className={`${UI_TABLE_CTRL_BTN} border disabled:opacity-45 disabled:pointer-events-none ${
                                isSelected
                                  ? "bg-sky-50 text-sky-900 border-sky-400 ring-1 ring-sky-400/25 shadow-2xs"
                                  : hasRecord
                                  ? "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80"
                                  : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              {lesson.number}강
                            </button>
                          );
                        })}
                      </div>
                      {isTargetProgram && selectedLessonObj && (
                        <p className="text-xs text-slate-600">
                          선택 회차:{" "}
                          <span className="font-bold text-slate-900">
                            {selectedLessonObj.number}강 ·{" "}
                            {selectedLessonObj.title}
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {afternoonOff ? (
                <AfternoonOffCard
                  key={afternoonDate}
                  date={afternoonDate}
                  reason={afternoonOffReason}
                  editable={access.isAdmin && !afternoonLocked}
                  onChangeReason={(reason) =>
                    setAfternoonOff({ date: afternoonDate, off: true, reason, track: offTrack })
                  }
                  onRevert={handleRevertAfternoonOff}
                />
              ) : (
              <>
              {track !== "program" && visitorPanelOpen && (
                <VisitorSection
                  key={afternoonDate}
                  date={afternoonDate}
                  service="afternoon"
                  serviceLabel={`${formatShortDate(afternoonDate)} ${tx("오후예배")}`}
                  editable={afternoonVisitorEditable}
                  onClose={() => setVisitorPanelOpen(false)}
                />
              )}

              {/* 오후예배 통합 명단 (가나다순 / 직분순 정렬 전환 + 오전 출석자 일괄 체크) */}
              <section
                className={`bg-white rounded-2xl border border-slate-300 shadow-sm ${
                  afternoonSort === "group" ? "px-4 py-3 sm:px-5" : "p-4 sm:p-5 space-y-3"
                }`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 ${
                    afternoonSort === "group" ? "" : "pb-2.5 border-b border-slate-300"
                  }`}
                >
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      전체 성도 출석 체크 (
                      {afternoonSort === "role"
                        ? "직분순"
                        : afternoonSort === "group"
                        ? tx("목장별")
                        : "가나다순"}
                      )
                    </h2>
                    <p
                      className={`text-[13px] text-slate-500 ${
                        track === "program" && afternoonDayMorningSet.size === 0 ? "hidden" : ""
                      }`}
                    >
                      당일 오전예배 출석 성도는 초록 <span className="font-semibold text-emerald-700">● 오전</span> 표시로 구분됩니다
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBatchCheckMorningAttendees}
                      disabled={afternoonLocked}
                      className={`${
                        track === "program" && afternoonDayMorningSet.size === 0 ? "hidden!" : ""
                      } ${UI_TABLE_CTRL_BTN} disabled:opacity-45 disabled:pointer-events-none bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900`}
                    >
                      <CheckSquare className={`${UI_TOOLBAR_ICON} text-emerald-700`} />
                      오전 출석자 일괄 체크
                      {afternoonDayMorningSet.size > 0 && (
                        <span className="tabular-nums text-emerald-700">
                          ({afternoonDayMorningSet.size}명)
                        </span>
                      )}
                    </button>

                    <div className={UI_TABLE_SEGMENT_GROUP}>
                      <button
                        type="button"
                        onClick={() => handleChangeAfternoonSort("group")}
                        className={`${UI_TABLE_SEGMENT_ITEM} ${
                          afternoonSort === "group"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tx("목장별")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeAfternoonSort("name")}
                        className={`${UI_TABLE_SEGMENT_ITEM} ${
                          afternoonSort === "name"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <ArrowUpDown className={UI_TOOLBAR_ICON} />
                        가나다순
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeAfternoonSort("role")}
                        className={`${UI_TABLE_SEGMENT_ITEM} ${
                          afternoonSort === "role"
                            ? "bg-white text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        직분순
                      </button>
                    </div>

                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 tabular-nums">
                      {
                        unifiedAfternoonMembers.filter((m) =>
                          afternoonPresentSet.has(m.id)
                        ).length
                      }{" "}
                      / {unifiedAfternoonMembers.length}명
                    </span>
                  </div>
                </div>

                {afternoonSort !== "group" && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                    {unifiedAfternoonMembers.map((member) =>
                      renderAfternoonCard(member)
                    )}
                  </div>
                )}
              </section>

              {/* 목장별: 오전예배와 같은 전체 폭 2열 목장 카드 ([새가족팀 | 목회자] → 목장 순서 → 미배정) */}
              {afternoonSort === "group" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {afternoonGroupSections.map((sec) => {
                    const presentCount = sec.members.filter((m) =>
                      afternoonPresentSet.has(m.id)
                    ).length;
                    return (
                      <section
                        key={sec.key}
                        className={`bg-white rounded-2xl border-[1.5px] ${sec.frame} ${
                          sec.dashed ? "border-dashed" : ""
                        } shadow-sm p-4 space-y-3`}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-300">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sec.dot}`} />
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {sec.title}
                            </h3>
                            {sec.subtitle && (
                              <span className="text-xs text-slate-400 truncate">
                                {sec.subtitle}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0 tabular-nums whitespace-nowrap">
                            {presentCount} / {sec.members.length}명
                          </span>
                        </div>
                        {sec.members.length === 0 ? (
                          <p className="text-xs text-slate-400 py-3 text-center">
                            배정된 출석 성도가 없습니다.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {sec.members.map((member) =>
                              renderAfternoonCard(
                                member,
                                sec.leaderName
                                  ? isCellGroupLeader(member.name, sec.leaderName)
                                  : false
                              )
                            )}
                          </div>
                        )}
                        {sec.absentees && sec.absentees.length > 0 && (
                          <div className="space-y-2 pt-0.5">
                            <div className="border-t border-dashed border-amber-200" />
                            <div className="flex items-center justify-between">
                              <span className="text-[13px] font-bold text-amber-800">
                                장결자
                              </span>
                              <span className="text-[13px] font-medium text-amber-700/70 tabular-nums">
                                출석{" "}
                                {
                                  sec.absentees.filter((m) =>
                                    afternoonPresentSet.has(m.id)
                                  ).length
                                }
                                명 · 분모 제외
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {sec.absentees.map((member) =>
                                renderAfternoonCard(member, false, "absentee")
                              )}
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}

              {/* 하단 접기/펼치기 장결자 구역 (오후 · 주일 오전예배와 같은 앰버 톤) */}
              {sortedAbsenteeAfternoon.length > 0 && (
                <section className="bg-amber-50/35 rounded-2xl border border-amber-200/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAbsenteesAfternoon((v) => !v)}
                    className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-amber-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                        <UserX className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-sm font-bold text-amber-950">
                        {afternoonSort === "group" &&
                        sortedAbsenteeAfternoon.length !== absenteeMembers.length
                          ? `${tx("소속 목장 없는 장결자 (")}${sortedAbsenteeAfternoon.length}명)`
                          : `장결자 (${sortedAbsenteeAfternoon.length}명)`}
                      </span>
                      <span className="text-xs text-amber-700 hidden sm:inline">
                        출석 체크 시 &apos;출석&apos; 상태 복귀 여부를 확인합니다
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 tabular-nums">
                        출석{" "}
                        {
                          sortedAbsenteeAfternoon.filter((m) =>
                            afternoonPresentSet.has(m.id)
                          ).length
                        }
                        명
                      </span>
                      {showAbsenteesAfternoon ? (
                        <ChevronUp className="w-4 h-4 text-amber-700" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-amber-700" />
                      )}
                    </div>
                  </button>
                  {showAbsenteesAfternoon && (
                    <div className="p-4 pt-2 border-t border-amber-200/60 bg-white/75">
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                        {sortedAbsenteeAfternoon.map((member) =>
                          renderAfternoonCard(member, false, "absentee")
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 맨 아래: 해외·기타 방문 체크 (기본 접힘) */}
              {renderOverseasSection("afternoon")}
              </>
              )}
            </div>
          )}
        </div>
      )}

      {lessonMove && (
        <ConfirmDialog
          title={
            hasRecordHere
              ? `${formatShortDate(lessonMove.date)} 출석을 ${lessonMove.lesson}강으로 바꿀까요?`
              : `${lessonMove.lesson}강은 다른 ${track === "program" ? "날짜" : "주일"}에 기록되어 있습니다`
          }
          confirmLabel={
            hasRecordHere
              ? `${lessonMove.lesson}강으로 바꾸기`
              : `${formatShortDate(lessonMove.date)}에 ${lessonMove.lesson}강 체크하기`
          }
          extraAction={
            lessonMove.otherDate
              ? {
                  label: `${formatShortDate(lessonMove.otherDate)} 명단 보기`,
                  onClick: () => {
                    openRecordedDate(lessonMove.otherDate as string, `${lessonMove.lesson}강`);
                    setLessonMove(null);
                  },
                }
              : undefined
          }
          onCancel={() => setLessonMove(null)}
          onConfirm={() => {
            setPickedTarget({
              date: lessonMove.date,
              mode: "program",
              programId: lessonMove.programId,
              lesson: lessonMove.lesson,
            });
            switchAfternoonDateMode({
              date: lessonMove.date,
              targetType: "program",
              programId: lessonMove.programId,
              lessonNumber: lessonMove.lesson,
              track,
            });
            setLessonMove(null);
          }}
        >
          {hasRecordHere && (
            <p>
              지금 체크된 {afternoonMode === "program" ? `${selectedLesson}강` : tx("일반 오후예배")} 명단{" "}
              <strong>{afternoonPresentSet.size}명</strong>은 그대로 두고, 강의 번호만{" "}
              <strong>{lessonMove.lesson}강</strong>으로 바꿉니다.
            </p>
          )}
          {lessonMove.otherDate && (
            <p className={hasRecordHere ? "mt-2" : ""}>
              {lessonMove.lesson}강은 {formatShortDate(lessonMove.otherDate)}에{hasRecordHere ? "도" : ""} 기록되어
              있습니다.
              두 날짜의 명단은 합쳐지지 않고 각각 남습니다.
            </p>
          )}
        </ConfirmDialog>
      )}

      {offConfirm && (
        <ConfirmDialog
          title={`${formatDotDate(offConfirm.date)} ${tx(AFTERNOON_OFF_LABEL)}`}
          confirmLabel="해제하고 전환"
          tone="amber"
          onCancel={() => setOffConfirm(null)}
          onConfirm={() => {
            markAfternoonOff(offConfirm.date);
            setOffConfirm(null);
          }}
        >
          {tx("이 주일에 이미 체크된 오후예배 출석 ")}<strong>{offConfirm.count}명</strong>
          {offConfirm.visitors > 0 && `(방문자 ${offConfirm.visitors}명 포함)`}이 해제됩니다.
          오전예배 출석과 다른 주일 기록은 유지됩니다. 진행할까요?
        </ConfirmDialog>
      )}
    </div>
  );
}
