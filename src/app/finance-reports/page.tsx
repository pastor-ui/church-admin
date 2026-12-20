"use client";

import React, { Suspense, useEffect } from "react";
import { useRememberedState } from "@/lib/view-memory";
import { useRouter, useSearchParams } from "next/navigation";
import { FileBarChart2, Presentation, Search } from "lucide-react";
import { SettlementReportTab, LedgerSearchTab, MeetingSheetTab } from "@/modules/reports";
import { PageTitle } from "@/components/PageTitle";

type FinanceReportsTabKey = "settlement" | "meeting" | "search";

const TABS: {
  key: FinanceReportsTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "settlement", label: "결산 · 예산 보고서", icon: FileBarChart2 },
  { key: "meeting", label: "회의용 양식", icon: Presentation },
  { key: "search", label: "상세 내역 검색", icon: Search },
];

/**
 * 재정 보고서 — 결산 · 예산 보고서가 기본, 회의용 양식(공동의회 예산안·제직회 전반기 결산)과
 * 상세 내역 검색은 헤더 우측 스위치로 전환.
 * (재정 통계 현황은 `재정 관리` 메인으로 이동 · 예전 ?tab=overview 주소는 /finance 로 보냄)
 */
function FinanceReportsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [rememberedTab, setActiveTab] = useRememberedState<string>(
    "finance-reports:tab",
    "settlement"
  );
  const activeTab: FinanceReportsTabKey =
    rememberedTab === "search" || rememberedTab === "meeting"
      ? rememberedTab
      : "settlement";

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "overview") {
      router.replace("/finance");
    } else if (tabParam === "settlement" || searchParams.get("period")) {
      setActiveTab("settlement");
    } else if (tabParam === "search" || tabParam === "meeting") {
      setActiveTab(tabParam);
    }
  }, [searchParams, setActiveTab, router]);

  return (
    <div className="w-full space-y-5">
      {/* 상단 헤더 + 우측 컴팩트 전환 스위치 (인쇄 시 숨김) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <PageTitle
          href="/finance-reports"
          subtitle="주간 결산(주계표)과 월·분기·반기·연간 결산 보고서, 예산 대비 실적과 차기 예산안을 작성합니다."
        />
        <div
          role="tablist"
          className="inline-flex max-sm:flex shrink-0 max-w-full p-1 rounded-xl bg-slate-100 border border-slate-300 w-fit max-sm:w-full"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs sm:text-[13px] font-bold whitespace-nowrap transition-all max-sm:flex-auto max-sm:px-1 max-sm:text-[12px] ${
                  active
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 max-sm:hidden ${active ? "text-teal-700" : ""}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "settlement" && <SettlementReportTab />}
      {activeTab === "meeting" && <MeetingSheetTab />}
      {activeTab === "search" && <LedgerSearchTab />}
    </div>
  );
}

export default function FinanceReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          재정 보고서 화면을 불러오는 중입니다...
        </div>
      }
    >
      <FinanceReportsContent />
    </Suspense>
  );
}
