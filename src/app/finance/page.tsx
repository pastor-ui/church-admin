"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Wallet, Receipt, Plus } from "lucide-react";
import { OfferingInputTab } from "@/modules/offerings";
import { ExpenseRecordTab } from "@/modules/expenses";
import { FinanceMonthLockControls, FinanceOverviewTab } from "@/modules/finance";
import { PageTitle } from "@/components/PageTitle";

type FinanceInputTabKey = "income" | "expense";

const FINANCE_TABS: {
  key: FinanceInputTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "income", label: "수입 입력", icon: Wallet },
  { key: "expense", label: "지출 입력", icon: Receipt },
];

/**
 * 재정 관리
 *  - /finance               → 재정 통계 메인 (주통장 잔액·월별 추이·예산 대비·최근 주간 요약)
 *  - /finance?mode=income   → 수입 입력
 *  - /finance?mode=expense  → 지출 입력
 *  화면 모드는 주소(쿼리)에서만 정하므로, 사이드바 `재정 관리`·헤더 제목·브라우저 뒤로가기로 언제든 통계 메인으로 돌아옵니다.
 *  (예전 ?tab=income / ?tab=expense 주소도 그대로 동작)
 */
function parseMode(sp: URLSearchParams): FinanceInputTabKey | null {
  const v = sp.get("mode") ?? sp.get("tab");
  if (v === "expense" || v === "expenses") return "expense";
  if (v === "income" || v === "offerings") return "income";
  return null;
}

function FinancePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = parseMode(new URLSearchParams(searchParams.toString()));
  // 재정 관리 메인 주간 요약 모달 → `?mode=income|expense&date=YYYY-MM-DD` 기준 주일 자동 선택
  const rawDate = searchParams.get("date");
  const initialDate =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;

  const goMode = (next: FinanceInputTabKey) => router.push(`/finance?mode=${next}`);

  if (!mode) {
    return (
      <div className="w-full space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <PageTitle
            href="/finance"
            subtitle="주통장 운영 잔액과 올해 재정 흐름, 예산 대비 실적, 최근 주간 수입·지출을 한눈에 확인합니다."
          />
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() => goMode("income")}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-[44px] px-2 sm:px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[13px] sm:text-sm font-bold shadow-sm whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              수입 입력 바로가기
            </button>
            <button
              type="button"
              onClick={() => goMode("expense")}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-[44px] px-2 sm:px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[13px] sm:text-sm font-bold shadow-sm whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              지출 입력 바로가기
            </button>
          </div>
        </div>

        <FinanceOverviewTab
          onNavigateTab={(next) => goMode(next === "expenses" ? "expense" : "income")}
        />
      </div>
    );
  }

  const subtitle =
    mode === "income"
      ? "주일 헌금(성전·계좌)과 기타 수입(이자·회비 등)을 구분하여 빠르고 정확하게 기록합니다."
      : "주간 지출 연속 입력과 키워드 자동 분류로 교회 운영 지출을 깔끔하게 관리합니다.";

  return (
    <div className="w-full space-y-5">
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* 제목을 누르면 재정 관리 메인(통계)으로 */}
          <Link
            href="/finance"
            title="재정 관리 메인(통계)으로"
            className="min-w-0 rounded-xl hover:opacity-80 transition-opacity"
          >
            <PageTitle href="/finance" subtitle={subtitle} />
          </Link>

          {/* 헤더 우측: [월 잠금 상태] [변경 이력] [수입 입력 | 지출 입력] — 모바일은 자연스럽게 줄바꿈 */}
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <FinanceMonthLockControls />
            <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-300 shadow-2xs w-fit">
              {FINANCE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.key;
                const activeStyle =
                  tab.key === "expense"
                    ? "bg-rose-700 text-white shadow-sm"
                    : "bg-teal-700 text-white shadow-sm";

                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() =>
                      router.replace(`/finance?mode=${tab.key}`, { scroll: false })
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                      active
                        ? activeStyle
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        active
                          ? "text-white"
                          : tab.key === "income"
                          ? "text-teal-600"
                          : "text-rose-500"
                      }`}
                    />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full">
        {mode === "income" ? (
          <OfferingInputTab initialDate={initialDate} />
        ) : (
          <ExpenseRecordTab initialDate={initialDate} />
        )}
      </div>
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          재정 관리 화면을 불러오는 중입니다...
        </div>
      }
    >
      <FinancePageContent />
    </Suspense>
  );
}
