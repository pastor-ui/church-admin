"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileCheck2, Landmark } from "lucide-react";
import { DonationReceiptTab } from "@/modules/receipts";
import { PastorStipendTab } from "@/modules/expenses";
import { PageTitle } from "@/components/PageTitle";

type TaxReceiptsTabKey = "receipts" | "stipend";

const TABS: {
  key: TaxReceiptsTabKey;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "receipts",
    label: "기부금 영수증 · 홈택스 일괄발급",
    shortLabel: "기부금 영수증",
    icon: FileCheck2,
  },
  {
    key: "stipend",
    label: "홈택스 종교인 소득",
    shortLabel: "종교인 소득",
    icon: Landmark,
  },
];

function TaxReceiptsContent() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<TaxReceiptsTabKey>("receipts");

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "stipend") {
      setActiveTab("stipend");
    } else if (tabParam === "receipts") {
      setActiveTab("receipts");
    }
  }, [searchParams]);

  return (
    <div className="space-y-5">
      {/* 상단 페이지 헤더 & 2단 탭 (인쇄 시 숨김) */}
      <div className="no-print space-y-4">
        <PageTitle
          href="/tax-receipts"
          subtitle="종교단체(코드 41) 기부금 영수증 직인 PDF·이메일 발송 및 홈택스 전자기부금 일괄발급, 목회자 사례비 종교인 소득 집계를 처리합니다."
        />

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-300 shadow-2xs w-fit">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  active
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 활성 탭 본문 */}
      {activeTab === "receipts" ? <DonationReceiptTab /> : <PastorStipendTab />}
    </div>
  );
}

export default function TaxReceiptsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          기부금 영수증 화면을 불러오는 중입니다...
        </div>
      }
    >
      <TaxReceiptsContent />
    </Suspense>
  );
}
