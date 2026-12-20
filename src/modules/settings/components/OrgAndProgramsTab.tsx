"use client";

import { LeaderPickerInput } from "@/modules/groups/components/LeaderPickerInput";
import { isCellRosterMember } from "@/modules/groups/roster";
import React, { useEffect, useRef, useState } from "react";
import {
  Users,
  GraduationCap,
  Plus,
  Trash2,
  Check,
  Pencil,
  Camera,
  Shuffle,
  History,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import {
  CELL_GROUP_COLOR_OPTIONS,
  getSafeCellGroupStyle,
  GroupColorPicker,
  pickAutoCellGroupColor,
  reassignCellGroupColors,
  isNewcomerTeamGroup,
  normalizeCellGroupColor,
  BulkGroupAssignModal,
  GroupHistoryModal,
  type CellGroup,
  type CellGroupColor,
} from "@/modules/groups";
import type { Program, ProgramLesson } from "@/modules/programs";
import { MemberRolesCard } from "./MemberRolesCard";
import { MinistryTeamsCard } from "./MinistryTeamsCard";
import { ConfirmDialog } from "./ConfirmDialog";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

export function OrgAndProgramsTab() {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const programsIntegrated = secondaryOn && !separate;
  const {
    cellGroups,
    groupSnapshots,
    programs,
    members,
    addCellGroup,
    reorderCellGroups,
    updateCellGroup,
    deleteCellGroup,
    restoreNewcomerTeam,
    saveGroupYearSnapshot,
    addProgram,
    updateProgram,
    deleteProgram,
    settings,
  } = useChurchStore();

  // Toast feedback
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const showNotice = (msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3500);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // Annual Snapshot Dialog & Bulk Assign Modal & History Modal
  const [showSnapshotBox, setShowSnapshotBox] = useState(false);
  const [snapshotYear, setSnapshotYear] = useState<number>(
    new Date().getFullYear()
  );
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // New cell group state
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupLeader, setNewGroupLeader] = useState("");
  const [newGroupLeaderId, setNewGroupLeaderId] = useState<string | undefined>(undefined);
  const [newGroupColor, setNewGroupColor] = useState<CellGroupColor | null>(null);

  // Inline edit cell group
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupLeader, setEditGroupLeader] = useState("");
  const [editGroupLeaderId, setEditGroupLeaderId] = useState<string | undefined>(undefined);
  const [editGroupColor, setEditGroupColor] = useState<CellGroupColor | null>(null);

  // New program
  const [newProgTitle, setNewProgTitle] = useState("");
  const [newProgWeeks, setNewProgWeeks] = useState(8);
  const [newProgStatus, setNewProgStatus] =
    useState<Program["status"]>("진행중");

  // Inline edit program + per-lesson titles
  const [editingProgId, setEditingProgId] = useState<string | null>(null);
  const [editProgTitle, setEditProgTitle] = useState("");
  const [editProgWeeks, setEditProgWeeks] = useState(10);
  const [editProgStatus, setEditProgStatus] =
    useState<Program["status"]>("진행중");
  const [editProgLessons, setEditProgLessons] = useState<ProgramLesson[]>([]);

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(snapshotYear);
    if (!yr || yr < 2000 || yr > 2100) return;
    const exists = groupSnapshots.some((s) => s.year === yr);
    if (
      exists &&
      !window.confirm(
        `${yr}${tx("년 목장 기록이 이미 있습니다. 현재 편성 기준으로 덮어쓸까요?")}`
      )
    ) {
      return;
    }
    saveGroupYearSnapshot(yr);
    setShowSnapshotBox(false);
    showNotice(
      `${yr}${tx("년 목장 편성 기록(스냅샷)이 저장되었고, 각 성도의 '목장 이력'에도 자동 반영되었습니다.")}`
    );
  };

  // 목장 표시 순서 (새가족팀은 맨 앞 고정, 일반 목장끼리 ▲▼ 이동 → 즉시 저장)
  const regularGroupIds = cellGroups
    .filter((g) => !isNewcomerTeamGroup(g))
    .map((g) => g.id);
  const moveGroup = (id: string, delta: -1 | 1) => {
    const ids = [...regularGroupIds];
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorderCellGroups(ids);
  };

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    addCellGroup({
      name: newGroupName.trim(),
      leaderName: newGroupLeader.trim() || "미정",
      leaderId: newGroupLeader.trim() ? newGroupLeaderId : undefined,
      color: newGroupColor ?? pickAutoCellGroupColor(cellGroups),
    });
    setNewGroupColor(null);
    setNewGroupName("");
    setNewGroupLeader("");
    setNewGroupLeaderId(undefined);
  };

  const startEditGroup = (cg: CellGroup) => {
    setEditingGroupId(cg.id);
    setEditGroupName(cg.name);
    setEditGroupLeader(cg.leaderName === "미정" ? "" : cg.leaderName);
    setEditGroupLeaderId(cg.leaderId);
    setEditGroupColor(null);
  };

  /** 기존 목장 색을 한 번에 겹치지 않게 다시 배정 (누를 때마다 다음 조합) */
  const handleAutoAssignColors = () => {
    reassignCellGroupColors(cellGroups).forEach((color, id) => updateCellGroup(id, { color }));
    showNotice(tx("기존 목장 색상을 겹치지 않게 자동 배정했습니다"));
  };

  const saveEditGroup = (id: string) => {
    if (!editGroupName.trim()) return;
    updateCellGroup(id, {
      name: editGroupName.trim(),
      leaderName: editGroupLeader.trim() || "미정",
      leaderId: editGroupLeader.trim() ? editGroupLeaderId : undefined,
      ...(editGroupColor ? { color: editGroupColor } : {}),
    });
    setEditingGroupId(null);
  };

  // 새가족팀: 운영하지 않는 교회는 삭제, 나중에 [+ 새가족팀 추가]로 복원
  const hasNewcomerTeam = cellGroups.some((g) => isNewcomerTeamGroup(g));
  const [newcomerTeamToDelete, setNewcomerTeamToDelete] = useState<CellGroup | null>(null);
  const newcomerHelperCount = newcomerTeamToDelete
    ? members.filter(
        (m) => m.status === "출석" && m.cellGroupId === newcomerTeamToDelete.id
      ).length
    : 0;
  const activeNewcomerCount = members.filter(
    (m) => m.status === "새가족" && m.newcomerStage !== "보류·중단"
  ).length;
  const confirmDeleteNewcomerTeam = () => {
    if (!newcomerTeamToDelete) return;
    deleteCellGroup(newcomerTeamToDelete.id);
    setNewcomerTeamToDelete(null);
    showNotice("새가족팀을 삭제했습니다. 필요하면 [+ 새가족팀 추가]로 다시 만들 수 있습니다.");
  };
  const handleRestoreNewcomerTeam = () => {
    restoreNewcomerTeam();
    showNotice("새가족팀을 다시 추가했습니다. [수정]에서 리더를 지정해 주세요.");
  };

  const handleDeleteGroup = (cg: CellGroup) => {
    if (isNewcomerTeamGroup(cg)) {
      setNewcomerTeamToDelete(cg);
      return;
    }
    const count = members.filter(
      (m) => m.status === "출석" && m.cellGroupId === cg.id
    ).length;
    const msg =
      count > 0
        ? `${cg.name}에 현재 ${count}${tx("명의 출석 성도가 소속되어 있습니다. 삭제하면 다른 목장으로 자동 이동됩니다. 계속할까요?")}`
        : `${cg.name}을(를) 삭제하시겠습니까?`;
    if (window.confirm(msg)) {
      deleteCellGroup(cg.id);
    }
  };

  const handleAddProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProgTitle.trim()) return;
    addProgram({
      title: newProgTitle.trim(),
      shortTitle: newProgTitle.trim().slice(0, 14),
      totalLessons: Number(newProgWeeks) || 8,
      status: newProgStatus,
    });
    setNewProgTitle("");
    setNewProgWeeks(8);
  };

  const startEditProgram = (prog: Program) => {
    setEditingProgId(prog.id);
    setEditProgTitle(prog.title);
    setEditProgWeeks(prog.totalLessons);
    setEditProgStatus(prog.status);
    setEditProgLessons(prog.lessons.map((l) => ({ ...l })));
  };

  const handleEditProgWeeksChange = (nextCount: number) => {
    const safeCount = Math.max(1, Math.min(30, nextCount || 1));
    setEditProgWeeks(safeCount);
    setEditProgLessons((prev) =>
      Array.from({ length: safeCount }, (_, idx) => {
        const found = prev.find((l) => l.number === idx + 1);
        return found ?? { number: idx + 1, title: `${idx + 1}강` };
      })
    );
  };

  const handleLessonTitleChange = (lessonNum: number, title: string) => {
    setEditProgLessons((prev) =>
      prev.map((l) => (l.number === lessonNum ? { ...l, title } : l))
    );
  };

  const saveEditProgram = (id: string) => {
    if (!editProgTitle.trim()) return;
    updateProgram(id, {
      title: editProgTitle.trim(),
      shortTitle: editProgTitle.trim().slice(0, 14),
      totalLessons: Number(editProgWeeks) || 10,
      status: editProgStatus,
      lessons: editProgLessons,
    });
    setEditingProgId(null);
  };

  const getColorLabel = (color: CellGroupColor) => {
    const normalized = normalizeCellGroupColor(color);
    return (
      CELL_GROUP_COLOR_OPTIONS.find((c) => c.value === normalized)?.label ??
      normalized
    );
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className="fixed left-1/2 bottom-24 lg:bottom-8 lg:left-[calc(50%+8rem)] z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg flex items-center gap-2 break-keep"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {notice}
        </div>
      )}

      {newcomerTeamToDelete && (
        <ConfirmDialog
          title={`'${newcomerTeamToDelete.name}'을 삭제할까요?`}
          confirmLabel="새가족팀 삭제"
          tone="amber"
          onConfirm={confirmDeleteNewcomerTeam}
          onCancel={() => setNewcomerTeamToDelete(null)}
        >
          {newcomerHelperCount + activeNewcomerCount > 0 && (
            <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-amber-950 space-y-1">
              <p className="font-bold">
                지금 새가족 섬김이 {newcomerHelperCount}명, 진행 중인 새가족{" "}
                {activeNewcomerCount}명이 있습니다.
              </p>
              {newcomerHelperCount > 0 && (
                <p>• 섬김이는 소속만 &lsquo;미배정&rsquo;으로 바뀝니다.</p>
              )}
              {activeNewcomerCount > 0 && (
                <p>
                  • 새가족은 상태가 그대로 유지되고, 출석 체크에서 &lsquo;새가족&rsquo; 카드로
                  계속 체크할 수 있습니다.
                </p>
              )}
            </div>
          )}
          <p>
            성도 정보와 지난 출석 기록은 지워지지 않습니다. 나중에 [+ 새가족팀 추가]로 다시 만들
            수 있지만, 섬김이는 새로 배정해야 합니다.
          </p>
        </ConfirmDialog>
      )}

      <div className="rounded-xl bg-teal-50/70 border border-teal-200/70 px-4 py-3 text-xs text-teal-900">
        여기서 추가·수정한 <strong>{programsIntegrated
          ? tx("목장(16색 컬러 포함), 직분, 사역팀, 오후 양육 과정")
          : tx("목장(16색 컬러 포함), 직분, 사역팀, 양육 과정")}</strong>{tx("은 교적 관리, 출석 체크, 대시보드 목장별 그래프에 즉시 반영됩니다.")}
      </div>

      {/* 1. 목장 관리 + 연도별 스냅샷 + 목장 편성 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{tx("목장 관리")}</h2>
              <p className="text-xs text-slate-500">
                {hasNewcomerTeam ? tx("전용 '새가족팀' 목장 및 ") : ""}
                {tx("일반 목장 · ▲▼로 표시 순서 조정(출석 체크·교적·목장 편성·통계 공통) · 16색 컬러")}
              </p>
            </div>
          </div>

          {/* 연도별 목장 기록 저장(스냅샷) & 목장 편성(현재·새해 미리 편성) */}
          <div className="flex flex-wrap items-center gap-2">
            {!hasNewcomerTeam && (
              <button
                type="button"
                onClick={handleRestoreNewcomerTeam}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                새가족팀 추가
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              지난 기록 ({groupSnapshots.length})
            </button>
            <button
              type="button"
              onClick={() => setShowSnapshotBox((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              {tx("연도별 목장 기록 저장(스냅샷)")}
            </button>
            <button
              type="button"
              onClick={() => setIsBulkOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors shadow-2xs"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {tx("목장 편성")}
            </button>
          </div>
        </div>

        {/* Inline Snapshot Year Input Box */}
        {showSnapshotBox && (
          <form
            onSubmit={handleSaveSnapshot}
            className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-indigo-950">
                {tx("현재 목장 편성 상태를 연도별 읽기 전용 기록으로 보존합니다")}
              </p>
              <p className="text-[13px] text-indigo-800">
                {tx("저장 시 모든 현역 성도의 '목장 이력'에도 해당 연도 목장이 자동 기록됩니다.")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min={2020}
                max={2099}
                value={snapshotYear}
                onChange={(e) => setSnapshotYear(Number(e.target.value))}
                className="w-24 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 text-center"
              />
              <span className="text-xs font-semibold text-indigo-900">년</span>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                스냅샷 저장
              </button>
              <button
                type="button"
                onClick={() => setShowSnapshotBox(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-white"
              >
                취소
              </button>
            </div>
          </form>
        )}

        {/* Cell Group List */}
        <div className="divide-y divide-slate-200 border border-slate-300 rounded-xl">
          {cellGroups.length === 0 && (
            <p className="px-4 py-6 text-center text-xs text-slate-400">
              {tx("등록된 목장이 없습니다. 아래에서 추가해 주세요.")}
            </p>
          )}
          {cellGroups.map((cg) => {
            const style = getSafeCellGroupStyle(cg.color);
            const isNewcomerTeam = isNewcomerTeamGroup(cg);
            const memberCount = members.filter((m) =>
              isCellRosterMember(m, cg.id, settings)
            ).length;
            const isEditing = editingGroupId === cg.id;
            const regularIndex = regularGroupIds.indexOf(cg.id);

            return (
              <div
                key={cg.id}
                className="px-4 py-3 bg-white hover:bg-slate-50/60 first:rounded-t-xl last:rounded-b-xl space-y-2.5"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden
                        className={`w-3 h-3 rounded-full shrink-0 ${
                          getSafeCellGroupStyle(editGroupColor ?? cg.color).dot
                        }`}
                      />
                      <input
                        type="text"
                        value={editGroupName}
                        onChange={(e) => setEditGroupName(e.target.value)}
                        disabled={isNewcomerTeam}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold w-36 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                      <LeaderPickerInput
                        value={editGroupLeader}
                        onChange={(name, id) => {
                          setEditGroupLeader(name);
                          setEditGroupLeaderId(id);
                        }}
                        members={members}
                        cellGroups={cellGroups}
                        settings={settings}
                        label={`${cg.name}${tx(" 리더")}`}
                        placeholder={tx("리더 (이름·초성)")}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs w-40"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditGroup(cg.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGroupId(null)}
                        className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-slate-100"
                      >
                        취소
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[13px] font-semibold text-slate-500">
                        {tx("목장 색상:")}
                      </span>
                      <GroupColorPicker
                        value={editGroupColor}
                        onChange={setEditGroupColor}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${style.dot}`} />
                      <span className="text-sm font-bold text-slate-900">
                        {cg.name}
                      </span>
                      {isNewcomerTeam && (
                        <span className="text-[12px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                          {tx("전용 목장 · 섬김이")}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        {tx("리더 ")}{cg.leaderName || "-"}
                      </span>
                      <span className="text-[13px] text-slate-400">
                        ({getColorLabel(cg.color)})
                      </span>
                      <span className="text-[13px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {memberCount}명
                      </span>
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-auto">
                      {!isNewcomerTeam && (
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white mr-1">
                          <button
                            type="button"
                            onClick={() => moveGroup(cg.id, -1)}
                            disabled={regularIndex <= 0}
                            aria-label={`${cg.name} 위로`}
                            title="위로 (표시 순서)"
                            className="p-1 rounded-l-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveGroup(cg.id, 1)}
                            disabled={regularIndex >= regularGroupIds.length - 1}
                            aria-label={`${cg.name} 아래로`}
                            title="아래로 (표시 순서)"
                            className="p-1 rounded-r-lg border-l border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditGroup(cg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(cg)}
                        disabled={!isNewcomerTeam && regularGroupIds.length <= 1}
                        aria-label={`${cg.name} 삭제`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add New Cell Group Form with 16-color Palette */}
        <form
          onSubmit={handleAddGroup}
          className="rounded-xl bg-slate-50/70 border border-slate-300 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={tx("새 목장명 (예: 5목장)")}
              className="flex-1 min-w-[140px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <LeaderPickerInput
              value={newGroupLeader}
              onChange={(name, id) => {
                setNewGroupLeader(name);
                setNewGroupLeaderId(id);
              }}
              members={members}
              cellGroups={cellGroups}
              settings={settings}
              label={tx("새 목장 리더")}
              placeholder={tx("목장 리더 (이름·초성)")}
              className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Plus className="w-4 h-4" />
              {tx("목장 추가")}
            </button>
          </div>
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
            <span className="shrink-0 text-[13px] font-semibold text-slate-500">
              색상 선택:
            </span>
            {/* 좁은 화면: 첫 줄에 이름·버튼, 다음 줄에 팔레트 */}
            <div className="order-last w-full lg:order-none lg:w-auto min-w-0">
              <GroupColorPicker
                value={newGroupColor}
                onChange={setNewGroupColor}
                emptyHint="미선택 시 미사용 색 자동 적용"
              />
            </div>
            <button
              type="button"
              onClick={handleAutoAssignColors}
              title={tx("기존 목장 색상을 겹치지 않게 자동 배정합니다")}
              className="ml-auto shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              자동 배정
            </button>
          </div>
        </form>
      </section>

      {/* 1-2. 직분 관리 (추가 · 삭제 · 순서 · 교역자 구분) */}
      <MemberRolesCard />

      {/* 2. 사역팀 관리 (분야·이름 수정 · 순서 변경) */}
      <MinistryTeamsCard />

      {/* 3. 오후예배 · 양육 과정 관리 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {programsIntegrated ? tx("오후예배 · 양육 과정 관리") : "양육 과정 관리"}
            </h2>
            <p className="text-xs text-slate-500">
              과정명, 총 주차 수, 진행 여부 및 각 주차별 강의 제목(선택)을 편집할
              수 있습니다
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-300 rounded-xl overflow-hidden">
          {programs.map((prog) => {
            const isEditing = editingProgId === prog.id;
            return (
              <div key={prog.id} className="px-4 py-3.5 bg-white space-y-3">
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editProgTitle}
                        onChange={(e) => setEditProgTitle(e.target.value)}
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={editProgWeeks}
                          onChange={(e) =>
                            handleEditProgWeeksChange(Number(e.target.value))
                          }
                          className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-center"
                        />
                        <span className="text-xs text-slate-500">주</span>
                      </div>
                      <select
                        value={editProgStatus}
                        onChange={(e) =>
                          setEditProgStatus(e.target.value as Program["status"])
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="진행중">진행중</option>
                        <option value="예정">예정</option>
                        <option value="완료">완료</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => saveEditProgram(prog.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProgId(null)}
                        className="px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100 rounded-lg"
                      >
                        취소
                      </button>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-300 p-3 space-y-2">
                      <p className="text-[13px] font-bold text-slate-600">
                        주차별 강의 제목 편집 (선택 사항)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {editProgLessons.map((lesson) => (
                          <div
                            key={lesson.number}
                            className="flex items-center gap-2"
                          >
                            <span className="text-xs font-bold text-slate-500 w-9 shrink-0">
                              {lesson.number}강
                            </span>
                            <input
                              type="text"
                              value={lesson.title}
                              onChange={(e) =>
                                handleLessonTitleChange(
                                  lesson.number,
                                  e.target.value
                                )
                              }
                              placeholder={`${lesson.number}강 제목`}
                              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {prog.title}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        총 {prog.totalLessons}주
                      </span>
                      <span
                        className={`text-[13px] font-semibold px-2 py-0.5 rounded-full ${
                          prog.status === "진행중"
                            ? "bg-emerald-100 text-emerald-800"
                            : prog.status === "예정"
                            ? "bg-sky-50 text-sky-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {prog.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => startEditProgram(prog)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        수정 · 강의명 편집
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(`'${prog.title}' 과정을 삭제할까요?`)
                          ) {
                            deleteProgram(prog.id);
                          }
                        }}
                        disabled={programs.length <= 1}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddProgram} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={newProgTitle}
            onChange={(e) => setNewProgTitle(e.target.value)}
            placeholder="새 양육 과정명 (예: 제자훈련 2기)"
            className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={30}
              value={newProgWeeks}
              onChange={(e) => setNewProgWeeks(Number(e.target.value))}
              className="w-20 rounded-xl border border-slate-300 px-3 py-2 text-sm text-center"
            />
            <span className="text-xs text-slate-500">주</span>
          </div>
          <select
            value={newProgStatus}
            onChange={(e) =>
              setNewProgStatus(e.target.value as Program["status"])
            }
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="진행중">진행중</option>
            <option value="예정">예정</option>
            <option value="완료">완료</option>
          </select>
          <button
            type="submit"
            disabled={!newProgTitle.trim()}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Plus className="w-4 h-4" />
            과정 추가
          </button>
        </form>
      </section>

      {/* Modals */}
      <BulkGroupAssignModal
        isOpen={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        onSaved={(changed) =>
          showNotice(`${changed}${tx("명의 성도 소속 목장이 일괄 변경되었습니다.")}`)
        }
      />

      <GroupHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
      />
    </div>
  );
}
