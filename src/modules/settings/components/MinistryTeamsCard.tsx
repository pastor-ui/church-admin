"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { MINISTRY_TEAM_CATEGORY_PRESETS, type MinistryTeam } from "@/modules/groups";
import { useLabelText } from "@/modules/settings/use-church-labels";

const CUSTOM = "__custom__";

/** 분야 선택: 기본 분야 + 직접 입력 (select + 입력칸) */
function CategorySelect({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (next: string) => void;
  className?: string;
}) {
  const isPreset = MINISTRY_TEAM_CATEGORY_PRESETS.includes(value);
  const [custom, setCustom] = useState(!isPreset);
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <select
        value={custom ? CUSTOM : value}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom(true);
            onChange(isPreset ? "" : value);
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
        className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
        aria-label="분야 선택"
      >
        {MINISTRY_TEAM_CATEGORY_PRESETS.map((cat) => (
          <option key={cat} value={cat}>
            분야: {cat}
          </option>
        ))}
        <option value={CUSTOM}>직접 입력…</option>
      </select>
      {custom && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="분야 이름"
          maxLength={12}
          className="w-28 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          autoFocus
        />
      )}
    </span>
  );
}

/** 칩 안의 분야 배지 — 누르면 작은 메뉴로 바로 변경 */
function CategoryBadgeMenu({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customText, setCustomText] = useState("");
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next: string) => {
    const v = next.trim();
    if (v) onChange(v);
    setOpen(false);
    setCustomText("");
  };

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="분야 바꾸기"
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-0.5 text-[12px] font-medium text-sky-700 bg-white hover:bg-sky-100 px-1.5 py-0.5 rounded-md transition-colors"
      >
        {value}
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-1 z-30 w-44 rounded-xl border border-slate-300 bg-white shadow-lg p-1.5 space-y-1"
        >
          <div className="grid grid-cols-2 gap-1">
            {MINISTRY_TEAM_CATEGORY_PRESETS.map((cat) => (
              <button
                key={cat}
                type="button"
                role="menuitem"
                onClick={() => pick(cat)}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold text-left transition-colors ${
                  cat === value
                    ? "bg-sky-700 text-white"
                    : "text-slate-700 hover:bg-sky-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pick(customText);
            }}
            className="flex items-center gap-1 pt-1 border-t border-slate-200"
          >
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="직접 입력"
              maxLength={12}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              disabled={!customText.trim()}
              className="shrink-0 px-2 py-1 rounded-lg bg-slate-800 text-white text-xs font-semibold disabled:bg-slate-200 disabled:text-slate-400"
            >
              저장
            </button>
          </form>
        </div>
      )}
    </span>
  );
}

/**
 * 교회 설정 > 목장·조직 > 사역팀 관리
 *  - 분야 배지 클릭으로 바로 변경, 연필로 이름·분야 함께 수정
 *  - 칩 드래그 앤 드롭 / ‹ › 버튼으로 순서 변경 → 교적 필터·성도 모달·일괄 수정·목회노트에 같은 순서로 표시
 *  - 성도는 사역팀 ID로 연결되어 있어 이름을 바꿔도 배정이 그대로 유지됩니다.
 */
