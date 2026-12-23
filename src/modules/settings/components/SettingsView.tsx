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
  Smartphone,
} from "lucide-react";
import { MANAGED_INSTALL } from "@/lib/managed-install";
import { AutoUpdateCard } from "@/modules/setup/AutoUpdateCard";
import { ChurchInfoTab } from "./ChurchInfoTab";
import { SealAndDocsTab } from "./SealAndDocsTab";
import { OrgAndProgramsTab } from "./OrgAndProgramsTab";
import { FinanceItemsTab } from "./FinanceItemsTab";
import { BackupDataTab } from "./BackupDataTab";
import { UsersRolesTab } from "./UsersRolesTab";
import { YoramManagementTab } from "./YoramManagementTab";
import { PageTitle } from "@/components/PageTitle";
import { useChurchStore } from "@/lib/mock-store";
import { useAuth } from "@/modules/auth/AuthProvider";
import { MyPasswordCard } from "@/modules/auth/components/MyPasswordCard";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { useYoramNotifications } from "@/modules/yoram";

type SettingsTabKey =
  | "info"
  | "seal"
  | "org"
  | "finance"
  | "users"
  | "yoram"
  | "backup";

const SETTINGS_TABS: {
  key: SettingsTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  pastorOnly?: boolean;
}[] = [
  { key: "info", label: "교회 정보", icon: Building2 },
  { key: "seal", label: "직인 · 증빙 서류", icon: Stamp },
  { key: "org", label: "목장 · 직분 · 사역팀 · 과정", icon: Layers },
  { key: "finance", label: "재정 · 예산 설정", icon: Wallet },
  { key: "users", label: "사용자 · 권한", icon: ShieldCheck },
  { key: "yoram", label: "요람 앱 관리", icon: Smartphone, pastorOnly: true },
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
  const { totalPastorPending } = useYoramNotifications();
  const pendingCount = access.isAdmin && !access.isPreviewing ? rawPending : 0;
  const yoramPendingCount =
    access.isAdmin && !access.isPreviewing ? totalPastorPending : 0;

  const visibleTabs = SETTINGS_TABS.filter(
    (tab) => !tab.pastorOnly || access.isAdmin
  );

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <PageTitle
        href="/settings"
        subtitle={tx("교회 법정 정보, 직인·증빙 서류, 목장·직분·사역팀·양육 과정, 요람 앱 및 데이터 백업을 관리합니다.")}
      />

      {/* Top Horizontal Tabs */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 min-w-max">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const badge =
              tab.key === "users"
                ? pendingCount
                : tab.key === "yoram"
                ? yoramPendingCount
                : 0;
            const badgeLabel =
              tab.key === "users"
                ? `승인 대기 ${badge}명`
                : `요람 미처리 요청 ${badge}건`;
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
                    aria-label={badgeLabel}
                    className={`inline-flex min-w-[20px] h-5 items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold leading-none text-white tabular-nums ${
                      tab.key === "users" ? "bg-rose-500" : "bg-indigo-600"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {MANAGED_INSTALL && access.isAdmin && activeTab === "info" && <AutoUpdateCard />}

      {/* Active Tab Content */}
      <div>
        {activeTab === "info" && <ChurchInfoTab />}
        {activeTab === "seal" && <SealAndDocsTab />}
        {activeTab === "org" && <OrgAndProgramsTab />}
        {activeTab === "finance" && <FinanceItemsTab />}
        {activeTab === "users" && (
          <>
            <UsersRolesTab />
            <MyPasswordCard />
          </>
        )}
        {activeTab === "yoram" && <YoramManagementTab />}
        {activeTab === "backup" && <BackupDataTab />}
      </div>
    </div>
  );
}
