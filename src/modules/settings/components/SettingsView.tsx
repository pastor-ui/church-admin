"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Stamp,
  Layers,
  Wallet,
  Database,
  ShieldCheck,
} from "lucide-react";
import { ChurchInfoTab } from "./ChurchInfoTab";
import { SealAndDocsTab } from "./SealAndDocsTab";
import { OrgAndProgramsTab } from "./OrgAndProgramsTab";
import { FinanceItemsTab } from "./FinanceItemsTab";
import { BackupDataTab } from "./BackupDataTab";
import { UsersRolesTab } from "./UsersRolesTab";
import { PageTitle } from "@/components/PageTitle";
import { useChurchStore } from "@/lib/mock-store";
import { useAuth } from "@/modules/auth/AuthProvider";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { ChurchOperationCards } from "./ChurchOperationCards";

type SettingsTabKey = "info" | "seal" | "org" | "finance" | "users" | "backup";

const SETTINGS_TABS: {
  key: SettingsTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "info", label: "교회 정보", icon: Building2 },
  { key: "seal", label: "직인 · 증빙 서류", icon: Stamp },
  { key: "org", label: "목장 · 직분 · 사역팀 · 과정", icon: Layers },
  { key: "finance", label: "재정 · 예산 설정", icon: Wallet },
  { key: "users", label: "사용자 · 권한", icon: ShieldCheck },
  { key: "backup", label: "백업 · 자료", icon: Database },
];

function isSettingsTab(v: string | null): v is SettingsTabKey {
  return SETTINGS_TABS.some((t) => t.key === v);
}

/**
 * 교회 설정 — `/settings?tab=users` 로 들어오면 사용자 · 권한 탭을 바로 엶
 * (메인 홈 승인 대기 배너 · 사이드바/모바일 메뉴 배지에서 이동)
 */
export function SettingsView() {
  const tx = useLabelText();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<SettingsTabKey>(
    isSettingsTab(tabParam) ? tabParam : "info"
  );
  useEffect(() => {
    if (isSettingsTab(tabParam)) setActiveTab(tabParam);
  }, [tabParam]);

  const { access } = useChurchStore();
  const { pendingCount: rawPending } = useAuth();
  const pendingCount = access.isAdmin && !access.isPreviewing ? rawPending : 0;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <PageTitle
        href="/settings"
        subtitle={tx("교회 법정 정보, 직인·증빙 서류, 목장·직분·사역팀·양육 과정 및 데이터 백업을 관리합니다.")}
      />

      {/* Top Horizontal Tabs */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 min-w-max">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const badge = tab.key === "users" ? pendingCount : 0;
            return (
              <button
                key={tab.key}
                type="button"
                data-leave-guard={active ? undefined : ""}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? "bg-white text-teal-800 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    active ? "text-teal-700" : "text-slate-400"
                  }`}
                />
                {tx(tab.label)}
                {badge > 0 && (
                  <span
                    aria-label={`승인 대기 ${badge}명`}
                    className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11.5px] font-bold leading-none text-white tabular-nums"
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === "info" && (
          <div className="space-y-5">
            <ChurchInfoTab />
            <ChurchOperationCards />
          </div>
        )}
        {activeTab === "seal" && <SealAndDocsTab />}
        {activeTab === "org" && <OrgAndProgramsTab />}
        {activeTab === "finance" && <FinanceItemsTab />}
        {activeTab === "users" && <UsersRolesTab />}
        {activeTab === "backup" && <BackupDataTab />}
      </div>
    </div>
  );
}
