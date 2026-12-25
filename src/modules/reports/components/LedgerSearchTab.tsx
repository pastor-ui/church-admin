"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Printer,
  Download,
  RotateCcw,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
} from "lucide-react";
import {
  formatDotDate,
  formatKRW,
  getOfferingCategoryKind,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { matchKoreanSearch } from "@/lib/korean-search";
import {
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_BTN_COMPACT,
  UI_TOOLBAR_ICON,
  UI_TOOLBAR_INPUT,
  UI_TOOLBAR_SELECT,
} from "@/lib/ui-tokens";
import { getOfferingDonorLabel } from "@/modules/offerings/donor-label";
import { getExpenseSubItem } from "@/modules/expenses/memo";
import {
  getBudgetSource,
  getBudgetYear,
} from "@/modules/settings/year-budgets";
import { buildLedgerBudget } from "../ledger-budget";
import { LedgerBudgetSummary } from "./LedgerBudgetSummary";

type PeriodPreset = "this_year" | "last_30d" | "last_year" | "custom";
type KindFilter = "all" | "income" | "expense";

interface UnifiedLedgerRow {
  id: string;
  date: string;
  kind: "income" | "expense";
  kindLabel: string;
  categoryKey: string; // e.g. "off:cat-tithe" or "exp:exp-cat-..."
  categoryPath: string; // e.g. "십일조" or "예배·사역비 > 성물구입비"
  groupName: string;
  categoryName: string;
  detailText: string;
  subText: string;
  amount: number;
  searchBlob: string;
}

export function LedgerSearchTab() {
  const { settings, offerings, expenses } = useChurchStore();

  const latestYear = useMemo(() => {
    const years: number[] = [];
    for (const o of offerings) {
      const y = Number(o.date.slice(0, 4));
      if (y) years.push(y);
    }
    for (const e of expenses) {
      const y = Number(e.date.slice(0, 4));
      if (y) years.push(y);
    }
    return years.length > 0 ? Math.max(...years) : new Date().getFullYear();
  }, [offerings, expenses]);

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("this_year");
  const [customStart, setCustomStart] = useState<string>(`${latestYear}-01-01`);
  const [customEnd, setCustomEnd] = useState<string>(`${latestYear}-12-31`);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [keyword, setKeyword] = useState<string>("");
  const [pickedBudgetYear, setPickedBudgetYear] = useState<number | null>(null);

  // 재정 관리 메인 상세 모달의 `상세 내역 검색에서 전체 보기` 연동:
  // ?year=YYYY&kind=income|expense&group=<지출 대분류>&cat=<수입 항목 ID>
  const searchParams = useSearchParams();
  const paramKey = searchParams.toString();
  useEffect(() => {
    const yearParam = Number(searchParams.get("year"));
    const kindParam = searchParams.get("kind");
    const groupParam = searchParams.get("group");
    const catParam = searchParams.get("cat");
    if (!yearParam && !kindParam) return;
    if (yearParam >= 2000 && yearParam <= 2100) {
      if (yearParam === latestYear) setPeriodPreset("this_year");
      else if (yearParam === latestYear - 1) setPeriodPreset("last_year");
      else {
        setPeriodPreset("custom");
        setCustomStart(`${yearParam}-01-01`);
        setCustomEnd(`${yearParam}-12-31`);
      }
    }
    if (kindParam === "income" || kindParam === "expense") {
      setKindFilter(kindParam);
      if (kindParam === "expense" && groupParam) {
        setCategoryFilter(`expgrp:${groupParam}`);
      } else if (kindParam === "income" && catParam) {
        setCategoryFilter(`off:${catParam}`);
      } else {
        setCategoryFilter("all");
      }
    }
    setKeyword("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramKey]);

  const activeRange = useMemo(() => {
    if (periodPreset === "this_year") {
      return {
        start: `${latestYear}-01-01`,
        end: `${latestYear}-12-31`,
        label: `올해 전체 (${latestYear}년)`,
      };
    }
    if (periodPreset === "last_year") {
      const prev = latestYear - 1;
      return {
        start: `${prev}-01-01`,
        end: `${prev}-12-31`,
        label: `작년 (${prev}년)`,
      };
    }
    if (periodPreset === "last_30d") {
      // 지난 한 달 = 오늘 포함 최근 30일
      const end = getTodayISO();
      const d = new Date(`${end}T00:00:00`);
      d.setDate(d.getDate() - 29);
      const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      return {
        start,
        end,
        label: `지난 한 달 (${formatDotDate(start)} ~ ${formatDotDate(end)})`,
      };
    }
    return {
      start: customStart || "2000-01-01",
      end: customEnd || "2099-12-31",
      label: `직접 지정 (${formatDotDate(customStart)} ~ ${formatDotDate(
        customEnd
      )})`,
    };
  }, [periodPreset, latestYear, customStart, customEnd]);

  // 지출 대분류 목록
  const expenseGroups = useMemo(() => {
    const map = new Map<string, { id: string; name: string }[]>();
    for (const c of settings.expenseCategories) {
      const list = map.get(c.groupName) ?? [];
      // 숨김 항목도 검색 분류에 남겨 과거 지출을 원래 이름으로 조회
      list.push({ id: c.id, name: c.isHidden ? `${c.name} (숨김)` : c.name });
      map.set(c.groupName, list);
    }
    return Array.from(map.entries()).map(([groupName, children]) => ({
      groupName,
      children,
    }));
  }, [settings.expenseCategories]);

  // 전체 통합 원장 (offerings + expenses — 휴지통 자동 제외)
  const allRows = useMemo<UnifiedLedgerRow[]>(() => {
    const expCatMap = new Map(
      settings.expenseCategories.map((c) => [c.id, c])
    );
    const offCatMap = new Map(
      settings.offeringCategories.map((c) => [c.id, c])
    );

    const rows: UnifiedLedgerRow[] = [];

    for (const o of offerings) {
      const cat = offCatMap.get(o.categoryId);
      const catName = cat?.name || o.categoryName || "(구) 기타헌금";
      const kind = getOfferingCategoryKind(
        cat ?? { id: o.categoryId, name: catName }
      );
      const isMisc = kind === "non_donation";
      const donorLabel = isMisc
        ? o.memo || o.donorName || catName
        : getOfferingDonorLabel(o, settings.offeringCategories);
      const subParts: string[] = [o.method];
      if (!isMisc && o.memo) subParts.push(o.memo);
      if (o.donorType === "external") subParts.push("외부인");

      rows.push({
        id: `off-${o.id}`,
        date: o.date,
        kind: "income",
        kindLabel: isMisc ? "기타수입" : "수입(헌금)",
        categoryKey: `off:${o.categoryId}`,
        categoryPath: isMisc ? `기타수입 > ${catName}` : `헌금 > ${catName}`,
        groupName: isMisc ? "기타수입" : "헌금",
        categoryName: catName,
        detailText: donorLabel,
        subText: subParts.filter(Boolean).join(" · "),
        amount: o.amount,
        searchBlob: `${catName} ${donorLabel} ${o.donorName || ""} ${
          o.bulletinName || ""
        } ${o.memo || ""} ${o.method}`,
      });
    }

    for (const e of expenses) {
      const cat = expCatMap.get(e.categoryId);
      const groupName = cat?.groupName || e.groupName || "기타 지출";
      const catName = cat?.name || e.categoryName || "(구) 기타지출";
      rows.push({
        id: `exp-${e.id}`,
        date: e.date,
        kind: "expense",
        kindLabel: "지출",
        categoryKey: `exp:${e.categoryId}`,
        categoryPath: `${groupName} > ${catName}`,
        groupName,
        categoryName: catName,
        detailText: getExpenseSubItem(e) || catName,
        subText: e.reportHighlight ? "결산 특이사항 표시" : "",
        amount: e.amount,
        searchBlob: `${groupName} ${catName} ${e.memo || ""}`,
      });
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    offerings,
    expenses,
    settings.offeringCategories,
    settings.expenseCategories,
  ]);

  const filteredRows = useMemo(() => {
    const q = keyword.trim();
    return allRows.filter((r) => {
      if (r.date < activeRange.start || r.date > activeRange.end) return false;
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      if (categoryFilter !== "all") {
        if (categoryFilter.startsWith("expgrp:")) {
          const gName = categoryFilter.slice("expgrp:".length);
          if (r.kind !== "expense" || r.groupName !== gName) return false;
        } else if (r.categoryKey !== categoryFilter) {
          return false;
        }
      }
      if (q) {
        return (
          r.searchBlob.toLowerCase().includes(q.toLowerCase()) ||
          matchKoreanSearch(r.searchBlob, q)
        );
      }
      return true;
    });
  }, [allRows, activeRange, kindFilter, categoryFilter, keyword]);

  const summary = useMemo(() => {
    let incomeTotal = 0;
    let incomeCount = 0;
    let expenseTotal = 0;
    let expenseCount = 0;
    for (const r of filteredRows) {
      if (r.kind === "income") {
        incomeTotal += r.amount;
        incomeCount += 1;
      } else {
        expenseTotal += r.amount;
        expenseCount += 1;
      }
    }
    const displayTotal =
      kindFilter === "income"
        ? incomeTotal
        : kindFilter === "expense"
        ? expenseTotal
        : incomeTotal - expenseTotal;
    return {
      count: filteredRows.length,
      incomeTotal,
      incomeCount,
      expenseTotal,
      expenseCount,
      displayTotal,
    };
  }, [filteredRows, kindFilter]);

  // 예산과 비교할 해: 고른 기간에 든 해. 기간이 두 해에 걸치면 내역이 있는 해 중에서 고름 (최근 해 먼저)
  const budgetYears = useMemo(() => {
    const startYear = Number(activeRange.start.slice(0, 4));
    if (startYear === Number(activeRange.end.slice(0, 4))) return [startYear];
    const years = new Set<number>();
    for (const r of allRows) {
      if (r.date >= activeRange.start && r.date <= activeRange.end) {
        years.add(Number(r.date.slice(0, 4)));
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [allRows, activeRange]);
  const budgetYear =
    pickedBudgetYear !== null && budgetYears.includes(pickedBudgetYear)
      ? pickedBudgetYear
      : budgetYears[0];

  const ledgerBudget = useMemo(
    () =>
      budgetYear === undefined
        ? null
        : buildLedgerBudget({
            settings,
            year: budgetYear,
            records: allRows,
            foundRecords: filteredRows,
            kindFilter,
            categoryFilter,
            hasKeyword: keyword.trim() !== "",
          }),
    [settings, budgetYear, allRows, filteredRows, kindFilter, categoryFilter, keyword]
  );

  const handleKindChange = (next: KindFilter) => {
    setKindFilter(next);
    setCategoryFilter("all");
  };

  const handleReset = () => {
    setPeriodPreset("this_year");
    setKindFilter("all");
    setCategoryFilter("all");
    setKeyword("");
  };

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [
      [
        `${settings.officialName} 재정 상세 내역 검색 (${activeRange.label}${
          keyword.trim() ? ` · 키워드: ${keyword.trim()}` : ""
        })`,
      ]
        .map(esc)
        .join(","),
      [
        "검색건수",
        `${summary.count}건`,
        "수입합계",
        summary.incomeTotal,
        "지출합계",
        summary.expenseTotal,
      ]
        .map(esc)
        .join(","),
      "",
      ["일자", "구분", "항목(대분류>중분류)", "상세 내용 / 헌금자", "비고", "금액"]
        .map(esc)
        .join(","),
    ];

    for (const r of filteredRows) {
      lines.push(
        [
          formatDotDate(r.date),
          r.kindLabel,
          r.categoryPath,
          r.detailText,
          r.subText,
          r.kind === "income" ? r.amount : -r.amount,
        ]
          .map(esc)
          .join(",")
      );
    }

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_상세내역검색_${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>

      {/* 인쇄 전용 제목 */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-2 mb-3">
        <p className="text-xs font-semibold text-slate-500">
          {settings.officialName} 재정 원장 조회
        </p>
        <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
          재정 상세 내역 검색 결과
        </h1>
        <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
          기간: {activeRange.label}
          {keyword.trim() ? ` · 검색어: "${keyword.trim()}"` : ""} · 출력일:{" "}
          {formatDotDate(getTodayISO())}
        </p>
      </div>

      {/* 상단 필터 바 (인쇄 시 숨김) */}
      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm px-4 py-3 space-y-2.5">
        {/* 1줄: 기간 선택 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-teal-700" />
              조회 기간
            </span>
            <div
              className={`${UI_SEGMENT_GROUP} max-md:grid max-md:grid-cols-2 max-md:h-auto max-md:w-full`}
            >
              {[
                { id: "this_year", label: `올해 전체 (${latestYear}년)` },
                { id: "last_30d", label: "지난 한 달" },
                { id: "last_year", label: `작년 (${latestYear - 1}년)` },
                { id: "custom", label: "직접 기간 지정" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodPreset(opt.id as PeriodPreset)}
                  className={`${UI_SEGMENT_ITEM} ${
                    periodPreset === opt.id
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {periodPreset === "custom" && (
              <div className="flex flex-wrap items-center gap-1.5 text-sm min-w-0">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className={`${UI_TOOLBAR_INPUT} tabular-nums font-semibold`}
                />
                <span className="text-slate-400">~</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className={`${UI_TOOLBAR_INPUT} tabular-nums font-semibold`}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className={`${UI_TOOLBAR_BTN} text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-300 bg-white`}
          >
            <RotateCcw className={UI_TOOLBAR_ICON} />
            필터 초기화
          </button>
        </div>

        {/* 2줄: 구분 + 분류 드롭다운 + 키워드 검색 (44px 통일) */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          {/* 구분 */}
          <div className={`${UI_SEGMENT_GROUP} w-full md:w-60`}>
            {(
              [
                { id: "all", label: "전체" },
                { id: "income", label: "수입" },
                { id: "expense", label: "지출" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleKindChange(opt.id)}
                className={`flex-1 ${UI_SEGMENT_ITEM} ${
                  kindFilter === opt.id
                    ? opt.id === "expense"
                      ? "bg-rose-600 text-white shadow-2xs"
                      : opt.id === "income"
                      ? "bg-teal-700 text-white shadow-2xs"
                      : "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* 분류 드롭다운 */}
          <div className="md:flex-[4] min-w-0">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={`${UI_TOOLBAR_SELECT} w-full`}
            >
              <option value="all">
                {kindFilter === "income"
                  ? "수입 항목 전체"
                  : kindFilter === "expense"
                  ? "지출 대분류 · 중분류 전체"
                  : "수입 · 지출 항목 전체"}
              </option>

              {(kindFilter === "all" || kindFilter === "income") && (
                <optgroup label="── 수입 (헌금 · 기타수입)">
                  {settings.offeringCategories.map((c) => (
                    <option key={c.id} value={`off:${c.id}`}>
                      [수입] {c.name}
                      {c.isHidden ? " (숨김)" : ""}
                    </option>
                  ))}
                </optgroup>
              )}

              {(kindFilter === "all" || kindFilter === "expense") &&
                expenseGroups.map((g) => (
                  <optgroup key={g.groupName} label={`── 지출: ${g.groupName}`}>
                    <option value={`expgrp:${g.groupName}`}>
                      [{g.groupName}] 대분류 전체
                    </option>
                    {g.children.map((c) => (
                      <option key={c.id} value={`exp:${c.id}`}>
                        └ {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </div>

          {/* 키워드 검색 */}
          <div className="md:flex-[5] min-w-0 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="항목명·내용·비고·헌금자 검색 (예: 성물구입비, 커피, 라면, 김민수)"
              className={`${UI_TOOLBAR_INPUT} w-full pl-10 pr-3.5`}
            />
          </div>
        </div>
      </div>

      {/* 검색 결과: 합계 줄 → 예산 대비 → 목록을 한 칸에 이어서 보여 줌 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
        {/* 합계 줄 + 인쇄/CSV */}
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm tabular-nums">
            <span className="font-bold text-slate-900">
              검색 결과{" "}
              <strong className="text-teal-800 text-base">
                {summary.count.toLocaleString("ko-KR")}건
              </strong>
            </span>

            {kindFilter === "all" ? (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-slate-700 font-semibold">
                  수입 합계{" "}
                  <strong className="text-teal-800 font-extrabold">
                    +{formatKRW(summary.incomeTotal)}
                  </strong>
                  <span className="text-xs text-slate-500 ml-1">
                    ({summary.incomeCount}건)
                  </span>
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-700 font-semibold">
                  지출 합계{" "}
                  <strong className="text-rose-800 font-extrabold">
                    -{formatKRW(summary.expenseTotal)}
                  </strong>
                  <span className="text-xs text-slate-500 ml-1">
                    ({summary.expenseCount}건)
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-300">|</span>
                <span className="font-bold text-slate-900">
                  총 합계{" "}
                  <strong
                    className={`text-base font-extrabold ${
                      kindFilter === "income" ? "text-teal-800" : "text-rose-800"
                    }`}
                  >
                    {formatKRW(summary.displayTotal)}
                  </strong>
                </span>
              </>
            )}
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 min-w-0 max-w-full md:shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className={`${UI_TOOLBAR_BTN_COMPACT} border border-slate-300 bg-white hover:bg-slate-50 text-slate-800`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              검색 결과 인쇄
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`${UI_TOOLBAR_BTN_COMPACT} bg-teal-700 hover:bg-teal-800 text-white`}
            >
              <Download className={UI_TOOLBAR_ICON} />
              CSV 내보내기
            </button>
          </div>
        </div>

        {/* 고른 항목의 예산 대비 상태 (인쇄에도 나옴) */}
        {ledgerBudget && (
          <LedgerBudgetSummary
            data={ledgerBudget}
            budgetNote={
              getBudgetSource(settings, ledgerBudget.year) === "carryover"
                ? ` (${ledgerBudget.year}년 예산을 아직 편성하지 않아 ${getBudgetYear(
                    settings
                  )}년 예산과 비교)`
                : ""
            }
            isPartialSearch={
              keyword.trim() !== "" ||
              activeRange.start > `${ledgerBudget.year}-01-01` ||
              activeRange.end < `${ledgerBudget.year}-12-31`
            }
            years={budgetYears}
            onYearChange={setPickedBudgetYear}
            onSelect={(filterKey) => {
              setCategoryFilter(filterKey);
              setKeyword("");
            }}
          />
        )}

        {/* 목록 */}
        {/* 모바일(md 미만): 거래별 카드 (1줄 일자·구분 + 금액 / 2줄 항목 / 3줄 상세 내용) */}
        <ul className="md:hidden print:hidden border-t border-slate-300 divide-y divide-slate-200 tabular-nums">
          {filteredRows.length === 0 ? (
            <li className="py-12 text-center text-sm text-slate-400">
              선택한 조건에 해당하는 거래 내역이 없습니다.
            </li>
          ) : (
            filteredRows.map((r) => (
              <li key={r.id} className="px-4 py-2.5 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                    {formatDotDate(r.date)}
                  </span>
                  {r.kind === "income" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap bg-teal-50 text-teal-800 border border-teal-200">
                      <ArrowDownLeft className="w-3 h-3" />
                      {r.kindLabel}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap bg-rose-50 text-rose-800 border border-rose-200">
                      <ArrowUpRight className="w-3 h-3" />
                      {r.kindLabel}
                    </span>
                  )}
                  <span
                    className={`ml-auto shrink-0 whitespace-nowrap font-extrabold text-sm ${
                      r.kind === "income" ? "text-teal-800" : "text-rose-800"
                    }`}
                  >
                    {r.kind === "income" ? "+" : "-"}
                    {formatKRW(r.amount)}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-700 break-keep">
                  {r.categoryPath}
                </p>
                <p className="text-sm text-slate-900 break-words">
                  <span className="font-semibold">{r.detailText}</span>
                  {r.subText && (
                    <span className="ml-1.5 text-xs text-slate-500">
                      ({r.subText})
                    </span>
                  )}
                </p>
              </li>
            ))
          )}
        </ul>

        <div className="hidden md:block print:block border-t border-slate-300 overflow-x-auto print:overflow-visible">
          <table className="w-full text-left border-collapse text-sm print:text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-xs text-slate-700">
                <th className="py-2 px-4 font-bold whitespace-nowrap w-28">
                  일자
                </th>
                <th className="py-2 px-3 font-bold whitespace-nowrap w-24">
                  구분
                </th>
                <th className="py-2 px-3 font-bold whitespace-nowrap">
                  항목 (대분류 &gt; 중분류)
                </th>
                <th className="py-2 px-3 font-bold">
                  상세 내용 / 헌금자 · 비고
                </th>
                <th className="py-2 px-4 text-right font-bold whitespace-nowrap w-32">
                  금액
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    선택한 조건에 해당하는 거래 내역이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-1.5 px-4 text-slate-600 whitespace-nowrap font-medium">
                      {formatDotDate(r.date)}
                    </td>
                    <td className="py-1.5 px-3 whitespace-nowrap">
                      {r.kind === "income" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          <ArrowDownLeft className="w-3 h-3" />
                          {r.kindLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
                          <ArrowUpRight className="w-3 h-3" />
                          {r.kindLabel}
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                      {r.categoryPath}
                    </td>
                    <td className="py-1.5 px-3 text-slate-900">
                      <span className="font-semibold">{r.detailText}</span>
                      {r.subText && (
                        <span className="ml-2 text-xs text-slate-500">
                          ({r.subText})
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-1.5 px-4 text-right font-extrabold whitespace-nowrap ${
                        r.kind === "income" ? "text-teal-800" : "text-rose-800"
                      }`}
                    >
                      {r.kind === "income" ? "+" : "-"}
                      {formatKRW(r.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
