"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, Smartphone } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { ConfirmDialog } from "@/modules/settings/components/ConfirmDialog";
import type { YoramMemberSession } from "../types";
import { useYoramSessions } from "../use-yoram-sessions";
import { YoramSessionTimes } from "./YoramSessionTimes";
import { formatMemberRole } from "@/modules/members/roles";

/** 지금 요람에 인증되어 있는 성도 목록: 인증한 때 · 마지막으로 쓴 때 · 인증 끊기 */
export function YoramSessionsCard() {
  const { members } = useChurchStore();
  const { sessions, loadError, reload, cut } = useYoramSessions();
  const [target, setTarget] = useState<{ id: string; name: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  /** 성도별로 묶음. 목록이 최근에 쓴 순서라 묶음도 같은 순서 */
  const rows = useMemo(() => {
    const memberById = new Map(members.map((m) => [m.id, m]));
    const byMember = new Map<string, YoramMemberSession[]>();
    for (const s of sessions ?? []) {
      const list = byMember.get(s.member_id);
      if (list) list.push(s);
      else byMember.set(s.member_id, [s]);
    }
    return [...byMember].map(([id, list]) => ({
      id,
      name: memberById.get(id)?.name ?? "교적에서 찾을 수 없는 성도",
      role: formatMemberRole(memberById.get(id) ?? {}),
      sessions: list,
    }));
  }, [members, sessions]);

  const handleCut = async () => {
    if (!target) return;
    const { id, name } = target;
    setTarget(null);
    setBusy(true);
    const res = await cut(id);
    setResult({ ok: res.ok, text: `${name} 성도: ${res.text}` });
    setBusy(false);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-teal-50 text-teal-700">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              7. 지금 요람에 인증된 성도
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              휴대폰을 잃어버린 성도는 여기서 인증을 끊어 주세요. 한 휴대폰도 여는
              앱(크롬 · 홈 화면 아이콘 등)이 다르면 따로 셉니다.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {sessions !== null && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              성도 {rows.length}명 · 인증 {sessions.length}건
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setResult(null);
              void reload();
            }}
            aria-label="인증 목록 새로고침"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {result && (
        <p
          role="status"
          className={`text-sm font-semibold break-keep ${
            result.ok ? "text-teal-800" : "text-rose-700"
          }`}
        >
          {result.text}
        </p>
      )}

      {loadError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 break-keep">
          {loadError}
        </p>
      ) : sessions === null ? (
        <p className="px-1 text-sm text-slate-500">확인하는 중…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 break-keep">
          아직 요람에 인증한 성도가 없습니다.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 max-h-[26rem] overflow-y-auto">
          {rows.map((row) => (
            <li key={row.id} className="px-4 py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-sm font-bold text-slate-900">
                  {row.name}
                  {row.role && (
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      {row.role}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setResult(null);
                    setTarget({ id: row.id, name: row.name });
                  }}
                  className="shrink-0 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                >
                  모두 끊기
                </button>
              </div>
              {row.sessions.map((s) => (
                <YoramSessionTimes key={s.created_at} session={s} />
              ))}
            </li>
          ))}
        </ul>
      )}

      {target && (
        <ConfirmDialog
          title={`${target.name} 성도의 요람 인증을 모두 끊을까요?`}
          confirmLabel="모두 끊기"
          tone="amber"
          onConfirm={() => void handleCut()}
          onCancel={() => setTarget(null)}
        >
          지금 쓰는 휴대폰도 함께 끊깁니다. 이름 · 휴대폰 번호 · 생년월일로 다시
          인증하면 바로 쓸 수 있습니다.
        </ConfirmDialog>
      )}
    </section>
  );
}
