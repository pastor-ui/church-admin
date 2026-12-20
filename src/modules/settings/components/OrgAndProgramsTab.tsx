"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import { CellGroupsCard } from "./org/CellGroupsCard";
import { MemberRolesCard } from "./org/MemberRolesCard";
import { MinistryTeamsCard } from "./org/MinistryTeamsCard";
import { ProgramsCard } from "./org/ProgramsCard";

const SUB_TABS = [
  { key: "groups", label: "목장 관리", Panel: CellGroupsCard },
  { key: "roles", label: "직분 관리", Panel: MemberRolesCard },
  { key: "teams", label: "사역팀 관리", Panel: MinistryTeamsCard },
  { key: "programs", label: "오후예배 · 양육 과정", Panel: ProgramsCard },
] as const;

/** 교회 설정 > 목장 · 직분 · 사역팀 · 과정 — 4개 서브 탭 (재정 · 예산 설정과 같은 모양) */
export function OrgAndProgramsTab() {
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const programsIntegrated = secondaryOn && !separate;
  const [activeKey, setActiveKey] = useState<(typeof SUB_TABS)[number]["key"]>("groups");
  const { Panel } = SUB_TABS.find((t) => t.key === activeKey) ?? SUB_TABS[0];

  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label={tx("목장 · 직분 · 사역팀 · 과정")}
        className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-300"
      >
        {SUB_TABS.map((t) => {
          const active = t.key === activeKey;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveKey(t.key)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-bold transition-colors ${
                active
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {/* 과정을 따로 운영하거나 보조 예배가 없는 교회는 '양육 과정'만 표시 */}
              {t.key === "programs" && !programsIntegrated ? "양육 과정" : tx(t.label)}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className="fixed left-1/2 bottom-24 lg:bottom-8 lg:left-[calc(50%+8rem)] z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg flex items-center gap-2 break-keep"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {notice}
        </div>
      )}

      <Panel onNotice={showNotice} />

      <p className="px-1 text-xs text-slate-500 break-keep">
        {tx("여기서 바꾼 내용은 교적 관리, 출석 체크, 대시보드 목장별 그래프에 즉시 반영됩니다.")}
      </p>
    </div>
  );
}
