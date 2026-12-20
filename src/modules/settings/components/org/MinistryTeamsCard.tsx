"use client";

import React, { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { MINISTRY_TEAM_CATEGORY_PRESETS, type MinistryTeam } from "@/modules/groups";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { moveItem } from "../FinanceItemControls";
import {
  EDIT_FIELD_CLASS,
  Field,
  FIELD_CLASS,
  OrderToggle,
  OrgCard,
  OrgEditPanel,
  OrgList,
  OrgRow,
  useOrgList,
} from "./OrgListControls";

const CUSTOM = "__custom__";
/** 새가족팀은 목장 관리에서 따로 관리 — 같은 이름의 사역팀은 자료를 불러올 때 제외되므로 막음 */
const RESERVED_NAME = "새가족팀";

/** 분야 선택: 기본 분야 + 직접 입력 (select + 입력칸) */
function CategorySelect({
  value,
  onChange,
  fieldClass = FIELD_CLASS,
}: {
  value: string;
  onChange: (next: string) => void;
  fieldClass?: string;
}) {
  const isPreset = MINISTRY_TEAM_CATEGORY_PRESETS.includes(value);
  const [custom, setCustom] = useState(!isPreset);
  const [justPicked, setJustPicked] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <select
        value={custom ? CUSTOM : value}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom(true);
            setJustPicked(true);
            onChange(isPreset ? "" : value);
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
        className={fieldClass}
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
          aria-label="분야 이름 직접 입력"
          maxLength={12}
          className={`${fieldClass} w-32`}
          autoFocus={justPicked}
        />
      )}
    </span>
  );
}

/** 사역팀 수정 패널 — 이름 · 분야 · 삭제 */
function TeamEditor({
  team,
  onClose,
  onDelete,
  onNotice,
}: {
  team: MinistryTeam;
  onClose: () => void;
  onDelete: () => void;
  onNotice: (msg: string) => void;
}) {
  const { updateMinistryTeam } = useChurchStore();
  const [name, setName] = useState(team.name);
  const [category, setCategory] = useState(team.category);
  const nextName = name.trim();
  const nextCategory = category.trim();

  const save = () => {
    if (!nextName || !nextCategory) return;
    if (nextName === RESERVED_NAME) {
      onNotice(`'${RESERVED_NAME}'은 전용 이름이라 다른 이름을 입력해 주세요.`);
      return;
    }
    updateMinistryTeam(team.id, { name: nextName, category: nextCategory });
    onClose();
    onNotice(`'${nextName}' 사역팀을 저장했습니다.`);
  };

  return (
    <OrgEditPanel
      label={team.name}
      onSave={save}
      onCancel={onClose}
      onDelete={onDelete}
      saveDisabled={!nextName || !nextCategory}
    >
      <div className="flex flex-wrap gap-x-3 gap-y-2.5">
        <Field label="사역팀 이름" className="w-full sm:w-72">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="사역팀 이름"
            className={`${EDIT_FIELD_CLASS} w-full font-semibold`}
          />
        </Field>
        <Field label="분야">
          <CategorySelect
            value={category}
            onChange={setCategory}
            fieldClass={EDIT_FIELD_CLASS}
          />
        </Field>
      </div>
    </OrgEditPanel>
  );
}

/**
 * 교회 설정 > 사역팀 관리
 *  - 순서는 교적 필터·성도 모달·일괄 수정·목회노트에 같은 순서로 표시
 *  - 성도는 사역팀 ID로 연결되어 있어 이름을 바꿔도 배정이 그대로 유지됩니다.
 */
export function MinistryTeamsCard({ onNotice }: { onNotice: (msg: string) => void }) {
  const tx = useLabelText();
  const { ministryTeams, members, addMinistryTeam, reorderMinistryTeams, deleteMinistryTeam } =
    useChurchStore();
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } = useOrgList();

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<string>("섬김");

  const ids = ministryTeams.map((t) => t.id);
  const move = (id: string, toIndex: number) => {
    const next = moveItem(ids, ids.indexOf(id), toIndex);
    if (!next) return;
    reorderMinistryTeams(next);
    markMoved(id);
  };

  const teamCounts = (id: string) => {
    const all = members.filter((m) => m.ministryTeamIds.includes(id));
    const active = all.filter((m) => m.status === "출석" || m.status === "새가족").length;
    return { active, total: all.length };
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const category = newCategory.trim();
    if (!name || !category) return;
    if (name === RESERVED_NAME) {
      onNotice(tx("새가족팀은 '목장 관리'에서 관리합니다. 다른 이름을 입력해 주세요."));
      return;
    }
    addMinistryTeam({ name, category });
    setNewName("");
  };

  const handleDelete = (team: MinistryTeam) => {
    const { total } = teamCounts(team.id);
    const msg =
      total > 0
        ? `'${team.name}'에 배정된 성도가 ${total}명 있습니다. 삭제하면 이 성도들의 사역팀 목록에서도 빠집니다. 계속할까요?`
        : `'${team.name}' 사역팀을 삭제할까요?`;
    if (!window.confirm(msg)) return;
    deleteMinistryTeam(team.id);
    setEditingId(null);
    onNotice(`'${team.name}' 사역팀을 삭제했습니다.`);
  };

  return (
    <OrgCard
      icon={<Sparkles className="w-4 h-4" />}
      iconClassName="bg-sky-50 text-sky-700"
      title="사역팀 관리"
      description={`현재 ${ministryTeams.length}개 · 순서는 교적 관리·성도 등록·일괄 수정·목회노트에 똑같이 쓰입니다.`}
      tools={
        <OrderToggle
          ordering={ordering}
          onToggle={toggleOrdering}
          disabled={ministryTeams.length < 2}
        />
      }
    >
      <OrgList
        listRef={listRef}
        emptyText={
          ministryTeams.length === 0 && "등록된 사역팀이 없습니다. 아래에서 추가해 주세요."
        }
      >
        {ministryTeams.map((team, idx) => (
          <OrgRow
            key={team.id}
            id={team.id}
            label={team.name}
            index={idx}
            count={ministryTeams.length}
            ordering={ordering}
            onMove={(to) => move(team.id, to)}
            onEdit={() => setEditingId(team.id)}
            editor={
              editingId === team.id && (
                <TeamEditor
                  team={team}
                  onClose={() => setEditingId(null)}
                  onDelete={() => handleDelete(team)}
                  onNotice={onNotice}
                />
              )
            }
          >
            <span className="w-5 text-xs font-bold text-slate-400 tabular-nums shrink-0">
              {idx + 1}
            </span>
            <span className="text-sm font-bold text-slate-900">{team.name}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 whitespace-nowrap">
              {team.category}
            </span>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              활동 {teamCounts(team.id).active}명
            </span>
          </OrgRow>
        ))}
      </OrgList>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="새 사역팀 이름 (예: 중보기도팀)"
          className={`${FIELD_CLASS} flex-1 min-w-[160px]`}
        />
        <CategorySelect value={newCategory} onChange={setNewCategory} />
        <button
          type="submit"
          disabled={!newName.trim() || !newCategory.trim()}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <Plus className="w-4 h-4" />
          사역팀 추가
        </button>
      </form>
    </OrgCard>
  );
}
