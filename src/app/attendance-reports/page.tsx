"use client";

import React, { Suspense, useEffect } from "react";
import { useRememberedState } from "@/lib/view-memory";
import { useSearchParams } from "next/navigation";
import { BarChart3, Printer, ClipboardCheck, Phone, CalendarCheck2 } from "lucide-react";
import { AttendanceAnalyticsTab, SundayAttendanceTab } from "@/modules/reports";
import { defaultSundayView, type SundayView } from "@/modules/reports/sunday-attendance";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import { PageTitle } from "@/components/PageTitle";
import {
  AllMembersRosterPanel,
  EmergencyDirectoryPanel,
} from "@/modules/members";
import { MemberNoteHostProvider } from "@/modules/members/components/MemberNoteHost";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";

type AttendanceReportTab = "analytics" | "sunday" | "print";
type PrintDocKind = "roster" | "directory";

function AttendanceReportsContent() {
  const tx = useLabelText();
  const { secondaryOn } = useServiceOptions();
  const { sundayMorningAttendance } = useChurchStore();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useRememberedState<AttendanceReportTab>(
    "attendance-reports:tab",
    "analytics"
  );
  const [printDoc, setPrintDoc] = useRememberedState<PrintDocKind>(
    "attendance-reports:printDoc",
    "roster"
  );
  // 주일 출석 현황 조건 — 고르기 전(null)에는 최근 기록이 있는 분기
  const [pickedSundayView, setSundayView] = useRememberedState<SundayView | null>(
    "attendance-reports:sundayView",
    null
  );
  const sundayView =
    pickedSundayView ?? defaultSundayView(sundayMorningAttendance, getTodayISO());
  const openSundayTab = (view?: SundayView) => {
    if (view) setSundayView(view);
    setActiveTab("sunday");
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const docParam = searchParams.get("doc");
    if (tabParam === "print") {
      setActiveTab("print");
    } else if (tabParam === "analytics") {
      setActiveTab("analytics");
    } else if (tabParam === "sunday") {
      setActiveTab("sunday");
    }
    if (docParam === "directory") {
      setPrintDoc("directory");
    } else if (docParam === "roster") {
      setPrintDoc("roster");
    }
  }, [searchParams, setActiveTab, setPrintDoc]);

  return (
    <div className="w-full space-y-5">
      {/* 상단 페이지 헤더 & 3단 탭 (인쇄 시 숨김) */}
      <div className="no-print space-y-4">
        <PageTitle
          href="/attendance-reports"
          subtitle={tx(secondaryOn ? "연간 주일 오전·오후 출석 추이 및 목장별·성도별 통계를 분석하고, 공동의회·제직회 명부와 목장별 연락망을 출력합니다." : "연간 주일 오전 출석 추이 및 목장별·성도별 통계를 분석하고, 공동의회·제직회 명부와 목장별 연락망을 출력합니다.")}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-300 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "analytics"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              출석 통계 분석
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("sunday")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "sunday"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              주일 출석 현황
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("print")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "print"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Printer className="w-4 h-4 shrink-0" />
              명단 · 연락망 출력
            </button>
          </div>

          {activeTab === "print" && (
            <div className="inline-flex p-1 rounded-xl bg-slate-200/80 border border-slate-300">
              <button
                type="button"
                onClick={() => setPrintDoc("roster")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  printDoc === "roster"
                    ? "bg-white text-teal-800 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ClipboardCheck className="w-4 h-4" />
                전교인 · 회의 출석 명부
              </button>
              <button
                type="button"
                onClick={() => setPrintDoc("directory")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  printDoc === "directory"
                    ? "bg-white text-teal-800 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Phone className="w-4 h-4" />
                {tx("목장별 연락망")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 활성 탭 본문 */}
      {activeTab === "analytics" ? (
        <AttendanceAnalyticsTab onOpenSundayTab={openSundayTab} />
      ) : activeTab === "sunday" ? (
        <SundayAttendanceTab view={sundayView} onChangeView={setSundayView} />
      ) : printDoc === "roster" ? (
        <AllMembersRosterPanel mode="page" />
      ) : (
        <EmergencyDirectoryPanel mode="page" />
      )}
    </div>
  );
}

export default function AttendanceReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          출석 통계·보고서 화면을 불러오는 중입니다...
        </div>
      }
    >
      {/* [목회노트 열기] → 페이지 이동 없이 이 화면 위에 목회 노트 패널 (심방 관리와 같은 방식) */}
      <MemberNoteHostProvider>
        <AttendanceReportsContent />
      </MemberNoteHostProvider>
    </Suspense>
  );
}
