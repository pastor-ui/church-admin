"use client";

import React, { useMemo, useState } from "react";
import { BadgeCheck, Plus, TriangleAlert, X } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import {
  buildMemberRoleItem,
  FIXED_ROLE_NAMES,
  getMemberRoleItems,
  isDefaultOfficerRoleName,
  isOfficerRoleItem,
  PASTOR_FAMILY_LABEL,
  type MemberRoleItem,
} from "@/modules/members/roles";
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

/** 직분 수정 패널 — 이름(성도 정보 함께 변경) · 교역자 지정 · 제직회 포함 · 삭제(대체 직분으로 옮긴 뒤) */
function RoleEditor({
  item,
  items,
  total,
  takenNames,
  onClose,
  onNotice,
}: {
  item: MemberRoleItem;
  items: MemberRoleItem[];
  /** 이 직분을 가진 전체 성도 수 */
  total: number;
  /** 이미 쓰이고 있어 새 이름으로 쓸 수 없는 직분 */
  takenNames: Set<string>;
  onClose: () => void;
  onNotice: (msg: string) => void;
}) {
  const tx = useLabelText();
  const { updateSettings, reassignMemberRole, updateMemberRoleItem } = useChurchStore();
  const [name, setName] = useState(item.name);
  const [isClergy, setIsClergy] = useState(item.isClergy === true);
  // 제직회 포함 — 저장 시 값을 직분에 함께 기록해 이름을 바꿔도 그대로 유지
  const [isOfficer, setIsOfficer] = useState(isOfficerRoleItem(item));
  const [choosingReplacement, setChoosingReplacement] = useState(false);
  const [replacement, setReplacement] = useState(
    items.find((i) => i.name !== item.name && i.name === "성도")?.name ?? ""
  );
  const fixedName = FIXED_ROLE_NAMES.has(item.name);
  const nextName = name.trim();
  const renamed = nextName !== item.name;
  const duplicated = renamed && takenNames.has(nextName);

  const save = () => {
    if (!nextName || duplicated) return;
    updateMemberRoleItem(item.name, buildMemberRoleItem(nextName, { isClergy, isOfficer }));
    onClose();
    onNotice(
      !renamed
        ? `'${nextName}' 직분을 저장했습니다.`
        : total > 0
        ? `'${item.name}' 직분을 '${nextName}'(으)로 바꾸고 성도 ${total}명에게도 적용했습니다.`
        : `'${item.name}' 직분을 '${nextName}'(으)로 바꿨습니다.`
    );
  };

  const removeFromList = () =>
    updateSettings({ memberRoles: items.filter((i) => i.name !== item.name) });

  const startDelete = () => {
    if (total > 0) {
      setChoosingReplacement(true);
      return;
    }
    if (!window.confirm(`'${item.name}' 직분을 목록에서 삭제할까요?`)) return;
    removeFromList();
    onClose();
    onNotice(`'${item.name}' 직분을 삭제했습니다.`);
  };

  const confirmDelete = () => {
    if (!replacement) return;
    if (
      !window.confirm(
        `'${item.name}' 직분 성도 ${total}명을 '${replacement}'(으)로 옮기고 '${item.name}' 직분을 삭제할까요?`
      )
    ) {
      return;
    }
    reassignMemberRole(item.name, replacement);
    removeFromList();
    onClose();
    onNotice(`'${item.name}' 성도 ${total}명을 '${replacement}'(으)로 옮기고 직분을 삭제했습니다.`);
  };

  const note = fixedName ? (
    "자동으로 쓰이는 직분이라 이름은 고정"
  ) : duplicated ? (
    <span className="font-semibold text-rose-700">
      &apos;{nextName}&apos; 직분이 이미 있습니다. 다른 이름을 입력해 주세요.
    </span>
  ) : total > 0 ? (
    `이름을 바꾸면 성도 ${total}명에게도 적용`
  ) : undefined;

  return (
    <OrgEditPanel
      label={item.name}
      onSave={save}
      onCancel={onClose}
      onDelete={startDelete}
      saveDisabled={!nextName || duplicated}
      note={note}
      footer={
        choosingReplacement && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
            <p className="flex items-start gap-1.5 text-xs font-semibold text-rose-900 break-keep">
              <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
              현재 &apos;{item.name}&apos; 직분 성도가 {total}명 있습니다. 대체 직분을 골라 옮긴 뒤
              삭제합니다.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                aria-label="대체 직분"
                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="">대체 직분 선택</option>
                {items
                  .filter((i) => i.name !== item.name)
                  .map((i) => (
                    <option key={i.name} value={i.name}>
                      {i.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={!replacement}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                옮기고 삭제
              </button>
              <button
                type="button"
                onClick={() => setChoosingReplacement(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
                삭제 안 함
              </button>
            </div>
          </div>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
        <Field label="직분 이름" className="w-full sm:w-64">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={fixedName}
            aria-label="직분 이름"
            className={`${EDIT_FIELD_CLASS} w-full font-semibold`}
          />
        </Field>
        <label className="min-h-9 flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={isClergy}
            onChange={(e) => setIsClergy(e.target.checked)}
            className="w-4 h-4 shrink-0 rounded border-slate-300 accent-violet-600"
          />
          <span className="break-keep">
            <span className="font-semibold">교역자로 지정</span>{" "}
            <span className="text-xs text-slate-500">
              ({tx("일반 목장 대신")} {PASTOR_FAMILY_LABEL} 그룹)
            </span>
          </span>
        </label>
        <label className="min-h-9 flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={isOfficer}
            onChange={(e) => setIsOfficer(e.target.checked)}
            className="w-4 h-4 shrink-0 rounded border-slate-300 accent-teal-700"
          />
          <span className="break-keep">
            <span className="font-semibold">제직회 포함</span>{" "}
            <span className="text-xs text-slate-500">(제직회 명부 대상)</span>
          </span>
        </label>
      </div>
    </OrgEditPanel>
  );
}

/**
 * 교회 설정 > 직분 관리
 *  - 순서는 교적 관리 '직분순' 정렬과 출석 체크 직분 정렬에 그대로 쓰입니다.
 *  - 사용 중인 직분을 지우려면 대체 직분을 골라 해당 성도를 먼저 옮겨야 합니다(실수 삭제 방지).
 */
export function MemberRolesCard({ onNotice }: { onNotice: (msg: string) => void }) {
  const tx = useLabelText();
  const { settings, members, updateSettings } = useChurchStore();
  const items = useMemo(() => getMemberRoleItems(settings), [settings]);
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } = useOrgList();

  const [newName, setNewName] = useState("");
  const [newIsClergy, setNewIsClergy] = useState(false);
  // 새 직분의 제직회 포함 — 직접 고르기 전에는 이름 기준 기본값(예: '시무집사' 입력 → 자동 체크)
  const [newIsOfficer, setNewIsOfficer] = useState<boolean | null>(null);
  const newOfficerChecked = newIsOfficer ?? isDefaultOfficerRoleName(newName);

  // 직분별 인원 (소천 · 이명 등 보관함 성도도 직분을 갖고 있으므로 전체 기준 + 활동 인원 별도)
  const counts = useMemo(() => {
    const total = new Map<string, number>();
    const active = new Map<string, number>();
    for (const m of members) {
      const r = (m.role ?? "").trim();
      if (!r) continue;
      total.set(r, (total.get(r) ?? 0) + 1);
      if (m.status === "출석" || m.status === "새가족") {
        active.set(r, (active.get(r) ?? 0) + 1);
      }
    }
    return { total, active };
  }, [members]);

  const unlistedRoles = useMemo(
    () =>
      Array.from(counts.total.keys())
        .filter((r) => !items.some((i) => i.name === r))
        .sort((a, b) => a.localeCompare(b, "ko")),
    [counts, items]
  );
  const takenNames = useMemo(
    () => new Set([...items.map((i) => i.name), ...unlistedRoles]),
    [items, unlistedRoles]
  );

  const save = (next: MemberRoleItem[]) => updateSettings({ memberRoles: next });

  const move = (from: number, to: number) => {
    const next = moveItem(items, from, to);
    if (!next) return;
    save(next);
    markMoved(items[from].name);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (items.some((i) => i.name === name)) {
      onNotice(`'${name}' 직분은 이미 목록에 있습니다.`);
      return;
    }
    save([
      ...items,
      buildMemberRoleItem(name, { isClergy: newIsClergy, isOfficer: newOfficerChecked }),
    ]);
    setNewName("");
    setNewIsClergy(false);
    setNewIsOfficer(null);
    onNotice(`'${name}' 직분을 추가했습니다.`);
  };

  return (
    <OrgCard
      icon={<BadgeCheck className="w-4 h-4" />}
      iconClassName="bg-violet-50 text-violet-700"
      title="직분 관리"
      description={
        <>
          순서대로 교적 &apos;직분순&apos; 정렬에 쓰입니다. 교역자로 지정한 직분은{" "}
          {tx("일반 목장 대신")} <strong>{PASTOR_FAMILY_LABEL}</strong>(으)로 자동 관리되고,{" "}
          <strong>제직</strong> 표시 직분은 제직회 명부에 들어갑니다.
        </>
      }
      tools={
        <OrderToggle ordering={ordering} onToggle={toggleOrdering} disabled={items.length < 2} />
      }
    >
      <OrgList listRef={listRef}>
        {items.map((item, idx) => {
          const total = counts.total.get(item.name) ?? 0;
          const active = counts.active.get(item.name) ?? 0;
          return (
            <OrgRow
              key={item.name}
              id={item.name}
              label={item.name}
              index={idx}
              count={items.length}
              ordering={ordering}
              onMove={(to) => move(idx, to)}
              onEdit={() => setEditingId(item.name)}
              editor={
                editingId === item.name && (
                  <RoleEditor
                    item={item}
                    items={items}
                    total={total}
                    takenNames={takenNames}
                    onClose={() => setEditingId(null)}
                    onNotice={onNotice}
                  />
                )
              }
            >
              <span className="w-5 text-xs font-bold text-slate-400 tabular-nums shrink-0">
                {idx + 1}
              </span>
              <span className="text-sm font-bold text-slate-900">{item.name}</span>
              {item.isClergy && (
                <span className="text-xs font-bold px-1.5 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-800 whitespace-nowrap">
                  {PASTOR_FAMILY_LABEL}
                </span>
              )}
              {isOfficerRoleItem(item) && (
                <span
                  title="제직회 명부 대상"
                  className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-500 whitespace-nowrap"
                >
                  제직
                </span>
              )}
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                활동 {active}명 · 전체 {total}명
              </span>
            </OrgRow>
          );
        })}
      </OrgList>

      {unlistedRoles.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs text-amber-900">
          <span className="font-semibold">교적에서 쓰이지만 목록에 없는 직분:</span>
          {unlistedRoles.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => save([...items, { name: r }])}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-amber-300 font-bold hover:bg-amber-100"
            >
              <Plus className="w-3 h-3" />
              {r} ({counts.total.get(r) ?? 0}명)
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="새 직분 이름 (예: 협동목사, 명예권사)"
          className={`${FIELD_CLASS} flex-1 min-w-[180px]`}
        />
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 select-none">
          <input
            type="checkbox"
            checked={newIsClergy}
            onChange={(e) => setNewIsClergy(e.target.checked)}
            className="rounded border-slate-300"
          />
          교역자({PASTOR_FAMILY_LABEL})
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 select-none">
          <input
            type="checkbox"
            checked={newOfficerChecked}
            onChange={(e) => setNewIsOfficer(e.target.checked)}
            className="rounded border-slate-300"
          />
          제직회 포함
        </label>
        <button
          type="submit"
          disabled={!newName.trim()}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <Plus className="w-4 h-4" />
          직분 추가
        </button>
      </form>
    </OrgCard>
  );
}
