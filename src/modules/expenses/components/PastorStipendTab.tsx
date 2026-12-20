"use client";

import React, { useMemo, useState } from "react";
import { Printer, Download, Info, BookOpen } from "lucide-react";
import { formatKRW, getTodayISO, useChurchStore } from "@/lib/mock-store";
import {
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_DATE_SELECT,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";

export function PastorStipendTab() {
  const { expenses, settings } = useChurchStore();
  const [selectedYear, setSelectedYear] = useState<number>(2026);

  // expenses already strictly excludes deletedExpenses (휴지통)
  const monthlyRows = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = `${selectedYear}-${String(m).padStart(2, "0")}`;
      const matched = expenses.filter(
        (e) =>
          e.date.startsWith(prefix) &&
          (e.taxType === "과세" || e.taxType === "비과세")
      );
      const taxable = matched
        .filter((e) => e.taxType === "과세")
        .reduce((s, e) => s + e.amount, 0);
      const nonTaxable = matched
        .filter((e) => e.taxType === "비과세")
        .reduce((s, e) => s + e.amount, 0);
      return {
        month: m,
        count: matched.length,
        taxable,
        nonTaxable,
        total: taxable + nonTaxable,
      };
    });
  }, [expenses, selectedYear]);

  const annualTaxable = monthlyRows.reduce((s, r) => s + r.taxable, 0);
  const annualNonTaxable = monthlyRows.reduce((s, r) => s + r.nonTaxable, 0);
  const annualTotal = annualTaxable + annualNonTaxable;
  const totalCount = monthlyRows.reduce((s, r) => s + r.count, 0);

  const handleExportCsv = () => {
    const header = "월,지급건수,사례비(과세),목회활동비(비과세),월 총 지급액";
    const lines = monthlyRows.map(
      (r) => `${r.month}월,${r.count},${r.taxable},${r.nonTaxable},${r.total}`
    );
    lines.push(
      `연간 합계,${totalCount},${annualTaxable},${annualNonTaxable},${annualTotal}`
    );
    const bom = "\uFEFF";
    const blob = new Blob([bom + [header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_홈택스종교인소득_사례비_${selectedYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* A4 Print-only Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <p className="text-xs text-slate-600">{settings.officialName}</p>
        <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
          {selectedYear}년 귀속 목회자 사례비 · 목회활동비 월별 지급 내역표
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          고유번호: {settings.registrationNumber} · 대표자:{" "}
          {settings.representativeName} {settings.representativeTitle} · 출력일:{" "}
          {getTodayISO()}
        </p>
      </div>

      {/* 상단 친절한 홈택스 종교인 소득 직접 작성 참고 안내 */}
      <div className="no-print rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
          <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            홈택스 종교인 소득(원천징수영수증 · 지급명세서) 직접 작성 제출 시
            참고 안내
          </span>
        </div>
        <div className="text-xs text-amber-900/90 space-y-1 leading-relaxed pl-6">
          <p>
            • <strong>사례비 (과세)</strong>: 홈택스 &lsquo;종교인소득
            지급명세서(원천징수영수증)&rsquo;의{" "}
            <strong>과세 대상 지급액</strong>에 월별 또는 연간 합계를 그대로
            기재합니다.
          </p>
          <p>
            • <strong>목회활동비 (비과세)</strong>: 종교단체 규약·의결에 따라
            지급된 종교활동비로서, 지급명세서 하단의{" "}
            <strong>종교활동비(비과세) 신고란</strong>에 연간 합계액을 별도
            기재해 제출합니다.
          </p>
          <p className="text-[13px] text-amber-800/80">
            * 지출 기록에서 &apos;목회자 사례비(과세)&apos;와
            &apos;목회활동비(비과세)&apos; 항목으로 입력된 정상 내역만 자동
            집계됩니다. (삭제 기록/휴지통 내역 자동 제외)
          </p>
        </div>
      </div>

      {/* Header & Controls */}
      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            목회자 사례비 · 목회활동비 연간 월별 집계표
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedYear}년 1월~12월 과세/비과세 지급 내역을 실시간 자동
            합산합니다
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full md:shrink-0">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className={`${UI_TOOLBAR_DATE_SELECT} bg-slate-50`}
          >
            {[2026, 2025, 2027].map((yr) => (
              <option key={yr} value={yr}>
                {yr}년 귀속
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className={`${UI_TOOLBAR_BTN} border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
          >
            <Printer className={UI_TOOLBAR_ICON} />
            합계표 인쇄
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white`}
          >
            <Download className={UI_TOOLBAR_ICON} />
            CSV 내보내기
          </button>
        </div>
      </div>

      {/* Annual 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 break-inside-avoid">
        <div className="bg-white rounded-2xl border border-amber-200/90 p-5 shadow-sm">
          <p className="text-xs font-semibold text-amber-800">
            연간 사례비 합계 (과세)
          </p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1.5">
            {formatKRW(annualTaxable)}
          </p>
          <p className="text-[13px] text-slate-500 mt-1">
            종교인 소득 과세 대상 지급액
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/90 p-5 shadow-sm">
          <p className="text-xs font-semibold text-emerald-800">
            연간 목회활동비 합계 (비과세)
          </p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1.5">
            {formatKRW(annualNonTaxable)}
          </p>
          <p className="text-[13px] text-slate-500 mt-1">
            종교활동비(비과세) 신고 참고액
          </p>
        </div>

        <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-300">
            {selectedYear}년 연간 총 지급액
          </p>
          <p className="text-2xl font-extrabold tabular-nums mt-1.5">
            {formatKRW(annualTotal)}
          </p>
          <p className="text-[13px] text-slate-400 mt-1">
            대상자: {settings.representativeName} {settings.representativeTitle}{" "}
            ({totalCount}건)
          </p>
        </div>
      </div>

      {/* 12-Month Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[560px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300 text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-5">귀속 월</th>
                <th className="py-3.5 px-4 text-center">지급 건수</th>
                <th className="py-3.5 px-4 text-right">사례비 (과세)</th>
                <th className="py-3.5 px-4 text-right">목회활동비 (비과세)</th>
                <th className="py-3.5 px-5 text-right">월 총 지급액</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {monthlyRows.map((row) => (
                <tr
                  key={row.month}
                  className={
                    row.total > 0
                      ? "bg-white hover:bg-slate-50/70"
                      : "bg-slate-50/40 text-slate-400"
                  }
                >
                  <td className="py-3 px-5 font-sans font-bold text-slate-800">
                    {selectedYear}년 {row.month}월
                  </td>
                  <td className="py-3 px-4 text-center font-sans text-xs">
                    {row.count > 0 ? `${row.count}건` : "-"}
                  </td>
                  <td className="py-3 px-4 text-right text-amber-800 font-semibold">
                    {row.taxable > 0 ? formatKRW(row.taxable) : "-"}
                  </td>
                  <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                    {row.nonTaxable > 0 ? formatKRW(row.nonTaxable) : "-"}
                  </td>
                  <td className="py-3 px-5 text-right font-bold text-slate-900">
                    {row.total > 0 ? formatKRW(row.total) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white tabular-nums font-bold">
                <td className="py-3.5 px-5 font-sans">
                  {selectedYear}년 연간 합계
                </td>
                <td className="py-3.5 px-4 text-center font-sans text-xs">
                  {totalCount}건
                </td>
                <td className="py-3.5 px-4 text-right text-amber-300">
                  {formatKRW(annualTaxable)}
                </td>
                <td className="py-3.5 px-4 text-right text-emerald-300">
                  {formatKRW(annualNonTaxable)}
                </td>
                <td className="py-3.5 px-5 text-right text-base">
                  {formatKRW(annualTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="no-print rounded-xl bg-slate-100/80 border border-slate-300 px-4 py-3 text-xs text-slate-600 flex items-start gap-2">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          홈택스 원천징수이행상황신고서(반기/매월) 및 종교인 소득 지급명세서(매년
          3월 10일 기한) 직접 신고 시 위 월별 과세/비과세 합계표를 그대로
          참고하실 수 있습니다.
        </span>
      </div>
    </div>
  );
}
