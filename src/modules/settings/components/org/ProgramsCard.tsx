"use client";

import React, { useState } from "react";
import { GraduationCap, Plus } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import type { Program, ProgramLesson } from "@/modules/programs";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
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

const MAX_WEEKS = 30;

const STATUS_STYLE: Record<Program["status"], string> = {
  진행중: "bg-emerald-100 text-emerald-800",
  예정: "bg-sky-50 text-sky-800",
  완료: "bg-slate-100 text-slate-500",
};

function StatusSelect({
  value,
  onChange,
  fieldClass = FIELD_CLASS,
}: {
  value: Program["status"];
  onChange: (next: Program["status"]) => void;
  fieldClass?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Program["status"])}
      aria-label="진행 상태"
      className={fieldClass}
    >
      <option value="진행중">진행중</option>
      <option value="예정">예정</option>
      <option value="완료">완료</option>
    </select>
  );
}

/** 과정 수정 패널 — 과정명 · 주차 수 · 상태 · 주차별 강의 제목 · 삭제 */
function ProgramEditor({
  program,
  onClose,
  onDelete,
  deleteDisabledReason,
  onNotice,
}: {
  program: Program;
  onClose: () => void;
  onDelete: () => void;
  deleteDisabledReason?: string | false;
  onNotice: (msg: string) => void;
}) {
  const { updateProgram } = useChurchStore();
  const [title, setTitle] = useState(program.title);
  const [weeks, setWeeks] = useState(program.totalLessons);
  const [status, setStatus] = useState<Program["status"]>(program.status);
  // 주차 수를 고치는 동안 적어 둔 강의 제목이 사라지지 않도록 넘친 주차도 보관
  const [titles, setTitles] = useState<Record<number, string>>(() =>
    Object.fromEntries(program.lessons.map((l) => [l.number, l.title]))
  );
  const lessons: ProgramLesson[] = Array.from({ length: weeks }, (_, i) => ({
    number: i + 1,
    title: titles[i + 1] ?? `${i + 1}강`,
  }));

  const save = () => {
    const nextTitle = title.trim();
    if (!nextTitle) return;
    updateProgram(program.id, {
      title: nextTitle,
      shortTitle: nextTitle.slice(0, 14),
      totalLessons: weeks,
      status,
      lessons,
    });
    onClose();
    onNotice(`'${nextTitle}' 과정을 저장했습니다.`);
  };

  return (
    <OrgEditPanel
      label={program.title}
      onSave={save}
      onCancel={onClose}
      onDelete={onDelete}
      saveDisabled={!title.trim()}
      deleteDisabledReason={deleteDisabledReason}
    >
      <div className="flex flex-wrap gap-x-3 gap-y-2.5">
        <Field label="과정명" className="flex-1 min-w-[200px]">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="과정명"
            className={`${EDIT_FIELD_CLASS} w-full font-semibold`}
          />
        </Field>
        <Field label="총 주차 수">
          <span className="inline-flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={MAX_WEEKS}
              value={weeks}
              onChange={(e) =>
                setWeeks(Math.max(1, Math.min(MAX_WEEKS, Math.floor(Number(e.target.value)) || 1)))
              }
              aria-label="총 주차 수"
              className={`${EDIT_FIELD_CLASS} w-20 text-center tabular-nums`}
            />
            <span className="text-xs text-slate-500">주</span>
          </span>
        </Field>
        <Field label="진행 상태">
          <StatusSelect value={status} onChange={setStatus} fieldClass={EDIT_FIELD_CLASS} />
        </Field>
      </div>

      <Field label="주차별 강의 제목 (선택 사항)">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-3 gap-y-1.5">
          {lessons.map((lesson) => (
            <label key={lesson.number} className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 w-9 shrink-0 tabular-nums">
                {lesson.number}강
              </span>
              <input
                type="text"
                value={lesson.title}
                onChange={(e) =>
                  setTitles((prev) => ({ ...prev, [lesson.number]: e.target.value }))
                }
                onKeyDown={(e) => {
                  // 여러 제목을 적는 중에 Enter로 저장되어 닫히지 않게 함
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder={`${lesson.number}강 제목`}
                className={`${EDIT_FIELD_CLASS} flex-1 min-w-0`}
              />
            </label>
          ))}
        </div>
      </Field>
    </OrgEditPanel>
  );
}

/** 교회 설정 > 오후예배 · 양육 과정 */
export function ProgramsCard({ onNotice }: { onNotice: (msg: string) => void }) {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const programsIntegrated = secondaryOn && !separate;
  const { programs, addProgram, reorderPrograms, deleteProgram } = useChurchStore();
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } = useOrgList();

  const [newTitle, setNewTitle] = useState("");
  const [newWeeks, setNewWeeks] = useState(8);
  const [newStatus, setNewStatus] = useState<Program["status"]>("진행중");

  const ids = programs.map((p) => p.id);
  const move = (id: string, toIndex: number) => {
    const next = moveItem(ids, ids.indexOf(id), toIndex);
    if (!next) return;
    reorderPrograms(next);
    markMoved(id);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    addProgram({
      title,
      shortTitle: title.slice(0, 14),
      totalLessons: Number(newWeeks) || 8,
      status: newStatus,
    });
    setNewTitle("");
    setNewWeeks(8);
  };

  const handleDelete = (program: Program) => {
    if (!window.confirm(`'${program.title}' 과정을 삭제할까요?`)) return;
    deleteProgram(program.id);
    setEditingId(null);
  };

  return (
    <OrgCard
      icon={<GraduationCap className="w-4 h-4" />}
      iconClassName="bg-emerald-50 text-emerald-700"
      title={programsIntegrated ? tx("오후예배 · 양육 과정 관리") : "양육 과정 관리"}
      description="과정명, 총 주차 수, 진행 여부와 주차별 강의 제목(선택)을 관리합니다."
      tools={
        <OrderToggle
          ordering={ordering}
          onToggle={toggleOrdering}
          disabled={programs.length < 2}
        />
      }
    >
      <OrgList
        listRef={listRef}
        emptyText={programs.length === 0 && "등록된 과정이 없습니다. 아래에서 추가해 주세요."}
      >
        {programs.map((prog, idx) => (
          <OrgRow
            key={prog.id}
            id={prog.id}
            label={prog.title}
            index={idx}
            count={programs.length}
            ordering={ordering}
            onMove={(to) => move(prog.id, to)}
            onEdit={() => setEditingId(prog.id)}
            editor={
              editingId === prog.id && (
                <ProgramEditor
                  program={prog}
                  onClose={() => setEditingId(null)}
                  onDelete={() => handleDelete(prog)}
                  deleteDisabledReason={
                    programs.length <= 1 && "마지막 남은 과정은 삭제할 수 없습니다."
                  }
                  onNotice={onNotice}
                />
              )
            }
          >
            <span className="w-5 text-xs font-bold text-slate-400 tabular-nums shrink-0">
              {idx + 1}
            </span>
            <span className="text-sm font-bold text-slate-900">{prog.title}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 tabular-nums whitespace-nowrap">
              총 {prog.totalLessons}주
            </span>
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                STATUS_STYLE[prog.status] ?? STATUS_STYLE.완료
              }`}
            >
              {prog.status}
            </span>
          </OrgRow>
        ))}
      </OrgList>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="새 양육 과정명 (예: 제자훈련 2기)"
          className={`${FIELD_CLASS} flex-1 min-w-[160px]`}
        />
        <span className="inline-flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={MAX_WEEKS}
            value={newWeeks}
            onChange={(e) => setNewWeeks(Number(e.target.value))}
            aria-label="새 과정 주차 수"
            className={`${FIELD_CLASS} w-20 text-center tabular-nums`}
          />
          <span className="text-xs text-slate-500">주</span>
        </span>
        <StatusSelect value={newStatus} onChange={setNewStatus} />
        <button
          type="submit"
          disabled={!newTitle.trim()}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <Plus className="w-4 h-4" />
          과정 추가
        </button>
      </form>
    </OrgCard>
  );
}
