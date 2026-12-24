"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Check,
  Shuffle,
  Search,
  RotateCcw,
  Eraser,
  Camera,
  Crown,
  Plus,
  GripVertical,
  ArrowDownToLine,
  Users,
  CheckSquare,
  Square,
  CalendarDays,
  Save,
  Undo2,
  Trash2,
  UserCheck,
} from "lucide-react";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import type { Member } from "@/modules/members/types";
import { formatMemberRole, isClergyRole, PASTOR_FAMILY_LABEL } from "@/modules/members/roles";
import {
  getSafeCellGroupStyle,
  isNewcomerTeamGroup,
  pickAutoCellGroupColor,
  type CellGroupColor,
} from "../index";
import { GroupColorPicker } from "./GroupColorPicker";
import { useLabelText } from "@/modules/settings/use-church-labels";

interface BulkGroupAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (changedCount: number) => void;
}

const UNASSIGNED_KEY = "";

/** 보드 모드: 현재 운영 중인 목장 바로 변경 / 새해 목장 미리 편성(초안) */
type BoardMode = "current" | "nextYear";

function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

export function BulkGroupAssignModal({
  isOpen,
  onClose,
  onSaved,
}: BulkGroupAssignModalProps) {
  const tx = useLabelText();
  const {
    members,
    cellGroups,
    groupSnapshots,
    bulkAssignCellGroups,
    saveGroupYearSnapshot,
    addCellGroup,
    settings,
    updateSettings,
  } = useChurchStore();

  const [mode, setMode] = useState<BoardMode>("current");
  const [planYear, setPlanYear] = useState<number>(new Date().getFullYear() + 1);
  const [dirty, setDirty] = useState(false);
  const [snapshotBeforeApply, setSnapshotBeforeApply] = useState(true);
  const draft = settings.groupPlanDraft;
  const undoInfo = settings.groupPlanUndo;

  // memberId -> cellGroupId ("" means 미배정)
  const [draftAssignments, setDraftAssignments] = useState<
    Record<string, string>
  >({});
  // cellGroupId -> leaderName
  const [draftLeaders, setDraftLeaders] = useState<Record<string, string>>({});

  // Multi-select for click-to-assign
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  // HTML5 Drag & Drop state
  const [draggingMemberId, setDraggingMemberId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Search filter
  const [search, setSearch] = useState("");

  // Quick snapshot tool
  const [snapshotYear, setSnapshotYear] = useState<number>(
    new Date().getFullYear()
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Quick add new cell group inline
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupColor, setNewGroupColor] = useState<CellGroupColor | null>(null);

  // 편성 대상: 출석 성도 중 교역자(목사·사모·강도사·전도사) 제외 — 목회자는 목장 배정 없이 별도 관리
  const activeRegularMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === "출석" && !isClergyRole(m.role, settings))
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [members, settings]
  );
  const clergyCount = useMemo(
    () =>
      members.filter((m) => m.status === "출석" && isClergyRole(m.role, settings))
        .length,
    [members, settings]
  );

  /** 보드 초기화: 현재 모드는 실제 소속, 새해 모드는 저장된 초안(없으면 현재 소속에서 시작) */
  const initBoard = (nextMode: BoardMode) => {
    const groupIds = new Set(cellGroups.map((g) => g.id));
    const useDraft = nextMode === "nextYear" && draft;
    const initAssign: Record<string, string> = {};
    for (const m of activeRegularMembers) {
      const fromDraft = useDraft ? draft.assignments[m.id] : undefined;
      const value = fromDraft !== undefined ? fromDraft : m.cellGroupId || "";
      initAssign[m.id] = value && groupIds.has(value) ? value : "";
    }
    const initLeaders: Record<string, string> = {};
    for (const cg of cellGroups) {
      const fromDraft = useDraft ? draft.leaders[cg.id] : undefined;
      initLeaders[cg.id] = fromDraft ?? cg.leaderName ?? "";
    }
    setDraftAssignments(initAssign);
    setDraftLeaders(initLeaders);
    if (useDraft) setPlanYear(draft.year);
    setSelectedMemberIds([]);
    setDraggingMemberId(null);
    setDragOverTarget(null);
    setDirty(false);
  };

  // 열 때마다 '현재 목장 편성' 모드로 시작
  useEffect(() => {
    if (!isOpen) return;
    setMode("current");
    initBoard("current");
    setSearch("");
    setShowAddGroup(false);
    setNotice(null);
    setPlanYear(draft?.year ?? new Date().getFullYear() + 1);
    setSnapshotBeforeApply(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Keep newly added cellGroups synced into draftLeaders while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setDraftLeaders((prev) => {
      const next = { ...prev };
      for (const cg of cellGroups) {
        if (!(cg.id in next)) {
          next[cg.id] = cg.leaderName || "";
        }
      }
      return next;
    });
  }, [cellGroups, isOpen]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // Build spouse / family hint map
  const familyHintByMemberId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of activeRegularMembers) {
      if (!m.familyLinks || m.familyLinks.length === 0) continue;
      const spouseLink = m.familyLinks.find((fl) => fl.relation === "배우자");
      if (spouseLink) {
        const spouse = members.find((x) => x.id === spouseLink.memberId);
        if (spouse && spouse.status !== "소천") {
          map[m.id] = `배우자: ${spouse.name}`;
          continue;
        }
      }
      const firstActiveFamily = m.familyLinks
        .map((fl) => ({
          rel: fl.relation,
          target: members.find((x) => x.id === fl.memberId),
        }))
        .find((item) => item.target && item.target.status !== "소천");
      if (firstActiveFamily?.target) {
        map[m.id] = `${firstActiveFamily.rel}: ${firstActiveFamily.target.name}`;
      }
    }
    return map;
  }, [activeRegularMembers, members]);

  const matchesSearch = (m: Member) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      m.role.toLowerCase().includes(q) ||
      (familyHintByMemberId[m.id] ?? "").toLowerCase().includes(q)
    );
  };

  // 목장 편성 보드 전용 정렬: 새가족팀은 맨 마지막 칸 (설정·출석 체크 순서에는 영향 없음)
  const boardCellGroups = useMemo(
    () => [
      ...cellGroups.filter((g) => !isNewcomerTeamGroup(g)),
      ...cellGroups.filter((g) => isNewcomerTeamGroup(g)),
    ],
    [cellGroups]
  );

  const unassignedMembers = useMemo(
    () =>
      activeRegularMembers.filter(
        (m) => !draftAssignments[m.id] && matchesSearch(m)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeRegularMembers, draftAssignments, search, familyHintByMemberId]
  );

  const totalUnassignedCount = useMemo(
    () => activeRegularMembers.filter((m) => !draftAssignments[m.id]).length,
    [activeRegularMembers, draftAssignments]
  );

  const changedMemberCount = useMemo(() => {
    let count = 0;
    for (const m of activeRegularMembers) {
      const next = draftAssignments[m.id] ?? "";
      if (next && next !== m.cellGroupId) {
        count += 1;
      }
    }
    return count;
  }, [activeRegularMembers, draftAssignments]);

  const changedLeaderCount = useMemo(() => {
    let count = 0;
    for (const cg of cellGroups) {
      const nextLeader = (draftLeaders[cg.id] ?? "").trim();
      if (nextLeader && nextLeader !== (cg.leaderName ?? "").trim()) {
        count += 1;
      }
    }
    return count;
  }, [cellGroups, draftLeaders]);

  const totalChangedCount = changedMemberCount + changedLeaderCount;

  if (!isOpen) return null;

  const switchMode = (next: BoardMode) => {
    if (next === mode) return;
    if (
      dirty &&
      !window.confirm(
        "저장하지 않은 편성 변경이 있습니다. 저장하지 않고 다른 모드로 전환할까요?"
      )
    ) {
      return;
    }
    setMode(next);
    initBoard(next);
    flashNotice(
      next === "nextYear"
        ? draft
          ? `${draft.year}${tx("년 새해 목장 초안(")}${formatStamp(draft.savedAt)} 저장)을 불러왔습니다. 현재 출석부는 바뀌지 않습니다.`
          : tx("현재 목장 구성에서 새해 편성 초안을 시작합니다. 현재 출석부는 바뀌지 않습니다.")
        : tx("현재 운영 중인 목장 편성으로 돌아왔습니다.")
    );
  };

  // 1-Click Tool: Apply previous/current year groups as-is
  const handleApplyCurrentGroups = () => {
    const nextAssign: Record<string, string> = {};
    for (const m of activeRegularMembers) {
      nextAssign[m.id] = m.cellGroupId || "";
    }
    const nextLeaders: Record<string, string> = {};
    for (const cg of cellGroups) {
      nextLeaders[cg.id] = cg.leaderName || "";
    }
    setDraftAssignments(nextAssign);
    setDraftLeaders(nextLeaders);
    setSelectedMemberIds([]);
    setDirty(mode === "nextYear");
    flashNotice(
      mode === "nextYear"
        ? tx("현재 목장 구성으로 초안을 다시 시작했습니다. [초안 임시저장]을 눌러 보관하세요.")
        : tx("저장하지 않은 변경을 모두 취소하고 현재 목장 상태로 되돌렸습니다.")
    );
  };

  // 1-Click Tool: Clear all to unassigned
  const handleClearAllUnassigned = () => {
    const cleared: Record<string, string> = {};
    for (const m of activeRegularMembers) {
      cleared[m.id] = UNASSIGNED_KEY;
    }
    setDraftAssignments(cleared);
    setSelectedMemberIds([]);
    setDirty(true);
    flashNotice(
      tx("모든 성도를 '미배정 대기함'으로 비웠습니다. 리더부터 지정하거나 드래그·클릭해 배정하세요.")
    );
  };

  // 1-Click Tool: Save annual snapshot right before reorganizing
  const handleQuickSnapshot = () => {
    const yr = Number(snapshotYear);
    if (!yr || yr < 2000 || yr > 2100) return;
    const exists = groupSnapshots.some((s) => s.year === yr);
    if (
      exists &&
      !window.confirm(
        `${yr}${tx("년 목장 스냅샷이 이미 저장되어 있습니다. 현재 저장된 목장 기준으로 덮어쓸까요?")}`
      )
    ) {
      return;
    }
    saveGroupYearSnapshot(yr);
    flashNotice(
      `${yr}${tx("년 목장 편성 기록(스냅샷)이 먼저 안전하게 저장되었습니다.")}`
    );
  };

  // Inline add new cell group
  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    addCellGroup({
      name: newGroupName.trim(),
      leaderName: "미정",
      color: newGroupColor ?? pickAutoCellGroupColor(cellGroups),
    });
    setNewGroupColor(null);
    const createdName = newGroupName.trim();
    setNewGroupName("");
    setShowAddGroup(false);
    flashNotice(`${tx("새 목장 '")}${createdName}' 바구니가 보드에 추가되었습니다.`);
  };

  // Toggle member selection for click-to-assign
  const toggleSelectMember = (memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  // Move 1 or multiple members into target groupId ("" for unassigned)
  const assignMembersToGroup = (memberIds: string[], targetGroupId: string) => {
    if (memberIds.length === 0) return;
    setDirty(true);
    setDraftAssignments((prev) => {
      const next = { ...prev };
      for (const id of memberIds) {
        next[id] = targetGroupId;
      }
      return next;
    });
    setSelectedMemberIds((prev) =>
      prev.filter((id) => !memberIds.includes(id))
    );
  };

  // Leader selection at top of each group basket
  const handleSelectLeader = (groupId: string, leaderMemberIdOrName: string) => {
    setDirty(true);
    if (!leaderMemberIdOrName) {
      setDraftLeaders((prev) => ({ ...prev, [groupId]: "미정" }));
      return;
    }
    const matchedMember = activeRegularMembers.find(
      (m) => m.id === leaderMemberIdOrName || m.name === leaderMemberIdOrName
    );
    if (matchedMember) {
      setDraftLeaders((prev) => ({ ...prev, [groupId]: matchedMember.name }));
      // Automatically place the chosen leader into this cell group basket
      setDraftAssignments((prev) => ({
        ...prev,
        [matchedMember.id]: groupId,
      }));
    } else {
      setDraftLeaders((prev) => ({
        ...prev,
        [groupId]: leaderMemberIdOrName,
      }));
    }
  };

  // Drag & Drop handlers
  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    memberId: string
  ) => {
    setDraggingMemberId(memberId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", memberId);
  };

  const handleDragEnd = () => {
    setDraggingMemberId(null);
    setDragOverTarget(null);
  };

  const handleDropOnTarget = (
    e: React.DragEvent<HTMLDivElement>,
    targetGroupId: string
  ) => {
    e.preventDefault();
    const droppedId =
      e.dataTransfer.getData("text/plain") || draggingMemberId || "";
    setDragOverTarget(null);
    setDraggingMemberId(null);
    if (!droppedId) return;

    // If the dragged card is part of multi-selection, move all selected together
    const batchIds = selectedMemberIds.includes(droppedId)
      ? selectedMemberIds
      : [droppedId];
    assignMembersToGroup(batchIds, targetGroupId);
  };

  /** 저장 직전 실제 소속·리더를 보관 → [직전 편성 되돌리기] */
  const buildUndo = (label: string) => {
    const assignments: Record<string, string> = {};
    for (const m of activeRegularMembers) {
      if (m.cellGroupId) assignments[m.id] = m.cellGroupId;
    }
    const leaders: Record<string, string> = {};
    for (const cg of cellGroups) leaders[cg.id] = cg.leaderName || "";
    return { appliedAt: new Date().toISOString(), label, assignments, leaders };
  };

  // [현재 목장 저장] — 즉시 교적·출석부 반영
  const handleSaveBoard = () => {
    if (totalUnassignedCount > 0) {
      const ok = window.confirm(
        `아직 미배정 성도가 ${totalUnassignedCount}${tx("명 남아 있습니다. 미배정 성도는 기존 목장을 유지하고, 배정 완료된 인원만 저장할까요?")}`
      );
      if (!ok) return;
    }
    updateSettings({ groupPlanUndo: buildUndo(tx("현재 목장 저장")) });
    bulkAssignCellGroups(draftAssignments, draftLeaders);
    onSaved?.(changedMemberCount);
    onClose();
  };

  // [초안 임시저장] — 클라우드 설정에만 보관 (출석부 변화 없음)
  const handleSaveDraft = () => {
    updateSettings({
      groupPlanDraft: {
        year: planYear,
        assignments: { ...draftAssignments },
        leaders: { ...draftLeaders },
        savedAt: new Date().toISOString(),
      },
    });
    setDirty(false);
    flashNotice(
      `${planYear}${tx("년 새해 목장 초안을 임시저장했습니다. 현재 출석부는 그대로이며, 언제든 다시 열어 이어서 편성할 수 있습니다.")}`
    );
  };

  const handleDiscardDraft = () => {
    if (!draft) return;
    if (!window.confirm(`${draft.year}${tx("년 새해 목장 초안을 삭제할까요?")}`)) return;
    updateSettings({ groupPlanDraft: undefined });
    setMode("current");
    initBoard("current");
    flashNotice(tx("새해 목장 초안을 삭제했습니다."));
  };

  // [새해 목장으로 확정 적용] — (선택) 올해 스냅샷 저장 → 되돌리기 보관 → 일괄 반영 → 초안 정리
  const handleApplyPlan = () => {
    const snapYear = planYear - 1;
    const unassignedNote =
      totalUnassignedCount > 0
        ? `\n· 미배정 ${totalUnassignedCount}${tx("명은 기존 목장을 유지합니다.")}`
        : "";
    const ok = window.confirm(
      `${planYear}${tx("년 새해 목장 편성을 지금 교적·출석부에 확정 적용할까요?\n")}` +
        `· 이동 ${changedMemberCount}${tx("명, 리더 변경 ")}${changedLeaderCount}${tx("개 목장")}` +
        unassignedNote +
        (snapshotBeforeApply
          ? `\n· 적용 전에 ${snapYear}${tx("년 목장 기록(스냅샷)을 먼저 저장합니다.")}`
          : "") +
        `\n· 적용 후 [직전 편성 되돌리기]로 1회 되돌릴 수 있습니다.`
    );
    if (!ok) return;
    if (snapshotBeforeApply) saveGroupYearSnapshot(snapYear);
    updateSettings({
      groupPlanUndo: buildUndo(`${planYear}${tx("년 새해 목장 확정")}`),
      groupPlanDraft: undefined,
    });
    bulkAssignCellGroups(draftAssignments, draftLeaders);
    onSaved?.(changedMemberCount);
    onClose();
  };

  const handleUndoLast = () => {
    if (!undoInfo) return;
    if (
      !window.confirm(
        `직전 편성(${undoInfo.label} · ${formatStamp(undoInfo.appliedAt)}${tx(") 이전의 목장 소속·리더로 되돌릴까요?")}`
      )
    ) {
      return;
    }
    bulkAssignCellGroups(undoInfo.assignments, undoInfo.leaders);
    updateSettings({ groupPlanUndo: undefined });
    onSaved?.(Object.keys(undoInfo.assignments).length);
    onClose();
  };

  const renderMemberChip = (member: Member, leaderNameForGroup?: string) => {
    const isSelected = selectedMemberIds.includes(member.id);
    const isLeader =
      Boolean(leaderNameForGroup) && member.name === leaderNameForGroup;
    const isChanged =
      Boolean(draftAssignments[member.id]) &&
      draftAssignments[member.id] !== member.cellGroupId;
    const prevGroup = cellGroups.find((g) => g.id === member.cellGroupId);
    const familyHint = familyHintByMemberId[member.id];

    return (
      <div
        key={member.id}
        draggable
        onDragStart={(e) => handleDragStart(e, member.id)}
        onDragEnd={handleDragEnd}
        onClick={() => toggleSelectMember(member.id)}
        className={`group rounded-xl border px-2.5 py-2 cursor-pointer select-none transition-all ${
          isSelected
            ? "bg-teal-50 border-teal-500 ring-2 ring-teal-500/25 shadow-xs"
            : isLeader
            ? "bg-amber-50/80 border-amber-300 hover:border-amber-400"
            : isChanged
            ? "bg-emerald-50/50 border-emerald-300 hover:border-emerald-400"
            : "bg-white border-slate-300 hover:border-slate-400 hover:bg-slate-50/70"
        } ${draggingMemberId === member.id ? "opacity-45" : ""}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 shrink-0 cursor-grab" />
            {isSelected ? (
              <CheckSquare className="w-4 h-4 text-teal-700 shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-slate-300 group-hover:text-slate-400 shrink-0" />
            )}
            <span className="text-sm font-extrabold text-slate-900 truncate">
              {member.name}
            </span>
            <span className="text-xs text-slate-500 shrink-0">
              {formatMemberRole(member)}·{member.gender}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isLeader && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-200/80 text-amber-950">
                <Crown className="w-3 h-3 text-amber-700" />
                {tx("리더")}
              </span>
            )}
            {isChanged && !isLeader && (
              <span
                title={prevGroup ? `기존: ${prevGroup.name}` : "새 배정"}
                className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white"
              >
                이동
              </span>
            )}
          </div>
        </div>

        {(familyHint || (isChanged && prevGroup)) && (
          <div className="mt-1 pl-9 flex flex-wrap items-center justify-between gap-1 text-[11px]">
            {familyHint ? (
              <span className="text-slate-500 font-medium truncate">
                {familyHint}
              </span>
            ) : (
              <span />
            )}
            {isChanged && prevGroup && (
              <span className="text-slate-400 shrink-0">
                기존 {prevGroup.name}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full max-w-7xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden h-[92vh] flex flex-col">
        {/* Top Header */}
        <div className="bg-white px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <Shuffle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {tx("목장 편성")}
              </h2>
              <p className="text-xs text-slate-500">
                성도 카드를 <strong>마우스로 드래그</strong>하거나{" "}
                <strong>클릭 체크 후 [여기에 넣기]</strong>를 눌러 손쉽게
                조합하세요 (출석 기록은 성도 ID 기준으로 안전 보존)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* 2모드 전환: 현재 목장 편성(기본) / 새해 목장 미리 편성 */}
            <div className="inline-flex p-1 rounded-xl bg-slate-200/80">
              <button
                type="button"
                onClick={() => switchMode("current")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  mode === "current"
                    ? "bg-white text-teal-800 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <UserCheck className="w-4 h-4" />
                {tx("현재 목장 편성")}
              </button>
              <button
                type="button"
                onClick={() => switchMode("nextYear")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  mode === "nextYear"
                    ? "bg-indigo-700 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                {tx("새해 목장 미리 편성")}
                {draft && mode !== "nextYear" && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 leading-none">
                    초안 {draft.year}
                  </span>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 모드 안내 바 */}
        {mode === "nextYear" ? (
          <div className="bg-indigo-50 border-b border-indigo-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarDays className="w-4 h-4 text-indigo-600" />
              <input
                type="number"
                min={2020}
                max={2100}
                value={planYear}
                onChange={(e) => {
                  setPlanYear(Number(e.target.value));
                  setDirty(true);
                }}
                aria-label="편성할 연도"
                className="w-20 rounded-lg border border-indigo-300 bg-white px-2 py-0.5 text-xs font-bold text-center tabular-nums"
              />
              <span className="font-bold">{tx("년 새해 목장 미리 편성 (초안)")}</span>
              <span className="text-indigo-800/80">
                — 현재 출석부·교적은 바뀌지 않습니다.
                {draft
                  ? ` 마지막 임시저장 ${formatStamp(draft.savedAt)}`
                  : " 아직 임시저장한 초안이 없습니다."}
              </span>
            </div>
            {draft && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 bg-white"
              >
                <Trash2 className="w-3 h-3" />
                초안 삭제
              </button>
            )}
          </div>
        ) : (
          <div className="bg-teal-50/70 border-b border-teal-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-950 shrink-0">
            <span>
              <strong>{tx("현재 목장 편성")}</strong>{tx(" — 소속·리더를 바꾸고 [현재 목장 저장]을 누르면 즉시 교적·출석부에 반영됩니다.")}
            </span>
            {undoInfo && (
              <button
                type="button"
                onClick={handleUndoLast}
                title="직전에 저장한 편성 이전 상태로 1회 되돌리기"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-white border border-slate-300 bg-white/70"
              >
                <Undo2 className="w-3 h-3" />
                직전 편성 되돌리기 ({undoInfo.label} · {formatStamp(undoInfo.appliedAt)})
              </button>
            )}
          </div>
        )}

        {/* Top 1-Click Tools Bar */}
        <div className="bg-white px-5 py-3 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleApplyCurrentGroups}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-teal-700" />
              {mode === "nextYear"
                ? tx("현재 목장으로 초안 다시 시작")
                : "변경 취소 (현재 상태로)"}
            </button>

            <button
              type="button"
              onClick={handleClearAllUnassigned}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-xs font-bold text-slate-700 hover:text-rose-700 transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
              전체 미배정으로 비우기
            </button>

            {/* Quick Snapshot Save */}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50/80 border border-indigo-200 px-2.5 py-1">
              <Camera className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <input
                type="number"
                min={2000}
                max={2100}
                value={snapshotYear}
                onChange={(e) => setSnapshotYear(Number(e.target.value))}
                className="w-16 rounded-lg border border-indigo-200 bg-white px-2 py-0.5 text-xs font-bold text-slate-900 text-center tabular-nums"
              />
              <span className="text-xs font-semibold text-indigo-900">년</span>
              <button
                type="button"
                onClick={handleQuickSnapshot}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
              >
                {tx("연도별 목장 기록(스냅샷) 먼저 저장")}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddGroup((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-300 text-xs font-bold text-teal-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx("새 목장 추가")}
            </button>
          </div>

          {/* Search & Selection Indicator */}
          <div className="flex items-center gap-2">
            {clergyCount > 0 && (
              <span
                title={tx("목사·사모·강도사·전도사는 일반 목장 배정 대상이 아니며 출석 체크의 목회자 카드로 따로 관리됩니다")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 border border-violet-200 text-[11px] font-bold text-violet-800 whitespace-nowrap"
              >
                {PASTOR_FAMILY_LABEL} {clergyCount}명 · 편성 제외
              </span>
            )}
            {selectedMemberIds.length > 0 && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold shadow-xs">
                <span>선택됨 {selectedMemberIds.length}명</span>
                <button
                  type="button"
                  onClick={() => setSelectedMemberIds([])}
                  className="underline text-teal-100 hover:text-white"
                >
                  해제
                </button>
              </div>
            )}
            <div className="relative w-44 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="이름·직분·배우자 검색"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>
        </div>

        {/* Inline Add New Group Drawer */}
        {showAddGroup && (
          <form
            onSubmit={handleCreateGroup}
            className="bg-teal-50/70 px-5 py-2.5 border-b border-teal-200 flex flex-wrap items-center gap-3 shrink-0"
          >
            <span className="text-xs font-bold text-teal-900">
              {tx("새 목장 바구니 추가:")}
            </span>
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={tx("예: 5목장")}
              className="w-36 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
            />
            <GroupColorPicker
              value={newGroupColor}
              onChange={setNewGroupColor}
              emptyHint="미선택 시 미사용 색 자동 적용"
            />
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-bold"
            >
              추가
            </button>
            <button
              type="button"
              onClick={() => setShowAddGroup(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              닫기
            </button>
          </form>
        )}

        {notice && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2 text-xs font-bold text-emerald-900 shrink-0">
            {notice}
          </div>
        )}

        {/* Board Columns Container */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 items-start">
            {/* 미배정 대기함: 0명이어도 항상 왼쪽 첫 칸에 고정 (드래그 중 목장 열 위치가 흔들리지 않게) */}
            {(
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverTarget("unassigned");
                }}
                onDragLeave={() => setDragOverTarget(null)}
                onDrop={(e) => handleDropOnTarget(e, UNASSIGNED_KEY)}
                className={`rounded-2xl border-2 border-dashed bg-white/90 flex flex-col transition-all ${
                  dragOverTarget === "unassigned"
                    ? "border-rose-400 ring-2 ring-rose-300/40 bg-rose-50/30"
                    : "border-slate-300"
                }`}
              >
                <div className="px-3.5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 rounded-t-2xl">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-500" />
                    <h3 className="text-sm font-extrabold text-slate-800">
                      미배정 대기함
                    </h3>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 tabular-nums">
                      {totalUnassignedCount}명
                    </span>
                  </div>
                  {selectedMemberIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        assignMembersToGroup(selectedMemberIds, UNASSIGNED_KEY)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      여기로 빼기
                    </button>
                  )}
                </div>

                <div className="p-2.5 space-y-1.5 max-h-[52vh] overflow-y-auto min-h-[84px]">
                  {unassignedMembers.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      미배정 성도가 없습니다
                    </p>
                  ) : (
                    unassignedMembers.map((m) => renderMemberChip(m))
                  )}
                </div>
              </div>
            )}

            {/* Cell Group Column Cards (편성 보드에서만 새가족팀을 맨 뒤로) */}
            {boardCellGroups.map((cg) => {
              const style = getSafeCellGroupStyle(cg.color);
              const isNewcomerTeam = isNewcomerTeamGroup(cg);
              const leaderName = (draftLeaders[cg.id] ?? cg.leaderName ?? "").trim();

              const allGroupMembers = activeRegularMembers.filter(
                (m) => draftAssignments[m.id] === cg.id
              );
              const maleCount = allGroupMembers.filter(
                (m) => m.gender === "남"
              ).length;
              const femaleCount = allGroupMembers.filter(
                (m) => m.gender === "여"
              ).length;

              const visibleGroupMembers = allGroupMembers
                .filter(matchesSearch)
                .sort((a, b) => {
                  const aLeader = a.name === leaderName ? -1 : 0;
                  const bLeader = b.name === leaderName ? -1 : 0;
                  if (aLeader !== bLeader) return aLeader - bLeader;
                  return a.name.localeCompare(b.name, "ko");
                });

              const isDropActive = dragOverTarget === cg.id;

              return (
                <div
                  key={cg.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTarget(cg.id);
                  }}
                  onDragLeave={() => setDragOverTarget(null)}
                  onDrop={(e) => handleDropOnTarget(e, cg.id)}
                  className={`rounded-2xl bg-white border shadow-xs flex flex-col transition-all ${
                    isDropActive
                      ? "border-teal-500 ring-2 ring-teal-500/30 bg-teal-50/20"
                      : "border-slate-300"
                  }`}
                >
                  {/* Column Header */}
                  <div
                    className={`px-3.5 py-2.5 border-b ${style.border} ${style.bg} rounded-t-2xl flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5`}
                  >
                    <div className="flex items-center gap-2 min-w-0 shrink-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`}
                      />
                      <h3 className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
                        {cg.name}
                      </h3>
                      {isNewcomerTeam && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 shrink-0">
                          섬김이
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-extrabold text-slate-800 bg-white/90 border border-slate-300/80 px-2 py-0.5 rounded-full tabular-nums">
                        {allGroupMembers.length}명
                        <span className="ml-1 text-[11px] font-medium text-slate-500">
                          (남{maleCount}·여{femaleCount})
                        </span>
                      </span>

                      <button
                        type="button"
                        disabled={selectedMemberIds.length === 0}
                        onClick={() =>
                          assignMembersToGroup(selectedMemberIds, cg.id)
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                          selectedMemberIds.length > 0
                            ? "bg-teal-700 hover:bg-teal-800 text-white shadow-xs animate-pulse"
                            : "bg-white/70 text-slate-400 border border-slate-200 cursor-not-allowed"
                        }`}
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        여기에 넣기
                      </button>
                    </div>
                  </div>

                  {/* Leader Priority Selector */}
                  <div className="px-3 py-2 bg-slate-50/90 border-b border-slate-200 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 shrink-0">
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      {tx("목장 리더")}
                    </span>
                    <select
                      value={leaderName}
                      onChange={(e) =>
                        handleSelectLeader(cg.id, e.target.value)
                      }
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:border-teal-500"
                    >
                      <option value="">{tx("리더 선택 (미정)")}</option>
                      {allGroupMembers.length > 0 && (
                        <optgroup label={`${cg.name} 배정 인원`}>
                          {allGroupMembers.map((m) => (
                            <option key={`in-${m.id}`} value={m.name}>
                              👑 {m.name} ({formatMemberRole(m)})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="전체 출석 성도에서 지정 (자동 배정)">
                        {activeRegularMembers
                          .filter((m) => draftAssignments[m.id] !== cg.id)
                          .map((m) => (
                            <option key={`all-${m.id}`} value={m.name}>
                              {m.name} ({formatMemberRole(m)})
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </div>

                  {/* Member Chips Dropzone */}
                  <div className="p-2.5 space-y-1.5 max-h-[50vh] overflow-y-auto min-h-[110px]">
                    {visibleGroupMembers.length === 0 ? (
                      <div className="py-7 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        성도 카드를 끌어다 놓거나
                        <br />
                        체크 후 <strong>[여기에 넣기]</strong>를 누르세요
                      </div>
                    ) : (
                      visibleGroupMembers.map((m) =>
                        renderMemberChip(m, leaderName)
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-white px-5 py-3.5 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              편성 대상{" "}
              <strong className="text-slate-900 tabular-nums">
                {activeRegularMembers.length}명
              </strong>
            </span>
            <span>·</span>
            <span>
              이동 성도{" "}
              <strong className="text-teal-700 font-extrabold tabular-nums">
                {changedMemberCount}명
              </strong>
            </span>
            {changedLeaderCount > 0 && (
              <>
                <span>·</span>
                <span>
                  {tx("리더 변경")}{" "}
                  <strong className="text-amber-700 font-extrabold tabular-nums">
                    {changedLeaderCount}{tx("개 목장")}
                  </strong>
                </span>
              </>
            )}
            {totalUnassignedCount > 0 && (
              <>
                <span>·</span>
                <span className="text-rose-600 font-bold tabular-nums">
                  미배정 {totalUnassignedCount}명
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            {mode === "current" ? (
              <button
                type="button"
                onClick={handleSaveBoard}
                disabled={totalChangedCount === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
              >
                <Check className="w-4 h-4" />
                {tx("현재 목장 저장")}
              </button>
            ) : (
              <>
                <label className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={snapshotBeforeApply}
                    onChange={(e) => setSnapshotBeforeApply(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
                  />
                  적용 전 {planYear - 1}년 스냅샷 저장
                </label>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs sm:text-sm font-bold transition-colors"
                >
                  <Save className="w-4 h-4" />
                  초안 임시저장
                </button>
                <button
                  type="button"
                  onClick={handleApplyPlan}
                  disabled={totalChangedCount === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
                >
                  <Check className="w-4 h-4" />
                  {tx("새해 목장으로 확정 적용")}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
