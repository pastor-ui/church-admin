"use client";

import { getMemberAgeLabel } from "../age";
import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  UserPlus,
  Phone,
  Home,
  ChevronRight,
  Users,
  Archive,
  UserX,
  RotateCcw,
  Printer,
  ClipboardCheck,
  ArrowUpDown,
  Pencil,
  FileSpreadsheet,
  ListChecks,
  CheckCircle2,
  Plane,
  Layers,
} from "lucide-react";
import {
  formatDotDate,
  formatNewcomerWeekLabel,
  getNewcomerWeekCount,
  useChurchStore,
  type MemberUpsertPayload,
} from "@/lib/mock-store";
import { getSafeCellGroupStyle, isNewcomerTeamGroup } from "@/modules/groups";
import {
  UI_SEGMENT_GROUP,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import { filterByTypedName } from "@/lib/korean-search";
import { STATUS_BADGE_STYLES, getMemberStatusLabel, type Member } from "../types";

/** 목록·목장 필터용 소속 목장: 출석은 cellGroupId, 장결자와 해외·기타는 보관된 목장(previousGroupId) */
function getHomeGroupId(m: Member): string {
  if (m.status === "출석") return m.cellGroupId || "";
  if (m.status === "장결자" || m.status === "해외·기타") return m.previousGroupId || "";
  return "";
}

/** 장결자 [장결] 배지 (따뜻한 앰버) */
function AbsenteeBadge() {
  const tx = useLabelText();
  return (
    <span
      title={tx("장결자 — 소속 목장에 함께 표시, 출석률 분모 제외")}
      className="shrink-0 inline-flex items-center text-[11px] font-bold px-1.5 py-px rounded-md border bg-amber-50 text-amber-800 border-amber-200 leading-4"
    >
      장결
    </span>
  );
}

/** 재적 명단에 섞여 나오는 해외·기타 성도 배지 (하늘색) */
function OverseasBadge() {
  return (
    <span
      title="해외·기타 — 재적에 포함, 출석률 분모 제외"
      className="shrink-0 inline-flex items-center text-[11px] font-bold px-1.5 py-px rounded-md border bg-sky-50 text-sky-800 border-sky-200 leading-4"
    >
      해외·기타
    </span>
  );
}
import {
  formatMemberRole,
  getMemberRoleRank,
  getRoleRank,
  isClergyRole,
  isRetiredMember,
  PASTOR_FAMILY_LABEL,
  UNASSIGNED_GROUP_LABEL,
} from "../roles";
import { PageTitle } from "@/components/PageTitle";
import { MemberFormModal } from "./MemberFormModal";
import { MemberSearchBox } from "./MemberSearchBox";
import { MemberBulkEditBar } from "./MemberBulkEditBar";
import { MemberDetailDrawer } from "./MemberDetailDrawer";
import { MemberAvatar } from "./MemberAvatar";
import { MemberPhotoLightbox } from "./MemberPhotoLightbox";
import { EmergencyDirectoryModal } from "./EmergencyDirectoryModal";
import { AllMembersPrintModal } from "./AllMembersPrintModal";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { MemberCsvImportModal } from "./MemberCsvImportModal";

/**
 * 상단 상태 탭(재적·활동 성도·장결자·해외·기타·보관함) 버튼 — 공통 세그먼트(UI_SEGMENT_ITEM)보다
 * 좌우 여백을 줄인 컴팩트 규격 (px-2.5 sm:px-3 · 아이콘-글자-숫자 gap-1.5)
 */
const STATUS_TAB_ITEM =
  "h-full px-2.5 sm:px-3 py-1.5 gap-1.5 rounded-lg text-[15px] font-semibold whitespace-nowrap inline-flex items-center justify-center transition-all max-md:h-[34px]";

/** 재적(활동+장결자+해외·기타) | 활동 성도 | 장결자 | 해외·기타 | 보관함 */
type MainViewTab = "registered" | "active" | "absentee" | "overseas" | "archive";
type ArchiveSubTab = "deceased" | "transferred" | "unsettled";
type FilterKind = "all" | "newcomer" | "cell" | "team";
type MemberSortMode = "name" | "role" | "cell" | "family";

const MEMBER_SORT_STORAGE_KEY = "church-admin-members-sort";
const MEMBER_SORT_OPTIONS: { id: MemberSortMode; label: string }[] = [
  { id: "name", label: "가나다순" },
  { id: "role", label: "직분순" },
  { id: "cell", label: "목장순" },
  { id: "family", label: "가족별" },
];

interface MemberSection {
  key: string;
  /** 구분 머리글 (가나다순은 없음) */
  label?: string;
  tone?: "pastor" | "newcomer" | "unassigned" | "plain";
  dotClass?: string;
  members: Member[];
}

export function MembersView() {
  const tx = useLabelText();
  const searchParams = useSearchParams();
  const {
    members,
    cellGroups,
    ministryTeams,
    visitations,
    sundayMorningAttendance,
    addMember,
    updateMember,
    deleteMember,
    updateFamilyAddresses,
    returnMemberToActive,
    settings,
    access,
  } = useChurchStore();

  // ── 일괄 수정 (담임목사 권한 · 켰을 때만 체크박스 노출) ──
  const canBulkEdit = access.isAdmin && !access.isPreviewing;
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkSelected, setBulkSelected] = useState<Set<string>>(() => new Set());
  const [bulkToast, setBulkToast] = useState<string | null>(null);
  const toggleBulkSelect = (id: string) =>
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const [mainTab, setMainTab] = useState<MainViewTab>("registered");
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>("deceased");
  // 탭(재적·활동·장결자·해외·기타·보관함)을 바꾸면 선택 초기화
  useEffect(() => {
    setBulkSelected(new Set());
  }, [mainTab, archiveSubTab]);

  const [filterKind, setFilterKind] = useState<FilterKind>("all");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<MemberSortMode>("name");

  // 마지막 정렬 기준 복원 (가나다순 · 직분순 · 목장순 · 가족별)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MEMBER_SORT_STORAGE_KEY);
      if (saved === "name" || saved === "role" || saved === "cell" || saved === "family") {
        setSortMode(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChangeSort = (mode: MemberSortMode) => {
    setSortMode(mode);
    try {
      window.localStorage.setItem(MEMBER_SORT_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [isRosterPrintOpen, setIsRosterPrintOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [lightboxTarget, setLightboxTarget] = useState<{
    member: Member;
    groupLabel?: string;
  } | null>(null);
  const autoEditHandledRef = React.useRef<string | null>(null);

  useEffect(() => {
    const memberIdParam = searchParams.get("memberId");
    const editParam = searchParams.get("edit");
    const tabParam = searchParams.get("tab");
    const filterParam = searchParams.get("filter");
    if (memberIdParam) {
      setSelectedMemberId(memberIdParam);
      if (editParam === "1" && autoEditHandledRef.current !== memberIdParam) {
        const found = members.find((m) => m.id === memberIdParam);
        if (found) {
          autoEditHandledRef.current = memberIdParam;
          setEditingMember(found);
          setIsFormOpen(true);
        }
      }
    }
    if (
      tabParam === "archive" ||
      tabParam === "absentee" ||
      tabParam === "overseas" ||
      tabParam === "active" ||
      tabParam === "registered"
    ) {
      setMainTab(tabParam);
    }
    if (filterParam === "newcomer") {
      setMainTab("registered");
      setFilterKind("newcomer");
      setSelectedGroupId("");
      setSelectedTeamId("");
    }
  }, [searchParams, members]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === "출석" || m.status === "새가족"),
    [members]
  );
  const newcomerMembers = useMemo(
    () => members.filter((m) => m.status === "새가족"),
    [members]
  );
  const absenteeMembers = useMemo(
    () => members.filter((m) => m.status === "장결자"),
    [members]
  );
  const overseasMembers = useMemo(
    () => members.filter((m) => m.status === "해외·기타"),
    [members]
  );
  // 재적 = 활동(출석·새가족) + 장결자 + 해외·기타 — 소천·이명/휴적·미정착(보관함)은 제외
  const registeredMembers = useMemo(
    () => [...activeMembers, ...absenteeMembers, ...overseasMembers],
    [activeMembers, absenteeMembers, overseasMembers]
  );
  const registeredCount = registeredMembers.length;
  const deceasedMembers = useMemo(
    () => members.filter((m) => m.status === "소천"),
    [members]
  );
  const transferredMembers = useMemo(
    () => members.filter((m) => m.status === "이명/휴적"),
    [members]
  );
  const unsettledMembers = useMemo(
    () => members.filter((m) => m.status === "미정착(방문종료)"),
    [members]
  );

  const totalArchiveCount =
    deceasedMembers.length + transferredMembers.length + unsettledMembers.length;

  const filteredMembers = useMemo(() => {
    let base: Member[] = [];
    if (mainTab === "active" || mainTab === "registered") {
      base = mainTab === "registered" ? registeredMembers : activeMembers;
      if (filterKind === "newcomer") {
        base = base.filter((m) => m.status === "새가족");
      } else if (filterKind === "cell" && selectedGroupId) {
        // 재적 탭: 그 목장 출석 성도 + 소속 장결자 · 해외·기타
        base = base.filter((m) => getHomeGroupId(m) === selectedGroupId);
      } else if (filterKind === "team" && selectedTeamId) {
        base = base.filter((m) => m.ministryTeamIds.includes(selectedTeamId));
      }
    } else if (mainTab === "absentee") {
      base = absenteeMembers;
    } else if (mainTab === "overseas") {
      base = overseasMembers;
    } else {
      base =
        archiveSubTab === "deceased"
          ? deceasedMembers
          : archiveSubTab === "transferred"
          ? transferredMembers
          : unsettledMembers;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      base = filterByTypedName(
        base,
        q,
        (m) =>
          m.household.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          // '은퇴'로 찾으면 은퇴 표시한 성도가 나옴
          (q.startsWith("은퇴") && isRetiredMember(m) && formatMemberRole(m).includes(q))
      );
    }

    return base;
  }, [
    mainTab,
    archiveSubTab,
    activeMembers,
    registeredMembers,
    absenteeMembers,
    overseasMembers,
    deceasedMembers,
    transferredMembers,
    unsettledMembers,
    filterKind,
    selectedGroupId,
    selectedTeamId,
    searchQuery,
  ]);

  const byName = (a: Member, b: Member) => a.name.localeCompare(b.name, "ko");

  // 가족별 정렬용: 세대주 · 배우자 표시
  const familyTags = useMemo(() => {
    const tags = new Map<string, "세대주" | "배우자">();
    const byHousehold = new Map<string, Member[]>();
    for (const m of members) {
      const key = m.household?.trim();
      if (!key) continue;
      const list = byHousehold.get(key) ?? [];
      list.push(m);
      byHousehold.set(key, list);
    }
    for (const [household, list] of byHousehold) {
      const headName = household.replace(/\s*가정$/, "").trim();
      const head = list.find((m) => m.name === headName);
      if (!head) continue;
      tags.set(head.id, "세대주");
      for (const link of head.familyLinks) {
        if (link.relation === "배우자" && list.some((m) => m.id === link.memberId)) {
          tags.set(link.memberId, "배우자");
        }
      }
    }
    return tags;
  }, [members]);

  // 정렬 4종 → 표시 구간(머리글 + 성도 목록)
  const sections = useMemo<MemberSection[]>(() => {
    const list = filteredMembers;
    if (sortMode === "name") {
      return [{ key: "all", members: [...list].sort(byName) }];
    }

    if (sortMode === "role") {
      // 교역자 직분(목사·사모·강도사·전도사)은 목장순과 같이 '목회자' 1개 그룹으로 묶고
      // 그룹 안은 직분 순서(목사 → 사모 → 강도사 → 전도사) → 이름순
      const CLERGY_KEY = "__clergy";
      const map = new Map<string, Member[]>();
      for (const m of list) {
        const r = (m.role || "미지정").trim();
        const key = isClergyRole(r, settings) ? CLERGY_KEY : r;
        map.set(key, [...(map.get(key) ?? []), m]);
      }
      const groupRank = (key: string, ms: Member[]) =>
        key === CLERGY_KEY
          ? Math.min(...ms.map((m) => getRoleRank(m.role, settings)))
          : getRoleRank(key, settings);
      return Array.from(map.entries())
        .sort(
          (a, b) =>
            groupRank(a[0], a[1]) - groupRank(b[0], b[1]) ||
            a[0].localeCompare(b[0], "ko")
        )
        .map(([key, ms]) =>
          key === CLERGY_KEY
            ? {
                key: "role-__clergy",
                label: PASTOR_FAMILY_LABEL,
                tone: "pastor" as const,
                dotClass: "bg-violet-500",
                members: ms.sort(
                  (a, b) =>
                    getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings) ||
                    byName(a, b)
                ),
              }
            : {
                key: `role-${key}`,
                label: key,
                tone: "plain" as const,
                members: ms.sort(
                  (a, b) =>
                    getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings) || byName(a, b)
                ),
              }
        );
    }

    if (sortMode === "cell") {
      const regularGroups = cellGroups.filter((g) => !isNewcomerTeamGroup(g));
      const newcomerTeam = cellGroups.find((g) => isNewcomerTeamGroup(g));
      const buckets = new Map<string, Member[]>();
      const push = (key: string, m: Member) =>
        buckets.set(key, [...(buckets.get(key) ?? []), m]);
      for (const m of list) {
        const gid =
          m.status === "출석" ? m.cellGroupId : m.previousGroupId || m.cellGroupId;
        // (장결자 · 해외·기타는 previousGroupId = 소속 목장 → 그 목장 묶음 맨 아래에 함께 표시)
        if (isClergyRole(m.role, settings)) push("__pastor", m);
        else if (m.status === "새가족") push("__newcomer", m);
        else if (gid && regularGroups.some((g) => g.id === gid)) push(gid, m);
        else if (gid && newcomerTeam && gid === newcomerTeam.id) push("__newcomer", m);
        else push("__unassigned", m);
      }
      const awayRank = (m: Member) =>
        m.status === "해외·기타" ? 2 : m.status === "장결자" ? 1 : 0;
      const byRoleThenName = (a: Member, b: Member) =>
        awayRank(a) - awayRank(b) ||
        getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings) ||
        byName(a, b);
      const out: MemberSection[] = [];
      const pastor = buckets.get("__pastor");
      if (pastor)
        out.push({
          key: "__pastor",
          label: PASTOR_FAMILY_LABEL,
          tone: "pastor",
          dotClass: "bg-violet-500",
          members: pastor.sort(byRoleThenName),
        });
      for (const g of regularGroups) {
        const ms = buckets.get(g.id);
        if (!ms) continue;
        out.push({
          key: g.id,
          label: g.leaderName ? `${g.name}${tx(" · 리더 ")}${g.leaderName}` : g.name,
          dotClass: getSafeCellGroupStyle(g.color).dot,
          members: ms.sort(byRoleThenName),
        });
      }
      const nc = buckets.get("__newcomer");
      if (nc)
        out.push({
          key: "__newcomer",
          label: newcomerTeam?.name ?? "새가족",
          tone: "newcomer",
          dotClass: getSafeCellGroupStyle(newcomerTeam?.color ?? "amber").dot,
          // 섬김이(출석) 먼저, 새가족은 뒤에
          members: nc.sort(
            (a, b) =>
              Number(a.status === "새가족") - Number(b.status === "새가족") ||
              byRoleThenName(a, b)
          ),
        });
      const un = buckets.get("__unassigned");
      if (un)
        out.push({
          key: "__unassigned",
          label: UNASSIGNED_GROUP_LABEL,
          tone: "unassigned",
          dotClass: "bg-slate-400",
          members: un.sort(byName),
        });
      return out;
    }

    // 가족별: 같은 세대끼리 묶고 세대주 → 배우자 → 가족원(나이순) 순서
    const households = new Map<string, Member[]>();
    for (const m of list) {
      const key = m.household?.trim() || `${m.name} 가정`;
      households.set(key, [...(households.get(key) ?? []), m]);
    }
    const memberOrder = (m: Member) => {
      const tag = familyTags.get(m.id);
      return tag === "세대주" ? 0 : tag === "배우자" ? 1 : 2;
    };
    return Array.from(households.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "ko"))
      .map(([household, ms]) => ({
        key: `family-${household}`,
        label: household,
        tone: "plain" as const,
        members: ms.sort(
          (a, b) =>
            memberOrder(a) - memberOrder(b) ||
            (a.birthDate || "9999").localeCompare(b.birthDate || "9999") ||
            byName(a, b)
        ),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredMembers, sortMode, settings, cellGroups, familyTags]);

  const SECTION_TONE_CLASS: Record<NonNullable<MemberSection["tone"]>, string> = {
    pastor: "bg-violet-50/80 text-violet-900",
    newcomer: "bg-amber-50/70 text-amber-900",
    unassigned: "bg-slate-100 text-slate-700",
    plain: "bg-slate-50 text-slate-800",
  };
  const renderSectionHeaderContent = (sec: MemberSection) => (
    <span className="inline-flex items-center gap-2">
      {sec.dotClass && (
        <span className={`w-2 h-2 rounded-full shrink-0 ${sec.dotClass}`} />
      )}
      <span className="font-bold">{sec.label}</span>
      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-white/90 border border-slate-200 text-slate-600 tabular-nums">
        {sec.members.length}명
      </span>
    </span>
  );

  const getLatestVisitDate = (memberId: string) => {
    const list = visitations
      .filter((v) => v.memberId === memberId)
      .sort((a, b) => b.date.localeCompare(a.date));
    return list[0]?.date ?? null;
  };

  const handleOpenAdd = () => {
    setEditingMember(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (member: Member) => {
    setEditingMember(member);
    setIsFormOpen(true);
  };

  // 화면에 보이는 성도 (일괄 수정 전체 선택 기준)
  const isDeceasedArchiveTab = mainTab === "archive" && archiveSubTab === "deceased";
  const visibleMemberIds = sections.flatMap((sec) => sec.members.map((m) => m.id));
  const allVisibleSelected =
    visibleMemberIds.length > 0 && visibleMemberIds.every((id) => bulkSelected.has(id));
  const someVisibleSelected = visibleMemberIds.some((id) => bulkSelected.has(id));
  const toggleSelectAllVisible = () =>
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleMemberIds.forEach((id) => next.delete(id));
      else visibleMemberIds.forEach((id) => next.add(id));
      return next;
    });
  const bulkSelectedMembers = members.filter((m) => bulkSelected.has(m.id));
  const onRowActivate = (memberId: string) => {
    if (bulkMode) toggleBulkSelect(memberId);
    else setSelectedMemberId(memberId);
  };
  /** 자동찾기에서 고른 성도: 목회 노트를 열고, 지금 탭에 없으면 그 성도가 있는 탭으로 옮김 */
  const handlePickSearched = (member: Member) => {
    if (!visibleMemberIds.includes(member.id)) {
      setFilterKind("all");
      setSelectedGroupId("");
      setSelectedTeamId("");
      if (registeredMembers.some((m) => m.id === member.id)) {
        setMainTab("registered");
      } else {
        setMainTab("archive");
        setArchiveSubTab(
          member.status === "소천"
            ? "deceased"
            : member.status === "이명/휴적"
            ? "transferred"
            : "unsettled"
        );
      }
    }
    setSearchQuery(member.name);
    setSelectedMemberId(member.id);
  };
  const renderEditButton = (member: Member, compact = false) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        handleOpenEdit(member);
      }}
      title={`${member.name} 정보 수정`}
      aria-label={`${member.name} 수정`}
      className={`inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-teal-400 hover:text-teal-800 hover:bg-teal-50 font-bold transition-colors whitespace-nowrap ${
        compact ? "px-2.5 py-1.5 text-xs" : "px-2 py-1 text-xs"
      }`}
    >
      <Pencil className="w-3 h-3" />
      수정
    </button>
  );

  const newcomerTeamName = cellGroups.find((g) => isNewcomerTeamGroup(g))?.name;

  const handleSaveMember = (
    payload: MemberUpsertPayload,
    editingId?: string
  ) => {
    if (editingId) {
      updateMember(editingId, payload);
    } else {
      const created = addMember(payload);
      setSelectedMemberId(created.id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <PageTitle
          href="/members"
          subtitle={
            <>
              재적 {registeredCount}명 (활동 {activeMembers.length}명 · 장결자{" "}
              {absenteeMembers.length}명 · 해외·기타 {overseasMembers.length}명) ·
              새가족 {newcomerMembers.length}명 · 보관함 {totalArchiveCount}{tx("명 · 목장")}{" "}
              {cellGroups.length}개
              {newcomerTeamName ? `(${newcomerTeamName} 포함)` : ""}
            </>
          }
        />
        <div className="flex flex-wrap items-center sm:justify-end gap-2">
          {canBulkEdit && (
            <button
              type="button"
              onClick={() => {
                setBulkMode((v) => !v);
                setBulkSelected(new Set());
              }}
              aria-pressed={bulkMode}
              className={`${UI_TOOLBAR_BTN} border shadow-2xs ${
                bulkMode
                  ? "bg-teal-700 border-teal-700 text-white hover:bg-teal-800"
                  : "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
              }`}
            >
              <ListChecks className={`${UI_TOOLBAR_ICON} ${bulkMode ? "" : "text-teal-700"}`} />
              {bulkMode ? "일괄 수정 끄기" : "일괄 수정"}
            </button>
          )}
          {canBulkEdit && (
            <button
              type="button"
              onClick={() => setIsCsvImportOpen(true)}
              className={`${UI_TOOLBAR_BTN} bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 shadow-2xs`}
            >
              <FileSpreadsheet className={`${UI_TOOLBAR_ICON} text-teal-700`} />
              CSV 일괄 등록
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsRosterPrintOpen(true)}
            className={`${UI_TOOLBAR_BTN} bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 shadow-2xs`}
          >
            <ClipboardCheck className={`${UI_TOOLBAR_ICON} text-teal-700`} />
            전교인 명단 인쇄
          </button>
          <button
            type="button"
            onClick={() => setIsDirectoryOpen(true)}
            className={`${UI_TOOLBAR_BTN} bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-2xs`}
          >
            <Printer className={`${UI_TOOLBAR_ICON} text-slate-700`} />
            연락망 인쇄
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className={`${UI_TOOLBAR_BTN} bg-teal-700 text-white hover:bg-teal-800 shadow-sm`}
          >
            <UserPlus className={UI_TOOLBAR_ICON} />
            성도 추가
          </button>
        </div>
      </div>

      {/* Top Primary Tabs (공통 44px 규격) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
        <div className={UI_SEGMENT_GROUP}>
          <button
            type="button"
            onClick={() => setMainTab("registered")}
            title="재적 = 활동 성도 + 장결자 + 해외·기타 (보관함 제외)"
            className={`${STATUS_TAB_ITEM} ${
              mainTab === "registered"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Layers className={UI_TOOLBAR_ICON} />
            재적
            <span
              className={`text-[12px] px-1.5 py-px rounded-full tabular-nums ${
                mainTab === "registered"
                  ? "bg-white/15 text-white"
                  : "bg-slate-200/80 text-slate-700"
              }`}
            >
              {registeredCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("active")}
            className={`${STATUS_TAB_ITEM} ${
              mainTab === "active"
                ? "bg-white text-teal-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className={UI_TOOLBAR_ICON} />
            활동 성도
            <span className="text-[12px] px-1.5 py-px rounded-full bg-teal-50 text-teal-700 tabular-nums">
              {activeMembers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("absentee")}
            className={`${STATUS_TAB_ITEM} ${
              mainTab === "absentee"
                ? "bg-white text-amber-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserX className={UI_TOOLBAR_ICON} />
            장결자
            <span className="text-[12px] px-1.5 py-px rounded-full bg-amber-50 text-amber-800 tabular-nums">
              {absenteeMembers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("overseas")}
            title="해외 체류 · 지방 파견 등 연 1~2회 방문 성도 (재적에 포함)"
            className={`${STATUS_TAB_ITEM} ${
              mainTab === "overseas"
                ? "bg-white text-sky-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Plane className={UI_TOOLBAR_ICON} />
            해외·기타
            <span className="text-[12px] px-1.5 py-px rounded-full bg-sky-50 text-sky-800 tabular-nums">
              {overseasMembers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("archive")}
            className={`${STATUS_TAB_ITEM} ${
              mainTab === "archive"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Archive className={UI_TOOLBAR_ICON} />
            보관함
            <span className="text-[12px] px-1.5 py-px rounded-full bg-slate-100 text-slate-600 tabular-nums">
              {totalArchiveCount}
            </span>
          </button>
        </div>
        </div>

        {/* Archive 3 Sub-tabs */}
        {mainTab === "archive" && (
          <div className="inline-flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-300 shadow-2xs">
            <button
              type="button"
              onClick={() => setArchiveSubTab("deceased")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                archiveSubTab === "deceased"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              소천(추모) ({deceasedMembers.length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveSubTab("transferred")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                archiveSubTab === "transferred"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              이명/휴적 ({transferredMembers.length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveSubTab("unsettled")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                archiveSubTab === "unsettled"
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              미정착 ({unsettledMembers.length})
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Card */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <MemberSearchBox
            value={searchQuery}
            onChange={setSearchQuery}
            members={members}
            cellGroups={cellGroups}
            onPick={handlePickSearched}
            suggest={!bulkMode}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 border border-slate-300">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 mx-1" />
              {MEMBER_SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeSort(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    sortMode === opt.id
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tx(opt.label)}
                </button>
              ))}
            </div>
            <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
              표시 인원{" "}
              <span className="font-bold text-slate-900">
                {filteredMembers.length}명
              </span>
            </div>
          </div>
        </div>

        {/* Cell Group & Ministry Team Filters (재적 · 활동 성도) */}
        {(mainTab === "active" || mainTab === "registered") && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-semibold text-slate-400 mr-1 w-12">
                {tx("목장별")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFilterKind("all");
                  setSelectedGroupId("");
                  setSelectedTeamId("");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  filterKind === "all"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                전체 ({mainTab === "registered" ? registeredCount : activeMembers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterKind("newcomer");
                  setSelectedGroupId("");
                  setSelectedTeamId("");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  filterKind === "newcomer"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                새가족 ({newcomerMembers.length})
              </button>
              {cellGroups.map((cg) => {
                // 재적 탭은 소속 장결자 · 해외·기타까지 포함한 목장 인원
                const count = (
                  mainTab === "registered" ? registeredMembers : activeMembers
                ).filter((m) => getHomeGroupId(m) === cg.id).length;
                const active =
                  filterKind === "cell" && selectedGroupId === cg.id;
                const style = getSafeCellGroupStyle(cg.color);
                return (
                  <button
                    key={cg.id}
                    type="button"
                    onClick={() => {
                      setFilterKind("cell");
                      setSelectedGroupId(cg.id);
                      setSelectedTeamId("");
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                        : `${style.bg} ${style.text} ${style.border} hover:brightness-95`
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`}
                    />
                    {cg.name} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-semibold text-slate-400 mr-1 w-12">
                사역팀
              </span>
              {ministryTeams.map((team) => {
                const count = (
                  mainTab === "registered" ? registeredMembers : activeMembers
                ).filter((m) => m.ministryTeamIds.includes(team.id)).length;
                const active =
                  filterKind === "team" && selectedTeamId === team.id;
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => {
                      setFilterKind("team");
                      setSelectedTeamId(team.id);
                      setSelectedGroupId("");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? "bg-slate-800 text-white shadow-2xs"
                        : "bg-sky-50/70 text-sky-800 hover:bg-sky-100/80"
                    }`}
                  >
                    {team.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {mainTab === "absentee" && (
          <p className="text-xs text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3.5 py-2.5">
            장기 결석자도 <strong>{tx("소속 목장에 함께 표시")}</strong>{tx("되어 리더와 목원이 이름을 보며 챙길 수 있고, 목장·주간 출석률 분모에서는 제외됩니다.")}{" "}
            <strong>출석 복귀</strong>{tx(" 시 소속 목장으로 바로 연결됩니다.")}
          </p>
        )}

        {mainTab === "overseas" && (
          <p className="text-xs text-sky-900 bg-sky-50/80 border border-sky-200/80 rounded-xl px-3.5 py-2.5">
            {tx("해외 체류 · 지방 파견 등 연 1~2회 방문하는 성도입니다. 재적에는 포함되고 주일 출석률 · 연속 결석 알림 · 목장 출석부에서는 제외되며, 헌금 입력 · 기부금 영수증 · 목회노트는 일반 성도와 같이 기록됩니다. 방문 시")}{" "}
            <strong>출석 체크 맨 아래 &apos;해외·기타 방문 체크&apos;</strong>에서
            체크하세요.
          </p>
        )}

        {mainTab === "archive" && archiveSubTab === "deceased" && (
          <p className="text-xs text-slate-600 bg-slate-100/90 border border-slate-300 rounded-xl px-3.5 py-2.5">
            소천하신 성도님은 일반 출석부 및 재적 통계에서 자동 제외되며,
            유가족의 가족 카드에는 <strong>故 ○○○</strong>로 추모 기록이
            유지됩니다.
          </p>
        )}

        {mainTab === "archive" && archiveSubTab === "unsettled" && (
          <p className="text-xs text-stone-700 bg-stone-100/80 border border-stone-200 rounded-xl px-3.5 py-2.5">
            {tx("새가족 방문 후 최종 정착하지 못한 성도님 기록입니다. 기존 목장 성도인 장결자와 섞이지 않도록 별도 보관합니다.")}
          </p>
        )}
      </div>

      {bulkToast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {bulkToast}
        </div>
      )}
      {bulkMode && bulkSelectedMembers.length === 0 && (
        <p className="text-xs text-teal-800 bg-teal-50/80 border border-teal-200 rounded-xl px-3.5 py-2.5">
          일괄 수정 중: 바꿀 성도를 체크(또는 행을 클릭)하면 위에 일괄 작업 바가 나타납니다. 검색·필터·정렬과 함께 쓸 수 있어요.
        </p>
      )}
      {bulkMode && bulkSelectedMembers.length > 0 && (
        <MemberBulkEditBar
          selectedMembers={bulkSelectedMembers}
          onClear={() => setBulkSelected(new Set())}
          onDone={(msg) => {
            setBulkSelected(new Set());
            setBulkToast(msg);
            window.setTimeout(() => setBulkToast(null), 3500);
          }}
        />
      )}

      {/* Member List */}
      {filteredMembers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-300 p-12 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            해당 목록에 표시할 성도가 없습니다
          </p>
          <p className="text-xs text-slate-400">
            검색어나 탭·필터를 변경해 보세요.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
          {/* Desktop Table — table-fixed 균형 열 너비 + 목회 노트 열림 시 반응형 보호 */}
          {(() => {
            return (
              <div className="hidden md:block overflow-x-auto">
                <table
                  className={`w-full table-fixed text-left border-collapse ${
                    bulkMode ? "min-w-[904px]" : "min-w-[860px]"
                  }`}
                >
                  <colgroup>
                    <>
                        {bulkMode && <col style={{ width: "44px" }} />}
                        {/* 2xl보다 좁은 창: 줄지 않는 칸(목장·연락처·최근 심방)에 폭을 더 주고 칸 안 여백을 줄여, 옆 칸과 겹치지 않게 함 (더 좁으면 가로 스크롤) */}
                        {/* 보관함 소천: `故 · 2026.12.18` 배지가 잘리지 않도록 추모 열을 넓히고 유가족 열을 줄임 */}
                        {(isDeceasedArchiveTab
                          ? ["w-[18%]", "w-[17%]", "w-[11%]", "w-[11%]", "w-[13%]", "w-[9%]", "w-[8%]", "w-[13%]"]
                          : [
                              "w-[20%]",
                              "w-[13.5%] 2xl:w-[11%]",
                              "w-[10%] 2xl:w-[16%]",
                              "w-[10%] 2xl:w-[12%]",
                              "w-[15%] 2xl:w-[13%]",
                              "w-[11%] 2xl:w-[9%]",
                              "w-[8%] 2xl:w-[7%]",
                              "w-[12.5%] 2xl:w-[12%]",
                            ]
                        ).map((width, i) => (
                          <col key={i} className={width} />
                        ))}
                    </>
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-300 text-xs font-semibold text-slate-500">
                      {bulkMode && (
                        <th className="py-3 pl-4 pr-0">
                          <input
                            type="checkbox"
                            aria-label="보이는 성도 전체 선택"
                            checked={allVisibleSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = !allVisibleSelected && someVisibleSelected;
                            }}
                            onChange={toggleSelectAllVisible}
                            className="w-4 h-4 accent-teal-700 cursor-pointer align-middle"
                          />
                        </th>
                      )}
                      <th className="py-3 pl-3 pr-2 2xl:px-4">성도 / 직분</th>
                      <th className="py-3 px-2 2xl:px-3">
                        {mainTab === "archive" && archiveSubTab === "deceased"
                          ? "소천 추모"
                          : mainTab === "overseas"
                          ? tx("기존 목장")
                          : tx("소속 목장")}
                      </th>
                      <th className="py-3 px-2 2xl:px-3">
                        {mainTab === "archive" && archiveSubTab === "deceased"
                          ? "연동 유가족"
                          : "사역팀"}
                      </th>
                      <th className="py-3 px-2 2xl:px-3">세대 묶음</th>
                      <th className="py-3 px-2 2xl:px-3">연락처</th>
                      <th className="py-3 px-2 2xl:px-3">최근 심방</th>
                      <th className="py-3 px-2 text-center">수정</th>
                      <th className="py-3 pl-2 pr-3 2xl:px-4 text-right whitespace-nowrap">상태 / 관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {sections.map((sec) => (
                      <React.Fragment key={sec.key}>
                        {sec.label && (
                          <tr className={SECTION_TONE_CLASS[sec.tone ?? "plain"]}>
                            <td colSpan={bulkMode ? 9 : 8} className="py-1.5 px-3 2xl:px-4 text-xs">
                              {renderSectionHeaderContent(sec)}
                            </td>
                          </tr>
                        )}
                    {sec.members.map((member) => {
                      const isDeceased = member.status === "소천";
                      const isNewcomer = member.status === "새가족";
                      const group = cellGroups.find(
                        (g) => g.id === member.cellGroupId
                      );
                      const prevGroup = cellGroups.find(
                        (g) => g.id === member.previousGroupId
                      );
                      const groupStyle = getSafeCellGroupStyle(group?.color);
                      const teams = ministryTeams.filter((t) =>
                        member.ministryTeamIds.includes(t.id)
                      );
                      const lastVisit = getLatestVisitDate(member.id);
                      const weekLabel = isNewcomer
                        ? formatNewcomerWeekLabel(
                            getNewcomerWeekCount(
                              member.id,
                              sundayMorningAttendance
                            )
                          )
                        : "";
                      const survivingFamilyNames = member.familyLinks
                        .map((fl) => members.find((m) => m.id === fl.memberId))
                        .filter((m): m is Member =>
                          Boolean(m && m.status !== "소천")
                        )
                        .map((m) => m.name);
                      const lightboxGroupLabel = isNewcomer
                        ? weekLabel
                        : group?.name ?? getMemberStatusLabel(member.status);

                      return (
                        <tr
                          key={member.id}
                          onClick={() => onRowActivate(member.id)}
                          className={`cursor-pointer transition-colors group ${
                            bulkMode && bulkSelected.has(member.id)
                              ? "bg-teal-50/70 hover:bg-teal-50"
                              : isDeceased
                              ? "bg-slate-50/40 hover:bg-slate-100/70"
                              : isNewcomer &&
                                member.newcomerStage === "보류·중단"
                              ? "bg-amber-50/25 hover:bg-amber-50/50"
                              : "hover:bg-teal-50/40"
                          }`}
                        >
                          {bulkMode && (
                            <td
                              className="py-1.5 pl-4 pr-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                aria-label={`${member.name} 선택`}
                                checked={bulkSelected.has(member.id)}
                                onChange={() => toggleBulkSelect(member.id)}
                                className="w-4 h-4 accent-teal-700 cursor-pointer align-middle"
                              />
                            </td>
                          )}
                          {/* 성도 / 직분 (3:4 세로 꽉 찬 큼직한 사진 + 최소 상하 여백 py-1.5) */}
                          <td className="py-1.5 pl-3 pr-2 2xl:px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              {member.photoDataUrl ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxTarget({
                                      member,
                                      groupLabel: lightboxGroupLabel,
                                    });
                                  }}
                                  title="클릭하여 큰 사진 보기"
                                  className="shrink-0 rounded-lg overflow-hidden hover:ring-2 hover:ring-teal-500 transition-all focus:outline-none"
                                >
                                  <MemberAvatar member={member} size="list" />
                                </button>
                              ) : (
                                <MemberAvatar member={member} size="list" />
                              )}
                              <div className="min-w-0">
                                <p
                                  className={`font-bold text-base flex items-center gap-1.5 min-w-0 ${
                                    isDeceased
                                      ? "text-slate-700"
                                      : "text-slate-900"
                                  }`}
                                >
                                  <span className="truncate">
                                    {isDeceased
                                      ? `故 ${member.name}`
                                      : member.name}
                                  </span>
                                  {member.status === "장결자" &&
                                    mainTab !== "absentee" && <AbsenteeBadge />}
                                  {member.status === "해외·기타" &&
                                    mainTab !== "overseas" && <OverseasBadge />}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {sortMode === "family" && familyTags.get(member.id)
                                    ? `${familyTags.get(member.id)} · `
                                    : ""}
                                  {isNewcomer ? weekLabel : formatMemberRole(member)}
                                  {getMemberAgeLabel(member) && (
                                    <span className="tabular-nums"> · {getMemberAgeLabel(member)}</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-1.5 px-2 2xl:px-3">
                            {isDeceased ? (
                              <span className="inline-flex items-center shrink-0 whitespace-nowrap tabular-nums text-xs font-semibold px-2 py-0.5 rounded-lg border bg-slate-100 text-slate-600 border-slate-300">
                                故 ·{"\u00a0"}
                                {member.deceasedDate
                                  ? `${formatDotDate(member.deceasedDate)}`
                                  : "소천"}
                              </span>
                            ) : isNewcomer ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-lg border bg-emerald-50 text-emerald-800 border-emerald-200 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                {weekLabel}
                              </span>
                            ) : member.status === "장결자" ? (
                              prevGroup ? (
                                <span
                                  className={`inline-flex max-w-full items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap opacity-80 ${getSafeCellGroupStyle(prevGroup.color).bg} ${getSafeCellGroupStyle(prevGroup.color).text} ${getSafeCellGroupStyle(prevGroup.color).border}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getSafeCellGroupStyle(prevGroup.color).dot}`}
                                  />
                                  <span className="truncate">{prevGroup.name}</span>
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-slate-500">
                                  {tx("소속 목장 없음")}
                                </span>
                              )
                            ) : member.status === "이명/휴적" ||
                              member.status === "해외·기타" ? (
                              <span className="text-xs font-medium text-slate-500 truncate block">
                                {prevGroup
                                  ? `기존 ${prevGroup.name}`
                                  : "미배정"}
                              </span>
                            ) : member.status === "미정착(방문종료)" ? (
                              <span className="text-xs font-medium text-stone-500">
                                방문 종료
                              </span>
                            ) : group ? (
                              <span
                                className={`inline-flex max-w-full items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${groupStyle.dot}`}
                                />
                                <span className="truncate">{group.name}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-slate-300">-</span>
                            )}
                          </td>

                          <td className="py-1.5 px-2 2xl:px-3">
                            {isDeceased ? (
                              <span className="text-xs text-slate-600 truncate block">
                                {survivingFamilyNames.length > 0
                                  ? survivingFamilyNames.join(", ")
                                  : "-"}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {teams.length > 0 ? (
                                  teams.map((t) => (
                                    <span
                                      key={t.id}
                                      className="max-w-full truncate text-[12px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600"
                                    >
                                      {t.name}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-slate-300">
                                    -
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-1.5 px-2 2xl:px-3 text-xs text-slate-600 truncate">
                            {member.household}
                          </td>

                          <td className="py-1.5 px-2 2xl:px-3 text-xs text-slate-700 font-medium tabular-nums whitespace-nowrap">
                            {member.phone || "-"}
                          </td>

                          <td className="py-1.5 px-2 2xl:px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {lastVisit ?? (
                              <span className="text-slate-300">기록 없음</span>
                            )}
                          </td>

                          <td className="py-1.5 px-2 text-center">
                            {renderEditButton(member)}
                          </td>

                          <td className="py-1.5 pl-2 pr-3 2xl:px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {member.status === "장결자" ||
                              member.status === "해외·기타" ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    returnMemberToActive(member.id);
                                  }}
                                  title={
                                    member.status === "해외·기타"
                                      ? "귀국·복귀 — 출석 상태로 전환"
                                      : "출석 상태로 복귀"
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200 text-xs font-semibold"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  복귀
                                </button>
                              ) : isNewcomer ? (
                                <span
                                  className={`text-[12px] font-semibold px-2 py-0.5 rounded-md border ${
                                    member.newcomerStage === "보류·중단"
                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                      : "bg-teal-50 text-teal-800 border-teal-200"
                                  }`}
                                >
                                  {member.newcomerStage ?? "진행중"}
                                </span>
                              ) : (
                                <span
                                  className={`text-[12px] font-semibold px-2 py-0.5 rounded-md border ${STATUS_BADGE_STYLES[member.status]}`}
                                >
                                  {getMemberStatusLabel(member.status)}
                                </span>
                              )}
                              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-teal-600 transition-colors shrink-0" />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-200">
            {sections.map((sec) => (
              <React.Fragment key={sec.key}>
                {sec.label && (
                  <div
                    className={`px-4 py-1.5 text-xs ${SECTION_TONE_CLASS[sec.tone ?? "plain"]}`}
                  >
                    {renderSectionHeaderContent(sec)}
                  </div>
                )}
            {sec.members.map((member) => {
              const isDeceased = member.status === "소천";
              const isNewcomer = member.status === "새가족";
              const group = cellGroups.find((g) => g.id === member.cellGroupId);
              const prevGroup = cellGroups.find(
                (g) => g.id === member.previousGroupId
              );
              const groupStyle = getSafeCellGroupStyle(group?.color);
              const teams = ministryTeams.filter((t) =>
                member.ministryTeamIds.includes(t.id)
              );
              const weekLabel = isNewcomer
                ? formatNewcomerWeekLabel(
                    getNewcomerWeekCount(member.id, sundayMorningAttendance)
                  )
                : "";

              return (
                <div
                  key={member.id}
                  onClick={() => onRowActivate(member.id)}
                  className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-3 ${
                    bulkMode && bulkSelected.has(member.id)
                      ? "bg-teal-50/70"
                      : isDeceased
                      ? "bg-slate-50/50 hover:bg-slate-100/60"
                      : "hover:bg-slate-50 active:bg-teal-50/40"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {bulkMode && (
                      <input
                        type="checkbox"
                        aria-label={`${member.name} 선택`}
                        checked={bulkSelected.has(member.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleBulkSelect(member.id)}
                        className="mt-1 w-5 h-5 shrink-0 accent-teal-700 cursor-pointer"
                      />
                    )}
                    {member.photoDataUrl ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxTarget({
                            member,
                            groupLabel: isNewcomer
                              ? weekLabel
                              : group?.name ?? getMemberStatusLabel(member.status),
                          });
                        }}
                        title="클릭하여 큰 사진 보기"
                        className="shrink-0 rounded-lg overflow-hidden mt-0.5"
                      >
                        <MemberAvatar member={member} size="list" />
                      </button>
                    ) : (
                      <MemberAvatar
                        member={member}
                        size="list"
                        className="mt-0.5"
                      />
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-base font-bold ${
                            isDeceased ? "text-slate-700" : "text-slate-900"
                          }`}
                        >
                          {isDeceased ? `故 ${member.name}` : member.name}
                        </span>
                        {member.status === "장결자" && mainTab !== "absentee" && (
                          <AbsenteeBadge />
                        )}
                      <span className="text-xs text-slate-500">
                        {sortMode === "family" && familyTags.get(member.id)
                          ? `${familyTags.get(member.id)} · `
                          : ""}
                        {isNewcomer ? weekLabel : formatMemberRole(member)}
                        {getMemberAgeLabel(member) && (
                          <span className="tabular-nums"> · {getMemberAgeLabel(member)}</span>
                        )}
                      </span>

                      {isDeceased ? (
                        <span className="shrink-0 whitespace-nowrap tabular-nums text-[13px] font-semibold px-2 py-0.5 rounded-md border bg-slate-100 text-slate-600 border-slate-300">
                          故 ·{"\u00a0"}
                          {member.deceasedDate
                            ? `${formatDotDate(member.deceasedDate)} 소천`
                            : "소천"}
                        </span>
                      ) : isNewcomer ? (
                        <span
                          className={`text-[13px] font-semibold px-2 py-0.5 rounded-md border ${
                            member.newcomerStage === "보류·중단"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {member.newcomerStage ?? "진행중"}
                        </span>
                      ) : member.status === "출석" && group ? (
                        <span
                          className={`text-[13px] font-semibold px-2 py-0.5 rounded-md border ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                        >
                          {group.name}
                        </span>
                      ) : prevGroup ? (
                        <span className="text-[13px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {member.status === "장결자" ? prevGroup.name : `기존 ${prevGroup.name}`}
                        </span>
                      ) : null}

                      {!isDeceased &&
                        !isNewcomer &&
                        !(member.status === "장결자" && mainTab !== "absentee") && (
                        <span
                          className={`text-[13px] font-semibold px-2 py-0.5 rounded-md border ${STATUS_BADGE_STYLES[member.status]}`}
                        >
                          {getMemberStatusLabel(member.status)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Home className="w-3 h-3 text-slate-400" />
                        {member.household}
                      </span>
                      {member.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {member.phone}
                        </span>
                      )}
                    </div>

                    {!isDeceased && teams.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {teams.map((t) => (
                          <span
                            key={t.id}
                            className="text-[13px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!bulkMode && renderEditButton(member, true)}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                </div>
              );
            })}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Member Detail Drawer */}
      <MemberDetailDrawer
        member={selectedMember}
        onClose={() => setSelectedMemberId(null)}
        onEdit={handleOpenEdit}
        onSelectMember={(nextId) => setSelectedMemberId(nextId)}
      />

      {/* Add / Edit Member Modal */}
      <MemberFormModal
        isOpen={isFormOpen}
        editingMember={editingMember}
        allMembers={members}
        cellGroups={cellGroups}
        ministryTeams={ministryTeams}
        onClose={() => setIsFormOpen(false)}
        onSave={handleSaveMember}
        onDelete={(memberId) => {
          deleteMember(memberId);
          if (selectedMemberId === memberId) {
            setSelectedMemberId(null);
          }
          setEditingMember(null);
          setIsFormOpen(false);
        }}
        onSyncFamilyAddress={updateFamilyAddresses}
      />

      {/* Emergency Contact Directory Print Modal */}
      <EmergencyDirectoryModal
        isOpen={isDirectoryOpen}
        onClose={() => setIsDirectoryOpen(false)}
      />

      {/* All Members Custom Roster Print Modal (공동의회·제직회·전교인 명단) */}
      <AllMembersPrintModal
        isOpen={isRosterPrintOpen}
        onClose={() => setIsRosterPrintOpen(false)}
      />

      {/* CSV 일괄 등록 (담임목사 전용) */}
      {canBulkEdit && (
        <MemberCsvImportModal
          isOpen={isCsvImportOpen}
          onClose={() => setIsCsvImportOpen(false)}
          onDone={(msg) => {
            setBulkToast(msg);
            window.setTimeout(() => setBulkToast(null), 7000);
          }}
        />
      )}

      {/* Member Large Photo Lightbox Modal */}
      <MemberPhotoLightbox
        member={lightboxTarget?.member ?? null}
        groupLabel={lightboxTarget?.groupLabel}
        onClose={() => setLightboxTarget(null)}
      />
    </div>
  );
}
