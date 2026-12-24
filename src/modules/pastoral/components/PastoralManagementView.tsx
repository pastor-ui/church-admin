"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MessageSquareHeart,
  Search,
  Calendar,
  Pin,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
  Printer,
  Download,
  BookHeart,
  CheckCircle2,
  Filter,
  UserSearch,
  Plus,
  RotateCw,
} from "lucide-react";
import {
  formatDotDate,
  getTodayISO,
  useChurchStore,
  type MemberUpsertPayload,
} from "@/lib/mock-store";
import { matchKoreanSearch } from "@/lib/korean-search";
import { PageTitle } from "@/components/PageTitle";
import {
  UI_TABLE_CTRL_INPUT,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_ICON,
  UI_TOOLBAR_INPUT,
  UI_TOOLBAR_SELECT,
} from "@/lib/ui-tokens";
import { getSafeCellGroupStyle } from "@/modules/groups";
import type { Member } from "@/modules/members/types";
import { MemberDetailDrawer } from "@/modules/members/components/MemberDetailDrawer";
import { MemberFormModal } from "@/modules/members/components/MemberFormModal";
import { computeUnvisitedMembers } from "../unvisited";
import {
  VISITATION_TYPES,
  type VisitationRecord,
  type VisitationType,
} from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { formatMemberRole } from "@/modules/members/roles";

type PeriodFilter = "all" | "this_month" | "last_3m" | `year:${number}`;