export function MinistryTeamsCard() {
  const tx = useLabelText();
  const {
    ministryTeams,
    addMinistryTeam,
    updateMinistryTeam,
    reorderMinistryTeams,
    deleteMinistryTeam,
  } = useChurchStore();

  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamCat, setNewTeamCat] = useState<string>("섬김");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCat, setEditCat] = useState("");

  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const ids = ministryTeams.map((t) => t.id);

  const moveTo = (id: string, toIndex: number) => {
    const from = ids.indexOf(id);
    if (from < 0 || toIndex < 0 || toIndex >= ids.length || from === toIndex) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(toIndex, 0, id);
    reorderMinistryTeams(next);
  };

  const startEdit = (team: MinistryTeam) => {
    setEditingId(team.id);
    setEditName(team.name);
    setEditCat(team.category);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const name = editName.trim();
    const category = editCat.trim();
    if (!name || !category) return;
    updateMinistryTeam(editingId, { name, category });
    setEditingId(null);
  };

  const handleAddTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTeamName.trim();
    const category = newTeamCat.trim();
    if (!name || !category) return;
    addMinistryTeam({ name, category });
    setNewTeamName("");
  };

  const iconBtn =
    "w-6 h-6 inline-flex items-center justify-center rounded-md text-sky-500 hover:text-sky-800 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-sky-500 transition-colors";

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">사역팀 관리</h2>
          <p className="text-xs text-slate-500">
            {tx("성도 다중 체크 사역팀 목록 (새가족팀은 위 전용 목장에서 관리 · 현재")}{" "}
            {ministryTeams.length}개) · 칩을 끌거나 ‹ › 로 순서를 바꾸면 교적 관리·성도
            등록·일괄 수정·목회노트에 같은 순서로 표시됩니다
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {ministryTeams.map((team, idx) => {
          if (editingId === team.id) {
            return (
              <form
                key={team.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  saveEdit();
                }}
                className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-xl bg-white border-[1.5px] border-sky-400 shadow-sm"
              >
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="사역팀 이름"
                  className="w-32 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                  autoFocus
                />
                <CategorySelect value={editCat} onChange={setEditCat} />
                <button
                  type="submit"
                  disabled={!editName.trim() || !editCat.trim()}
                  title="수정 완료"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-sky-700 text-white hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  title="취소"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            );
          }

          const isDragging = dragId === team.id;
          const isOver = overId === team.id && dragId !== null && dragId !== team.id;
          const dragFrom = dragId ? ids.indexOf(dragId) : -1;
          return (
            <span
              key={team.id}
              draggable
              onDragStart={(e) => {
                setDragId(team.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", team.id);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overId !== team.id) setOverId(team.id);
              }}
              onDragLeave={() => {
                if (overId === team.id) setOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId && dragId !== team.id) moveTo(dragId, idx);
                setDragId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              className={`relative inline-flex items-center gap-1 pl-1 pr-1 py-1 rounded-xl border text-xs font-semibold text-sky-950 transition-all ${
                isDragging
                  ? "opacity-40 bg-sky-50/70 border-sky-200/80"
                  : isOver
                  ? "bg-sky-100 border-sky-500 ring-2 ring-sky-300"
                  : "bg-sky-50/70 border-sky-200/80"
              }`}
            >
              {isOver && (
                <span
                  aria-hidden
                  className={`absolute top-1 bottom-1 w-1 rounded-full bg-sky-600 ${
                    dragFrom > idx ? "-left-1.5" : "-right-1.5"
                  }`}
                />
              )}
              <span
                className="cursor-grab active:cursor-grabbing text-sky-300 hover:text-sky-600 px-0.5"
                title="끌어서 순서 바꾸기"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
              <button
                type="button"
                onClick={() => moveTo(team.id, idx - 1)}
                disabled={idx === 0}
                title="앞으로"
                aria-label={`${team.name} 앞으로 이동`}
                className={iconBtn}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-0.5">{team.name}</span>
              <CategoryBadgeMenu
                value={team.category}
                onChange={(category) => updateMinistryTeam(team.id, { category })}
              />
              <button
                type="button"
                onClick={() => startEdit(team)}
                title="이름·분야 수정"
                aria-label={`${team.name} 이름·분야 수정`}
                className={iconBtn}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveTo(team.id, idx + 1)}
                disabled={idx === ministryTeams.length - 1}
                title="뒤로"
                aria-label={`${team.name} 뒤로 이동`}
                className={iconBtn}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`${team.name} 사역팀을 삭제할까요?`)) {
                    deleteMinistryTeam(team.id);
                  }
                }}
                title="삭제"
                aria-label={`${team.name} 삭제`}
                className="w-6 h-6 inline-flex items-center justify-center rounded-md text-sky-400 hover:text-rose-600 hover:bg-white transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          );
        })}
      </div>

      <form onSubmit={handleAddTeam} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={newTeamName}
          onChange={(e) => setNewTeamName(e.target.value)}
          placeholder="새 사역팀 이름 (예: 중보기도팀)"
          className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <CategorySelect value={newTeamCat} onChange={setNewTeamCat} />
        <button
          type="submit"
          disabled={!newTeamName.trim() || !newTeamCat.trim()}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <Plus className="w-4 h-4" />
          사역팀 추가
        </button>
      </form>
    </section>
  );
}
