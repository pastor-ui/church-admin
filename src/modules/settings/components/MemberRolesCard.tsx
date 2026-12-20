"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import {
  getMemberRoleItems,
  PASTOR_FAMILY_LABEL,
  type MemberRoleItem,
} from "@/modules/members/roles";
import { useLabelText } from "@/modules/settings/use-church-labels";

/**
 * 교회 설정 > 목장 · 직분: 직분 목록 추가 · 삭제 · 순서 변경 · 교역자(목회자) 구분
 *  - 순서는 교적 관리 '직분순' 정렬과 출석 체크 직분 정렬에 그대로 쓰입니다.
 *  - 사용 중인 직분을 지우려면 대체 직분을 골라 해당 성도를 먼저 옮겨야 합니다(실수 삭제 방지).
 */
export function MemberRolesCard() {
  const tx = useLabelText();
  const { settings, members, updateSettings, reassignMemberRole } =
    useChurchStore();
  const items = useMemo(() => getMemberRoleItems(settings), [settings]);

  const [newName, setNewName] = useState("");
  const [newIsClergy, setNewIsClergy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [replacement, setReplacement] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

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

  const save = (next: MemberRoleItem[]) => updateSettings({ memberRoles: next });

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[idx], next[j]] = [next[j], next[idx]];
    save(next);
  };

  const toggleClergy = (idx: number) => {
    const next = items.map((it, i) =>
      i === idx
        ? it.isClergy
          ? { name: it.name }
          : { name: it.name, isClergy: true }
        : it
    );
    save(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (items.some((i) => i.name === name)) {
      showNotice(`'${name}' 직분은 이미 목록에 있습니다.`);
      return;
    }
    save([...items, newIsClergy ? { name, isClergy: true } : { name }]);
    setNewName("");
    setNewIsClergy(false);
    showNotice(`'${name}' 직분을 추가했습니다.`);
  };

  const startDelete = (name: string) => {
    const inUse = counts.total.get(name) ?? 0;
    if (inUse === 0) {
      if (window.confirm(`'${name}' 직분을 목록에서 삭제할까요?`)) {
        save(items.filter((i) => i.name !== name));
        showNotice(`'${name}' 직분을 삭제했습니다.`);
      }
      return;
    }
    setDeleteTarget(name);
    setReplacement(items.find((i) => i.name !== name && i.name === "성도")?.name ?? "");
  };

  const confirmDelete = () => {
    if (!deleteTarget || !replacement) return;
    const inUse = counts.total.get(deleteTarget) ?? 0;
    if (
      !window.confirm(
        `'${deleteTarget}' 직분 성도 ${inUse}명을 '${replacement}'(으)로 옮기고 '${deleteTarget}' 직분을 삭제할까요?`
      )
    ) {
      return;
    }
    reassignMemberRole(deleteTarget, replacement);
    save(items.filter((i) => i.name !== deleteTarget));
    showNotice(
      `'${deleteTarget}' 성도 ${inUse}명을 '${replacement}'(으)로 옮기고 직분을 삭제했습니다.`
    );
    setDeleteTarget(null);
    setReplacement("");
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
          <BadgeCheck className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">직분 관리</h2>
          <p className="text-xs text-slate-500">
            순서대로 교적 &apos;직분순&apos; 정렬에 쓰입니다. 교역자로 표시한 직분은
            {tx("일반 목장 대신")} <strong>{PASTOR_FAMILY_LABEL}</strong>(으)로 자동 관리됩니다.
          </p>
        </div>
      </div>

      {notice && (
        <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-900">
          {notice}
        </p>
      )}

      <ol className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
        {items.map((item, idx) => {
          const total = counts.total.get(item.name) ?? 0;
          const active = counts.active.get(item.name) ?? 0;
          return (
            <li
              key={item.name}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 text-right text-xs font-bold text-slate-400 tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <span className="text-sm font-bold text-slate-900">{item.name}</span>
                {item.isClergy && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-800 whitespace-nowrap">
                    {PASTOR_FAMILY_LABEL}
                  </span>
                )}
                <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  활동 {active}명{total !== active ? ` · 전체 ${total}명` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleClergy(idx)}
                  title="교역자(목회자) 구분 켜기/끄기"
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    item.isClergy
                      ? "bg-violet-600 border-violet-600 text-white"
                      : "bg-white border-slate-300 text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  교역자
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  title="위로"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === items.length - 1}
                  title="아래로"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => startDelete(item.name)}
                  title="직분 삭제"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {deleteTarget === item.name && (
                <div className="basis-full mt-1 rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                  <p className="flex items-start gap-1.5 text-xs font-semibold text-rose-900">
                    <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    현재 &apos;{item.name}&apos; 직분 성도가 {total}명 있습니다. 대체
                    직분을 골라 옮긴 뒤 삭제합니다.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={replacement}
                      onChange={(e) => setReplacement(e.target.value)}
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
                      onClick={() => setDeleteTarget(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                      취소
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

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
          className="flex-1 min-w-[180px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
        <button
          type="submit"
          disabled={!newName.trim()}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400"
        >
          <Plus className="w-4 h-4" />
          직분 추가
        </button>
      </form>
    </section>
  );
}