export function PastoralManagementView() {
  const tx = useLabelText();
  const {
    members,
    cellGroups,
    ministryTeams,
    visitations,
    settings,
    addVisitation,
    updateVisitation,
    toggleVisitationPin,
    deleteVisitation,
    addMember,
    updateMember,
    deleteMember,
    updateSettings,
  } = useChurchStore();

  // ── 0. 인페이지(In-page) 목회 노트 슬라이드 패널 & 성도 수정 모달 상태 ──
  const [drawerMemberId, setDrawerMemberId] = useState<string | null>(null);
  const [editingMemberModal, setEditingMemberModal] = useState<Member | null>(
    null
  );

  // ── 1. 상단 빠른 심방 입력 상태 ──────────────────────────────────
  const [date, setDate] = useState<string>(getTodayISO);
  const [memberQuery, setMemberQuery] = useState<string>("");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightIndex, setHighlightIndex] = useState<number>(0);
  const [visitType, setVisitType] = useState<VisitationType>("전화");
  const [memo, setMemo] = useState<string>("");
  const [pinned, setPinned] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const memberInputRef = useRef<HTMLInputElement>(null);
  const memoInputRef = useRef<HTMLTextAreaElement>(null);

  // ── 2. 중단 핀 고정 & 장기 미심방 접기/펼치기 상태 ───────────────
  const [pinnedExpanded, setPinnedExpanded] = useState<boolean>(true);
  const [unvisitedExpanded, setUnvisitedExpanded] = useState<boolean>(false);
  const [unvisitedMonths, setUnvisitedMonths] = useState<3 | 6>(3);
  const quickFormRef = useRef<HTMLElement>(null);

  // ── 3. 하단 전체 심방 기록 필터 & 인라인 수정 상태 ───────────────
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<VisitationType | "전체">("전체");
  const [listSearch, setListSearch] = useState<string>("");
  const [focusMemberId, setFocusMemberId] = useState<string | null>(null);

  // 인라인 수정 상태
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState<string>("");
  const [editType, setEditType] = useState<VisitationType>("전화");
  const [editMemo, setEditMemo] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const memberMap = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const groupMap = useMemo(() => {
    const map = new Map<string, (typeof cellGroups)[number]>();
    for (const g of cellGroups) map.set(g.id, g);
    return map;
  }, [cellGroups]);

  const getMemberGroupMeta = (memberId: string) => {
    const m = memberMap.get(memberId);
    if (!m) {
      return {
        label: "미확인",
        groupId: "",
        style: getSafeCellGroupStyle("slate"),
      };
    }
    if (m.status === "새가족") {
      return {
        label: "새가족",
        groupId: "__newcomer__",
        style: getSafeCellGroupStyle("emerald"),
      };
    }
    if (m.status === "장결자") {
      const prev = m.previousGroupId ? groupMap.get(m.previousGroupId) : null;
      return {
        label: prev ? `장결(${prev.name})` : "장결자",
        groupId: "__absentee__",
        style: getSafeCellGroupStyle("amber"),
      };
    }
    if (m.status === "해외·기타") {
      return {
        label: "해외·기타",
        groupId: "__overseas__",
        style: getSafeCellGroupStyle("sky"),
      };
    }
    if (m.status === "소천") {
      return {
        label: "소천",
        groupId: "__archived__",
        style: getSafeCellGroupStyle("slate"),
      };
    }
    const g = groupMap.get(m.cellGroupId);
    return {
      label: g?.name ?? "미배정",
      groupId: g?.id ?? "",
      style: getSafeCellGroupStyle(g?.color),
    };
  };

  // 입력 자동완성 대상 (활동 성도 + 장결자)
  const eligibleMembers = useMemo(
    () =>
      members
        .filter(
          (m) =>
            m.status !== "소천" &&
            m.status !== "이명/휴적" &&
            m.status !== "미정착(방문종료)"
        )
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [members]
  );

  // 핵심: 1글자/초성 이상 입력했을 때만 후보 계산 (빈칸 클릭 시 자동 펼침 금지)
  const autocompleteCandidates = useMemo(() => {
    const q = memberQuery.trim();
    if (!q) return [];
    return eligibleMembers
      .filter((m) => matchKoreanSearch(m.name, q))
      .slice(0, 8)
      .map((m) => ({
        member: m,
        groupLabel: getMemberGroupMeta(m.id).label,
      }));
  }, [eligibleMembers, memberQuery, memberMap, groupMap]);

  const selectedMember = selectedMemberId
    ? memberMap.get(selectedMemberId) ?? null
    : null;

  const handlePickMember = (id: string, name: string) => {
    setSelectedMemberId(id);
    setMemberQuery(name);
    setDropdownOpen(false);
    setHighlightIndex(0);
    setTimeout(() => memoInputRef.current?.focus(), 20);
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let targetId = selectedMemberId;
    if (!targetId && autocompleteCandidates.length > 0) {
      targetId = autocompleteCandidates[0].member.id;
    }
    if (!targetId) {
      showToast("대상 성도를 먼저 검색해서 선택해 주세요.");
      memberInputRef.current?.focus();
      return;
    }
    if (!memo.trim()) {
      showToast("심방 내용 또는 기도제목을 입력해 주세요.");
      memoInputRef.current?.focus();
      return;
    }

    addVisitation({
      memberId: targetId,
      date,
      type: visitType,
      memo: memo.trim(),
      pinned,
    });

    const target = memberMap.get(targetId);
    showToast(`${target?.name ?? "성도"}님의 심방 기록이 저장되었습니다.`);
    setSelectedMemberId("");
    setMemberQuery("");
    setDropdownOpen(false);
    setMemo("");
    setPinned(false);
    setTimeout(() => memberInputRef.current?.focus(), 30);
  };

  // 정렬된 전체 심방 목록
  const sortedVisitations = useMemo(
    () =>
      [...visitations].sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : b.createdAt.localeCompare(a.createdAt);
      }),
    [visitations]
  );

  // 핀 고정된 돌봄 메모 목록
  const pinnedVisitations = useMemo(
    () => sortedVisitations.filter((v) => v.pinned),
    [sortedVisitations]
  );

  // 장기 미심방 성도 (90일 / 180일 · 기준일 = 마지막 심방·등록일·새로 집계 기준일 중 최근)
  const unvisitedBaseline = settings.unvisitedBaselineDate;
  const unvisitedMembers = useMemo(
    () =>
      computeUnvisitedMembers(
        members,
        visitations,
        unvisitedMonths,
        unvisitedBaseline,
        getTodayISO()
      ),
    [members, visitations, unvisitedMonths, unvisitedBaseline]
  );

  // '새로 집계' 팝오버 (기준일만 설정 — 심방 기록은 그대로)
  const [recountOpen, setRecountOpen] = useState(false);
  const [recountDate, setRecountDate] = useState<string>(getTodayISO());
  const recountRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!recountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!recountRef.current?.contains(e.target as Node)) setRecountOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [recountOpen]);
  const applyUnvisitedBaseline = (date: string | undefined) => {
    updateSettings({ unvisitedBaselineDate: date });
    setRecountOpen(false);
    setUnvisitedExpanded(true);
  };

  const handleSelectForQuickVisit = (memberId: string, name: string) => {
    setSelectedMemberId(memberId);
    setMemberQuery(name);
    setDropdownOpen(false);
    setHighlightIndex(0);
    quickFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => memoInputRef.current?.focus(), 200);
  };

  // 연도 목록 (동적)
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([Number(getTodayISO().slice(0, 4)) || 2026]);
    for (const v of visitations) {
      const y = Number(v.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [visitations]);

  // 필터링된 심방 타임라인 목록
  const filteredVisitations = useMemo(() => {
    const today = getTodayISO();
    const thisMonthPrefix = today.slice(0, 7);
    const threeMonthsAgoDate = (() => {
      const d = new Date(`${today}T00:00:00`);
      d.setMonth(d.getMonth() - 3);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
    })();

    const q = listSearch.trim().toLowerCase();

    return sortedVisitations.filter((v) => {
      if (focusMemberId && v.memberId !== focusMemberId) return false;

      if (typeFilter !== "전체" && v.type !== typeFilter) return false;

      if (periodFilter === "this_month") {
        if (!v.date.startsWith(thisMonthPrefix)) return false;
      } else if (periodFilter === "last_3m") {
        if (v.date < threeMonthsAgoDate) return false;
      } else if (periodFilter.startsWith("year:")) {
        const yr = periodFilter.slice(5);
        if (!v.date.startsWith(`${yr}-`)) return false;
      }

      if (groupFilter !== "all") {
        const gMeta = getMemberGroupMeta(v.memberId);
        if (gMeta.groupId !== groupFilter) return false;
      }

      if (q) {
        const m = memberMap.get(v.memberId);
        const nameMatch = m ? matchKoreanSearch(m.name, listSearch.trim()) : false;
        const memoMatch = v.memo.toLowerCase().includes(q);
        const typeMatch = v.type.toLowerCase().includes(q);
        if (!nameMatch && !memoMatch && !typeMatch) return false;
      }

      return true;
    });
  }, [
    sortedVisitations,
    focusMemberId,
    typeFilter,
    periodFilter,
    groupFilter,
    listSearch,
    memberMap,
    groupMap,
  ]);

  const startEdit = (v: VisitationRecord) => {
    setEditingId(v.id);
    setEditDate(v.date);
    setEditType(v.type);
    setEditMemo(v.memo);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditMemo("");
  };

  const saveEdit = (id: string) => {
    if (!editMemo.trim()) return;
    updateVisitation(id, {
      date: editDate || getTodayISO(),
      type: editType,
      memo: editMemo.trim(),
    });
    setEditingId(null);
    showToast("심방 기록이 수정되었습니다.");
  };

  const handleSafeDelete = (v: VisitationRecord) => {
    const target = memberMap.get(v.memberId);
    if (
      window.confirm(
        `[${formatDotDate(v.date)}] ${
          target?.name ?? "성도"
        }님의 '${v.type}' 심방 기록을 삭제하시겠습니까?\n(삭제된 기록은 교적 관리 목회 노트에서도 함께 제거됩니다.)`
      )
    ) {
      deleteVisitation(v.id);
      if (editingId === v.id) setEditingId(null);
      showToast("심방 기록이 삭제되었습니다.");
    }
  };

  const handleExportCsv = () => {
    const esc = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const headers = ["날짜", "성도명", "직분", tx("소속 목장"), "심방 구분", "핀 고정", "심방 내용"];
    const lines = [headers.map(esc).join(",")];
    for (const v of filteredVisitations) {
      const m = memberMap.get(v.memberId);
      const gMeta = getMemberGroupMeta(v.memberId);
      lines.push(
        [
          v.date,
          m ? (m.status === "소천" ? `故 ${m.name}` : m.name) : "미확인",
          m ? formatMemberRole(m) : "-",
          gMeta.label,
          v.type,
          v.pinned ? "고정" : "",
          v.memo,
        ]
          .map(esc)
          .join(",")
      );
    }
    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_심방기록_${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const focusMember = focusMemberId ? memberMap.get(focusMemberId) ?? null : null;
  const drawerMember = drawerMemberId
    ? memberMap.get(drawerMemberId) ?? null
    : null;

  const handleSaveMemberEdit = (
    payload: MemberUpsertPayload,
    editingId?: string
  ) => {
    if (editingId) {
      updateMember(editingId, payload);
      showToast(`${payload.name} 성도님 정보가 수정되었습니다.`);
    } else {
      addMember(payload);
    }
    setEditingMemberModal(null);
  };

  const handleDeleteMemberFromModal = (memberId: string) => {
    deleteMember(memberId);
    setEditingMemberModal(null);
    if (drawerMemberId === memberId) setDrawerMemberId(null);
    showToast("성도 정보가 영구 삭제되었습니다.");
  };

  return (
    <div className="space-y-5">
      {/* 토스트 알림 */}
      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {toast}
        </div>
      )}

      {/* A4 인쇄 전용 헤더 */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <p className="text-xs font-semibold text-slate-500">
          {settings.officialName} 목회 심방 대장
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
          심방 기록 현황 ({filteredVisitations.length}건)
        </h1>
        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
          출력일: {formatDotDate(getTodayISO())}
          {focusMember ? ` · 대상 성도: ${focusMember.name}` : ""}
        </p>
      </div>

      {/* 상단 페이지 헤더 */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <PageTitle
          href="/pastoral"
          subtitle="전체 성도 심방 기록을 빠르게 입력·조회하고, 중요한 기도제목은 핀으로 고정해 챙깁니다. (교적 관리 목회 노트와 실시간 연동)"
        />
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 tabular-nums">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-300">
            전체 심방 <strong className="text-slate-900">{visitations.length}건</strong>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            📌 핀 고정 <strong>{pinnedVisitations.length}건</strong>
          </span>
          <button
            type="button"
            onClick={() => setUnvisitedExpanded((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold transition-colors ${
              unvisitedExpanded
                ? "bg-rose-700 text-white border-rose-700"
                : "bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100"
            }`}
          >
            <UserSearch className="w-3.5 h-3.5" />
            최근 {unvisitedMonths}개월 미심방 ({unvisitedMembers.length}명)
          </button>
        </div>
      </div>

      {/* ① 상단 빠른 심방 입력 카드 (인라인 즉시 입력) */}
      <section
        ref={quickFormRef}
        className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4"
      >
        <div className="flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                빠른 심방 입력
              </h2>
              <p className="text-xs text-slate-500">
                성도 이름(초성 가능)을 1글자 이상 입력해 선택하고 심방 구분·메모를 바로 저장하세요
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPinned((v) => !v)}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
              pinned
                ? "bg-amber-100 border-amber-300 text-amber-900"
                : "bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Pin
              className={`w-3.5 h-3.5 ${
                pinned ? "fill-amber-600 text-amber-700" : ""
              }`}
            />
            📌 기억 핀 고정
          </button>
        </div>

        <form onSubmit={handleQuickSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            {/* 날짜 */}
            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                심방 날짜
              </label>
              <div className="relative">
                <Calendar className="w-[18px] h-[18px] text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${UI_TOOLBAR_INPUT} w-full pl-10 pr-3.5 text-[16px] font-bold tabular-nums`}
                />
              </div>
            </div>

            {/* 대상 성도 검색 (1글자 이상 입력 시에만 자동완성 + ↑/↓/Enter/Esc) */}
            <div className="md:col-span-4 relative">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  대상 성도 검색
                </label>
                {selectedMember && (
                  <span className="text-[11.5px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
                    {selectedMember.name} ({formatMemberRole(selectedMember)})
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={memberInputRef}
                  type="text"
                  value={memberQuery}
                  onBlur={() => setTimeout(() => setDropdownOpen(false), 160)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMemberQuery(val);
                    setSelectedMemberId("");
                    setHighlightIndex(0);
                    setDropdownOpen(val.trim().length > 0);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "ArrowDown") {
                      if (autocompleteCandidates.length > 0) {
                        e.preventDefault();
                        setDropdownOpen(true);
                        setHighlightIndex((prev) =>
                          (prev + 1) % autocompleteCandidates.length
                        );
                      }
                    } else if (e.key === "ArrowUp") {
                      if (autocompleteCandidates.length > 0) {
                        e.preventDefault();
                        setDropdownOpen(true);
                        setHighlightIndex((prev) =>
                          prev <= 0
                            ? autocompleteCandidates.length - 1
                            : prev - 1
                        );
                      }
                    } else if (e.key === "Escape") {
                      setDropdownOpen(false);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      if (dropdownOpen && autocompleteCandidates.length > 0) {
                        const picked =
                          autocompleteCandidates[highlightIndex] ??
                          autocompleteCandidates[0];
                        handlePickMember(picked.member.id, picked.member.name);
                      } else if (selectedMemberId) {
                        memoInputRef.current?.focus();
                      }
                    }
                  }}
                  placeholder="이름 또는 초성 입력 (예: 김민수, ㄱㅁㅅ)"
                  className={`${UI_TOOLBAR_INPUT} w-full pl-9 pr-8 font-semibold text-slate-900 placeholder:font-normal`}
                />
                {memberQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setMemberQuery("");
                      setSelectedMemberId("");
                      setDropdownOpen(false);
                      memberInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {dropdownOpen && memberQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-[68px] z-30 rounded-xl bg-white border border-slate-300 shadow-xl max-h-56 overflow-y-auto py-1">
                  {autocompleteCandidates.length === 0 ? (
                    <p className="px-3.5 py-3 text-xs text-slate-400 text-center">
                      일치하는 성도가 없습니다.
                    </p>
                  ) : (
                    autocompleteCandidates.map(
                      ({ member, groupLabel }, idx) => (
                        <button
                          key={member.id}
                          type="button"
                          onMouseDown={() =>
                            handlePickMember(member.id, member.name)
                          }
                          onMouseEnter={() => setHighlightIndex(idx)}
                          className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                            idx === highlightIndex
                              ? "bg-teal-50 text-teal-900 font-bold"
                              : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span className="font-bold text-sm text-slate-900">
                            {member.name}
                          </span>
                          <span className="text-slate-500">
                            {formatMemberRole(member)} · {groupLabel}
                          </span>
                        </button>
                      )
                    )
                  )}
                </div>
              )}
            </div>

            {/* 심방 구분 5종 원클릭 버튼 */}
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                심방 구분
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VISITATION_TYPES.map((vt) => (
                  <button
                    key={vt.type}
                    type="button"
                    onClick={() => setVisitType(vt.type)}
                    className={`${UI_TOOLBAR_BTN} border ${
                      visitType === vt.type
                        ? vt.activeClass
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {vt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 심방 내용 · 기도제목 메모 + 저장 버튼 */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                심방 내용 · 기도제목 메모
              </label>
              <textarea
                ref={memoInputRef}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    (e.ctrlKey || e.metaKey) &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    handleQuickSubmit(e);
                  }
                }}
                rows={2}
                placeholder="심방 내용, 가족 안부, 기도제목, 후속 돌봄 사항 등을 간단히 기록하세요 (Ctrl+Enter 저장)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={
                (!selectedMemberId && autocompleteCandidates.length === 0) ||
                !memo.trim()
              }
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:h-[62px] rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold shadow-xs transition-colors shrink-0"
            >
              <Check className="w-4 h-4" />
              심방 저장
            </button>
          </div>
        </form>
      </section>

      {/* ② 중단 📌 기억 핀 고정 돌봄 메모 모아보기 (접기/펼치기 지원) */}
      <section className="no-print bg-white rounded-2xl border border-amber-300/80 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setPinnedExpanded((v) => !v)}
          className="w-full px-5 py-3.5 bg-amber-50/70 hover:bg-amber-50 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <div className="flex items-center gap-2">
            <Pin className="w-4 h-4 text-amber-600 fill-amber-500 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-amber-950">
              기억 핀 고정 돌봄 메모
            </h2>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 tabular-nums">
              {pinnedVisitations.length}건
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
            {pinnedExpanded ? "접기" : "펼치기"}
            {pinnedExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {pinnedExpanded && (
          <div className="p-4">
            {pinnedVisitations.length === 0 ? (
              <p className="text-xs text-slate-500 py-1 px-1">
                핀 고정된 돌봄 메모가 없습니다. 계속 챙겨야 할 기도제목이나 심방 사항에 📌 핀을 눌러 고정해 두세요.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pinnedVisitations.map((v) => {
                  const m = memberMap.get(v.memberId);
                  const gMeta = getMemberGroupMeta(v.memberId);
                  const typeMeta =
                    VISITATION_TYPES.find((t) => t.type === v.type) ??
                    VISITATION_TYPES[4];
                  const isEditingThis = editingId === v.id;
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/35 p-3.5 flex flex-col justify-between gap-2"
                    >
                      {isEditingThis ? (
                        <div className="space-y-2.5 bg-white p-3 rounded-xl border border-amber-300">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {m?.name ?? "성도"} 심방 수정
                            </span>
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                            />
                            <div className="flex flex-wrap gap-1">
                              {VISITATION_TYPES.map((vt) => (
                                <button
                                  key={vt.type}
                                  type="button"
                                  onClick={() => setEditType(vt.type)}
                                  className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${
                                    editType === vt.type
                                      ? vt.activeClass
                                      : "bg-white text-slate-600 border-slate-300"
                                  }`}
                                >
                                  {vt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <textarea
                            value={editMemo}
                            onChange={(e) => setEditMemo(e.target.value)}
                            rows={2}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(v.id)}
                              disabled={!editMemo.trim()}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-bold"
                            >
                              <Check className="w-3.5 h-3.5" />
                              수정 저장
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            onClick={() => startEdit(v)}
                            title="클릭하여 심방 기록 바로 수정"
                            className="space-y-1.5 cursor-pointer rounded-lg p-1.5 -m-1.5 hover:bg-amber-100/50 transition-colors"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-extrabold text-slate-900">
                                  {m
                                    ? m.status === "소천"
                                      ? `故 ${m.name}`
                                      : m.name
                                    : "성도"}
                                </span>
                                {m && (
                                  <span className="text-xs text-slate-500 font-medium">
                                    {formatMemberRole(m)}
                                  </span>
                                )}
                                <span
                                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${gMeta.style.bg} ${gMeta.style.text} ${gMeta.style.border}`}
                                >
                                  {gMeta.label}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.label}
                                </span>
                              </div>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {formatDotDate(v.date)}
                              </span>
                            </div>
                            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                              {v.memo}
                            </p>
                          </div>

                          <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-amber-200/60">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDrawerMemberId(v.memberId);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-teal-800 hover:bg-white transition-colors"
                            >
                              <BookHeart className="w-3.5 h-3.5" />
                              목회 노트
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleVisitationPin(v.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-amber-800 hover:bg-amber-100"
                            >
                              <Pin className="w-3 h-3 fill-amber-600" />
                              핀 해제
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ②-2 장기 미심방 성도 사각지대 찾기 패널 (3개월 / 6개월 전환) */}
      <section className="no-print bg-white rounded-2xl border border-rose-200/90 shadow-sm">
        <div className="px-5 py-3 bg-rose-50/55 rounded-t-2xl flex flex-wrap items-center justify-between gap-2 max-md:flex-col max-md:items-stretch max-md:px-3.5 max-[24.3rem]:px-2.5">
          <button
            type="button"
            onClick={() => setUnvisitedExpanded((v) => !v)}
            className="flex items-center gap-2 text-left"
          >
            <UserSearch className="w-4 h-4 text-rose-600 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 whitespace-nowrap">
              최근 {unvisitedMonths}개월 미심방 성도
            </h2>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 tabular-nums whitespace-nowrap">
              {unvisitedMembers.length}명
            </span>
            {unvisitedBaseline && (
              <span className="max-md:hidden text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-slate-600 border border-slate-300 tabular-nums whitespace-nowrap">
                {formatDotDate(unvisitedBaseline)}부터 집계
              </span>
            )}
          </button>

          {/* 모바일: 둘째 줄에 집계 기준일 안내 + 버튼 (좁으면 안내만 통째로 윗줄로) */}
          <div className="flex flex-wrap items-center gap-2 max-md:relative max-md:justify-end max-md:gap-x-1">
            {unvisitedBaseline && (
              <span className="md:hidden mr-auto text-[11px] font-bold text-slate-600 tabular-nums whitespace-nowrap">
                {formatDotDate(unvisitedBaseline)}부터 집계
              </span>
            )}
            <div className="flex items-center gap-1.5 max-[24.3rem]:gap-1 md:contents">
              <div ref={recountRef} className="relative max-md:static">
                <button
                  type="button"
                  onClick={() => {
                    setRecountDate(unvisitedBaseline ?? getTodayISO());
                    setRecountOpen((v) => !v);
                  }}
                  aria-expanded={recountOpen}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold text-rose-800 hover:bg-rose-50 whitespace-nowrap max-md:px-1.5 max-md:text-[12px] max-[24.3rem]:px-1 max-[24.3rem]:text-[11px]"
                >
                  <RotateCw className="w-3.5 h-3.5 max-md:hidden" />
                  새로 집계
                </button>
                {recountOpen && (
                  <div
                    role="dialog"
                    aria-label="미심방 새로 집계"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-[290px] max-w-full md:max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-300 bg-white shadow-xl p-3.5 space-y-3 text-left"
                  >
                    <p className="text-[12px] leading-relaxed text-slate-600">
                      기존 심방 기록은 지워지지 않으며, 지정한 날짜부터 미심방 기간을
                      새로 계산합니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => applyUnvisitedBaseline(getTodayISO())}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      오늘부터 새로 집계
                    </button>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={recountDate}
                        max={getTodayISO()}
                        onChange={(e) => setRecountDate(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={!recountDate}
                        onClick={() => applyUnvisitedBaseline(recountDate)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-xs font-bold text-slate-700 whitespace-nowrap"
                      >
                        이 날짜부터
                      </button>
                    </div>
                    {unvisitedBaseline && (
                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          현재 {formatDotDate(unvisitedBaseline)}부터 집계 중
                        </p>
                        <button
                          type="button"
                          onClick={() => applyUnvisitedBaseline(undefined)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                        >
                          전체 기록 기준으로 되돌리기
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="inline-flex p-0.5 rounded-lg bg-white border border-rose-200 text-xs font-bold whitespace-nowrap max-md:text-[12px] max-[24.3rem]:text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setUnvisitedMonths(3);
                    setUnvisitedExpanded(true);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors max-md:px-1.5 max-[24.3rem]:px-1 ${
                    unvisitedMonths === 3
                      ? "bg-rose-700 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  3개월
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnvisitedMonths(6);
                    setUnvisitedExpanded(true);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors max-md:px-1.5 max-[24.3rem]:px-1 ${
                    unvisitedMonths === 6
                      ? "bg-rose-700 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  6개월
                </button>
              </div>
              <button
                type="button"
                onClick={() => setUnvisitedExpanded((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 hover:text-rose-950 whitespace-nowrap max-md:gap-0 max-md:py-1 max-[24.3rem]:[&_svg]:w-3.5 max-md:text-[12px] max-[24.3rem]:text-[11px]"
              >
                {unvisitedExpanded ? "접기" : "펼치기"}
                {unvisitedExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        {unvisitedExpanded && (
          <div className="p-4 border-t border-rose-100">
            {unvisitedMembers.length === 0 ? (
              <p className="text-xs text-emerald-700 font-semibold py-1">
                최근 {unvisitedMonths}개월 동안 미심방 사각지대 성도가 없습니다! 모든 활동 성도를 잘 돌보셨습니다.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {unvisitedMembers.map(({ member, lastDate }) => {
                  const gMeta = getMemberGroupMeta(member.id);
                  return (
                    <div
                      key={member.id}
                      onClick={() => setDrawerMemberId(member.id)}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-teal-50/40 hover:border-teal-300 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerMemberId(member.id);
                            }}
                            title="클릭하여 목회 노트 열기"
                            className="text-sm font-extrabold text-slate-900 hover:text-teal-700 hover:underline"
                          >
                            {member.name}
                          </button>
                          <span className="text-xs text-slate-500">
                            {formatMemberRole(member)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${gMeta.style.bg} ${gMeta.style.text} ${gMeta.style.border}`}
                          >
                            {gMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {lastDate
                            ? `마지막 심방: ${formatDotDate(lastDate)}`
                            : "심방 기록 없음"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectForQuickVisit(member.id, member.name);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shrink-0 whitespace-nowrap transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        심방 입력
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ③ 하단 전체 심방 기록 타임라인 목록 & 검색·필터 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
        {/* 필터 & 유틸 바 (인쇄 시 숨김) */}
        <div className="no-print px-5 py-4 border-b border-slate-300 space-y-3 bg-slate-50/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-2">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 mr-1 whitespace-nowrap max-md:col-span-2">
                <Filter className="w-4 h-4 text-teal-700" />
                전체 심방 기록
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 tabular-nums">
                  {filteredVisitations.length}건
                </span>
              </div>

              {/* 기간 선택 (공통 44px 규격) */}
              <select
                value={periodFilter}
                onChange={(e) =>
                  setPeriodFilter(e.target.value as PeriodFilter)
                }
                className={`${UI_TOOLBAR_SELECT} max-md:w-full max-md:min-w-0`}
              >
                <option value="all">전체 기간</option>
                <option value="this_month">이번 달</option>
                <option value="last_3m">최근 3개월</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={`year:${yr}`}>
                    {yr}년 전체
                  </option>
                ))}
              </select>

              {/* 목장별 필터 (공통 44px 규격) */}
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className={`${UI_TOOLBAR_SELECT} max-md:w-full max-md:min-w-0`}
              >
                <option value="all">{tx("전체 목장")}</option>
                {cellGroups.map((cg) => (
                  <option key={cg.id} value={cg.id}>
                    {cg.name}
                  </option>
                ))}
                <option value="__newcomer__">새가족</option>
                <option value="__absentee__">장결자</option>
                <option value="__overseas__">해외·기타</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full md:shrink-0 max-md:grid max-md:grid-cols-2">
              <button
                type="button"
                onClick={() => window.print()}
                className={`${UI_TOOLBAR_BTN} max-md:px-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
              >
                <Printer className={UI_TOOLBAR_ICON} />
                심방 내역 인쇄
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className={`${UI_TOOLBAR_BTN} max-md:px-2 bg-teal-700 hover:bg-teal-800 text-white`}
              >
                <Download className={UI_TOOLBAR_ICON} />
                CSV 내보내기
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            {/* 심방 구분 알약 필터 (표 헤더 소형 40px 통일) */}
            <div className="flex flex-wrap items-center gap-1.5 max-md:grid max-md:grid-cols-6">
              {(["전체", ...VISITATION_TYPES.map((t) => t.type)] as const).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`h-[40px] px-3.5 rounded-xl text-[14px] font-semibold border transition-colors whitespace-nowrap max-md:px-0 max-md:text-[13px] ${
                      typeFilter === t
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {t}
                  </button>
                )
              )}

              {focusMember && (
                <span className="h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-teal-50 border border-teal-300 text-[14px] font-semibold text-teal-900 ml-1 max-md:col-span-6 max-md:ml-0 max-md:justify-self-start">
                  성도 필터: {focusMember.name}
                  <button
                    type="button"
                    onClick={() => setFocusMemberId(null)}
                    className="text-teal-700 hover:text-teal-950"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              )}
            </div>

            {/* 성도 이름 · 내용 검색창 (표 헤더 소형 40px 통일) */}
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="성도 이름(초성)·내용 검색..."
                className={`${UI_TABLE_CTRL_INPUT} w-full pl-9 pr-8`}
              />
              {listSearch && (
                <button
                  type="button"
                  onClick={() => setListSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 타임라인 본문 */}
        {filteredVisitations.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-400 space-y-1">
            <MessageSquareHeart className="w-8 h-8 text-slate-300 mx-auto" />
            <p>조건에 해당하는 심방 기록이 없습니다.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {filteredVisitations.map((v) => {
              const m = memberMap.get(v.memberId);
              const gMeta = getMemberGroupMeta(v.memberId);
              const typeMeta =
                VISITATION_TYPES.find((t) => t.type === v.type) ??
                VISITATION_TYPES[4];
              const isEditing = editingId === v.id;

              return (
                <li
                  key={v.id}
                  className={`px-5 py-3.5 transition-colors break-inside-avoid ${
                    v.pinned ? "bg-amber-50/30" : "hover:bg-slate-50/70"
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {m?.name ?? "성도"} 심방 기록 수정
                        </span>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs tabular-nums"
                        />
                        <div className="flex flex-wrap gap-1">
                          {VISITATION_TYPES.map((vt) => (
                            <button
                              key={vt.type}
                              type="button"
                              onClick={() => setEditType(vt.type)}
                              className={`px-2 py-1 rounded-md text-xs font-semibold border ${
                                editType === vt.type
                                  ? vt.activeClass
                                  : "bg-white text-slate-600 border-slate-300"
                              }`}
                            >
                              {vt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        value={editMemo}
                        onChange={(e) => setEditMemo(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(v.id)}
                          disabled={!editMemo.trim()}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-bold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          수정 저장
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div
                        onClick={() => startEdit(v)}
                        title="클릭하여 심방 기록 바로 수정"
                        className="space-y-1.5 min-w-0 flex-1 cursor-pointer rounded-xl px-2 py-1 -mx-2 -my-1 hover:bg-slate-100/80 transition-colors"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-500 tabular-nums">
                            {formatDotDate(v.date)}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-md border ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                          <span className="text-sm font-extrabold text-slate-900">
                            {m
                              ? m.status === "소천"
                                ? `故 ${m.name}`
                                : m.name
                              : "미확인 성도"}
                          </span>
                          {m && (
                            <span className="text-xs font-medium text-slate-500">
                              {formatMemberRole(m)}
                            </span>
                          )}
                          <span
                            className={`text-[11.5px] font-semibold px-2 py-0.5 rounded-md border ${gMeta.style.bg} ${gMeta.style.text} ${gMeta.style.border}`}
                          >
                            {gMeta.label}
                          </span>
                          {v.pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                              <Pin className="w-2.5 h-2.5 fill-amber-600" />
                              고정
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                          {v.memo}
                        </p>
                      </div>

                      <div
                        className="no-print flex items-center gap-1 shrink-0 self-end sm:self-start"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrawerMemberId(v.memberId);
                          }}
                          title="현재 화면에서 목회 노트 열기"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-teal-800 bg-teal-50/70 hover:bg-teal-100 border border-teal-200/80 transition-colors whitespace-nowrap"
                        >
                          <BookHeart className="w-3.5 h-3.5" />
                          <span>목회 노트</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleVisitationPin(v.id);
                          }}
                          title={v.pinned ? "핀 고정 해제" : "기억 핀 고정"}
                          className={`p-1.5 rounded-lg transition-colors ${
                            v.pinned
                              ? "text-amber-600 bg-amber-50 hover:bg-amber-100"
                              : "text-slate-400 hover:text-amber-600 hover:bg-slate-100"
                          }`}
                        >
                          <Pin
                            className={`w-4 h-4 ${
                              v.pinned ? "fill-amber-500" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSafeDelete(v);
                          }}
                          title="심방 기록 삭제"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 인페이지(In-page) 성도 상세 목회 노트 슬라이드 패널 (페이지 이동 없이 실시간 양방향 연동) */}
      <MemberDetailDrawer
        member={drawerMember}
        onClose={() => setDrawerMemberId(null)}
        onEdit={(m) => setEditingMemberModal(m)}
        onSelectMember={(nextId) => setDrawerMemberId(nextId)}
      />

      {/* 목회 노트에서 성도 정보 수정 시 인페이지 모달 */}
      <MemberFormModal
        isOpen={Boolean(editingMemberModal)}
        editingMember={editingMemberModal}
        allMembers={members}
        cellGroups={cellGroups}
        ministryTeams={ministryTeams}
        onClose={() => setEditingMemberModal(null)}
        onSave={handleSaveMemberEdit}
        onDelete={handleDeleteMemberFromModal}
        onSyncFamilyAddress={(familyIds, nextAddress) => {
          familyIds.forEach((fid) => updateMember(fid, { address: nextAddress }));
        }}
      />
    </div>
  );
}
