"use client";

import React, { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarRange,
  FileBarChart2,
  PieChart,
  Receipt,
  Wallet,
  X,
} from "lucide-react";
import { getChurchWeek, getFinanceWeekBasis, isInChurchWeek } from "@/lib/church-week";
import {
  formatDotDate,
  formatKRW,
  formatShortDate,
  getOfferingCategoryKind,
  isBuildingFundAccount,
  useChurchStore,
} from "@/lib/mock-store";
import { canAccessPath } from "@/modules/auth/permissions";
import { getYearBudget } from "@/modules/settings/year-budgets";
import {
  EXEC_BADGE,
  formatExecRate,
  getExecStatus,
} from "@/modules/reports/budget-exec";
import { getOfferingDonorLabel } from "@/modules/offerings/donor-label";
import { getExpenseSubItem } from "@/modules/expenses/memo";

/**
 * 재정 관리 메인(통계) 카드 행 클릭 시 여는 상세 모달 3종
 *  - 지출 대분류 상세 (지출 대분류별 집행 비중 · 예산 대비 실적 `지출 대분류별` 행)
 *  - 수입 항목 상세 (예산 대비 실적 `수입 항목별` 행)
 *  - 주간 수입·지출 요약 (최근 주간 수입·지출 요약 행)
 * 집계 기준은 재정 관리 메인과 같음: 주통장 운영분(건축기금 등 별도 적립 통장 제외).
 */

const RECENT_LIMIT = 30;

/** 공통 모달 틀 — ESC·바깥 클릭 닫기, PC는 사이드바를 피해 본문 기준 가운데(lg:left-64) */
export function DetailModalShell({
  title,
  subtitle,
  icon,
  iconTone,
  onClose,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconTone: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="no-print fixed inset-0 lg:left-64 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-3xl max-h-[90vh] sm:max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-300 overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconTone}`}
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 tabular-nums">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="shrink-0 w-9 h-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50/70 shrink-0 flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
  tone = "text-slate-900",
}: {
  label: string;
  value: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 min-w-0">
      <p className="text-[11px] font-semibold text-slate-500">{label}</p>
      <p className={`mt-0.5 text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap truncate ${tone}`}>
        {value}
      </p>
    </div>
  );
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h4 className="text-sm font-extrabold text-slate-800">{children}</h4>
      {aside && <span className="text-xs text-slate-500 tabular-nums">{aside}</span>}
    </div>
  );
}

function LinkButton({
  onClick,
  children,
  tone = "bg-slate-900 hover:bg-slate-800 text-white",
  icon,
}: {
  onClick: () => void;
  children: React.ReactNode;
  tone?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl text-[13px] font-bold whitespace-nowrap shadow-2xs transition-colors ${tone}`}
    >
      {icon}
      {children}
    </button>
  );
}

/** 주통장 운영분만 (건축기금 등 별도 적립 통장 제외) — 재정 관리 메인과 같은 기준 */
function useOperatingRecords() {
  const { offerings, expenses, settings } = useChurchStore();
  const buildingIds = useMemo(
    () =>
      new Set(
        settings.bankAccounts
          .filter((a) => isBuildingFundAccount(a))
          .map((a) => a.id)
      ),
    [settings.bankAccounts]
  );
  const opOfferings = useMemo(
    () => offerings.filter((o) => !buildingIds.has(o.accountId)),
    [offerings, buildingIds]
  );
  const opExpenses = useMemo(
    () => expenses.filter((e) => !buildingIds.has(e.accountId)),
    [expenses, buildingIds]
  );
  return { opOfferings, opExpenses, settings };
}

/** 권한이 있는 화면으로만 이동 (없으면 버튼 자체를 숨김) */
function useSafeNavigate() {
  const router = useRouter();
  const { access } = useChurchStore();
  const can = (href: string) =>
    !access.isLeaderOnly && canAccessPath(access.roles, href.split("?")[0]);
  return { can, go: (href: string) => router.push(href) };
}

export function buildLedgerSearchHref(params: {
  year: number;
  kind: "income" | "expense";
  group?: string;
  categoryId?: string;
}): string {
  const sp = new URLSearchParams({
    tab: "search",
    year: String(params.year),
    kind: params.kind,
  });
  if (params.group) sp.set("group", params.group);
  if (params.categoryId) sp.set("cat", params.categoryId);
  return `/finance-reports?${sp.toString()}`;
}

/* ─────────────────────────── 1) 지출 대분류 상세 ─────────────────────────── */

export function ExpenseGroupDetailModal({
  year,
  groupName,
  onClose,
}: {
  year: number;
  groupName: string;
  onClose: () => void;
}) {
  const { opExpenses, settings } = useOperatingRecords();
  const nav = useSafeNavigate();

  const data = useMemo(() => {
    const groupCats = settings.expenseCategories.filter(
      (c) => c.groupName === groupName
    );
    const rows = opExpenses
      .filter((e) => e.date.startsWith(`${year}-`) && e.groupName === groupName)
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : (b.createdAt || "").localeCompare(a.createdAt || "");
      });

    const subMap = new Map<
      string,
      { key: string; name: string; budget: number; actual: number; count: number; hidden: boolean; order: number }
    >();
    groupCats.forEach((c, idx) => {
      subMap.set(c.id, {
        key: c.id,
        name: c.name,
        budget: getYearBudget(settings, "expense", c, year),
        actual: 0,
        count: 0,
        hidden: Boolean(c.isHidden),
        order: idx,
      });
    });
    for (const e of rows) {
      let entry = subMap.get(e.categoryId);
      if (!entry) {
        // 분류 체계에 없는 옛 항목은 이름별로 묶어 표시
        const k = `name:${e.categoryName}`;
        entry = subMap.get(k);
        if (!entry) {
          entry = {
            key: k,
            name: e.categoryName || "(분류 없음)",
            budget: 0,
            actual: 0,
            count: 0,
            hidden: true,
            order: 9999,
          };
          subMap.set(k, entry);
        }
      }
      entry.actual += e.amount;
      entry.count += 1;
    }
    const subRows = Array.from(subMap.values())
      .filter((r) => r.budget > 0 || r.count > 0)
      .sort((a, b) => a.order - b.order);
    const budget = groupCats.reduce(
      (s, c) => s + getYearBudget(settings, "expense", c, year),
      0
    );
    const actual = rows.reduce((s, e) => s + e.amount, 0);
    const catNameMap = new Map(settings.expenseCategories.map((c) => [c.id, c.name]));
    return { rows, subRows, budget, actual, catNameMap };
  }, [opExpenses, settings, year, groupName]);

  const remain = data.budget - data.actual;
  const status = getExecStatus(data.actual, data.budget);
  const ledgerHref = buildLedgerSearchHref({ year, kind: "expense", group: groupName });

  return (
    <DetailModalShell
      title={`${groupName} 상세`}
      subtitle={`${year}년 지출 대분류 · 주통장 운영 지출 기준`}
      icon={<PieChart className="w-4 h-4" />}
      iconTone="bg-rose-50 text-rose-600"
      onClose={onClose}
      footer={
        nav.can(ledgerHref) ? (
          <LinkButton
            onClick={() => nav.go(ledgerHref)}
            icon={<ArrowRight className="w-4 h-4 order-last" />}
          >
            상세 내역 검색에서 전체 보기
          </LinkButton>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatBox label="연간 예산" value={data.budget > 0 ? formatKRW(data.budget) : "-"} />
        <StatBox label="누적 집행" value={formatKRW(data.actual)} tone="text-rose-700" />
        <StatBox
          label="잔액"
          value={data.budget > 0 ? formatKRW(remain) : "-"}
          tone={data.budget > 0 && remain < 0 ? "text-rose-600" : "text-slate-900"}
        />
        <StatBox
          label="집행률"
          value={
            data.budget > 0 ? (
              <span className="inline-flex items-center gap-1">
                {formatExecRate(data.actual, data.budget)}
                {status && (
                  <span className={`text-[11px] px-1.5 py-0.5 rounded-full border ${EXEC_BADGE[status].cls}`}>
                    {EXEC_BADGE[status].label}
                  </span>
                )}
              </span>
            ) : (
              "-"
            )
          }
        />
      </div>

      <div className="space-y-2">
        <SectionTitle aside={`${data.subRows.length}개 항목`}>중분류별 집행 내역</SectionTitle>
        {data.subRows.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">
            {year}년 예산·집행 내역이 없습니다.
          </p>
        ) : (
          <>
          {/* 모바일: 중분류별 2줄 카드 (1줄 이름·건수 / 2줄 예산·누적 실적) */}
          <ul className="sm:hidden rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs tabular-nums">
            {data.subRows.map((r) => (
              <li key={r.key} className="px-3 py-2 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 font-semibold text-slate-800 truncate">
                    {r.name}
                    {r.hidden && (
                      <span className="ml-1.5 text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        {r.key.startsWith("name:") ? "과거" : "숨김"}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-slate-500">
                    {r.count > 0 ? `${r.count}건` : "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 whitespace-nowrap">
                    예산 {r.budget > 0 ? formatKRW(r.budget) : "-"}
                  </span>
                  <span className="font-bold text-slate-900 whitespace-nowrap">
                    {r.actual > 0 ? formatKRW(r.actual) : "-"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
              <thead className="bg-slate-50">
                <tr>
                  <th className="py-2 px-3 whitespace-nowrap">중분류</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">예산</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">누적 실적</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">건수</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.subRows.map((r) => (
                  <tr key={r.key}>
                    <td className="py-2 px-3 font-semibold text-slate-800">
                      {r.name}
                      {r.hidden && (
                        <span className="ml-1.5 text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {r.key.startsWith("name:") ? "과거" : "숨김"}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500 whitespace-nowrap">
                      {r.budget > 0 ? formatKRW(r.budget) : "-"}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      {r.actual > 0 ? formatKRW(r.actual) : "-"}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 whitespace-nowrap">
                      {r.count > 0 ? `${r.count}건` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <SectionTitle
          aside={
            data.rows.length > RECENT_LIMIT
              ? `최근 ${RECENT_LIMIT}건 / 전체 ${data.rows.length}건`
              : `${data.rows.length}건`
          }
        >
          최근 지출 상세
        </SectionTitle>
        {data.rows.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">지출 내역이 없습니다.</p>
        ) : (
          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm tabular-nums">
            {data.rows.slice(0, RECENT_LIMIT).map((e) => (
              <li key={e.id} className="px-3 py-2 flex items-center gap-2.5">
                <span className="w-[68px] shrink-0 text-slate-500 whitespace-nowrap">
                  {formatDotDate(e.date).slice(2)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold text-slate-500 truncate">
                    {data.catNameMap.get(e.categoryId) ?? e.categoryName}
                  </span>
                  <span className="block font-medium text-slate-800 truncate">
                    {getExpenseSubItem(e) || <span className="text-slate-300">-</span>}
                  </span>
                </span>
                <span className="shrink-0 font-bold text-slate-900 whitespace-nowrap">
                  {formatKRW(e.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DetailModalShell>
  );
}

/* ─────────────────────────── 2) 수입 항목 상세 ─────────────────────────── */

export function IncomeCategoryDetailModal({
  year,
  categoryId,
  month,
  onClose,
}: {
  year: number;
  categoryId: string;
  /** 재정 관리 메인의 기준 월 (선택 월 실적) */
  month: number;
  onClose: () => void;
}) {
  const { opOfferings, settings } = useOperatingRecords();
  const nav = useSafeNavigate();

  const cat = settings.offeringCategories.find((c) => c.id === categoryId);
  const catName = cat?.name ?? "수입 항목";
  const isMisc = cat ? getOfferingCategoryKind(cat) === "non_donation" : false;

  const data = useMemo(() => {
    const rows = opOfferings
      .filter(
        (o) =>
          o.date.startsWith(`${year}-`) &&
          (o.categoryId === categoryId || (cat && o.categoryName === cat.name))
      )
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        return d !== 0 ? d : (b.createdAt || "").localeCompare(a.createdAt || "");
      });
    const monthly = Array.from({ length: 12 }, (_, i) => {
      const prefix = `${year}-${String(i + 1).padStart(2, "0")}`;
      const list = rows.filter((o) => o.date.startsWith(prefix));
      return {
        month: i + 1,
        amount: list.reduce((s, o) => s + o.amount, 0),
        count: list.length,
      };
    });
    const ytd = rows.reduce((s, o) => s + o.amount, 0);
    const budget = cat ? getYearBudget(settings, "offering", cat, year) : 0;
    return { rows, monthly, ytd, budget };
  }, [opOfferings, settings, year, categoryId, cat]);

  const monthActual = data.monthly[month - 1]?.amount ?? 0;
  const rate = data.budget > 0 ? Math.round((data.ytd / data.budget) * 1000) / 10 : 0;
  const ledgerHref = buildLedgerSearchHref({ year, kind: "income", categoryId });

  return (
    <DetailModalShell
      title={`${catName} 상세`}
      subtitle={`${year}년 ${isMisc ? "기타수입" : "수입(헌금)"} 항목 · 주통장 운영 수입 기준`}
      icon={<Wallet className="w-4 h-4" />}
      iconTone="bg-teal-50 text-teal-700"
      onClose={onClose}
      footer={
        nav.can(ledgerHref) ? (
          <LinkButton
            onClick={() => nav.go(ledgerHref)}
            icon={<ArrowRight className="w-4 h-4 order-last" />}
          >
            상세 내역 검색에서 전체 보기
          </LinkButton>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatBox label="연간 예산" value={data.budget > 0 ? formatKRW(data.budget) : "-"} />
        <StatBox label={`${month}월 실적`} value={formatKRW(monthActual)} />
        <StatBox label="연간 누적 실적" value={formatKRW(data.ytd)} tone="text-teal-800" />
        <StatBox label="집행률" value={data.budget > 0 ? `${rate}%` : "-"} tone="text-teal-700" />
      </div>

      <div className="space-y-2">
        <SectionTitle>월별 실적</SectionTitle>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {data.monthly.map((m) => (
            <div
              key={m.month}
              className={`rounded-lg border px-2 py-1.5 text-center tabular-nums ${
                m.month === month
                  ? "border-teal-300 bg-teal-50"
                  : m.amount > 0
                  ? "border-slate-200 bg-white"
                  : "border-slate-100 bg-slate-50/60"
              }`}
            >
              <p className={`text-[11px] font-bold ${m.month === month ? "text-teal-800" : "text-slate-500"}`}>
                {m.month}월
              </p>
              <p
                className={`text-xs font-extrabold whitespace-nowrap ${
                  m.amount > 0 ? "text-slate-900" : "text-slate-300"
                }`}
              >
                {m.amount > 0 ? formatKRW(m.amount).replace(/원$/, "") : "-"}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <SectionTitle
          aside={
            data.rows.length > RECENT_LIMIT
              ? `최근 ${RECENT_LIMIT}건 / 전체 ${data.rows.length}건`
              : `${data.rows.length}건`
          }
        >
          최근 수입 상세
        </SectionTitle>
        {data.rows.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">수입 내역이 없습니다.</p>
        ) : (
          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm tabular-nums">
            {data.rows.slice(0, RECENT_LIMIT).map((o) => {
              const who = isMisc
                ? o.memo || o.donorName || catName
                : getOfferingDonorLabel(o, settings.offeringCategories);
              // 배치: [날짜] [헌금자(외부인)] ─ 우측 [금액(우측 정렬)] [성전/계좌 고정 폭]
              return (
                <li key={o.id} className="px-3 py-2 flex items-center gap-2.5">
                  <span className="w-[68px] shrink-0 text-slate-500 whitespace-nowrap">
                    {formatDotDate(o.date).slice(2)}
                  </span>
                  <span className="min-w-0 flex-1 flex items-center gap-1.5">
                    <span className="min-w-0 font-medium text-slate-800 truncate">
                      {who || <span className="font-normal text-slate-300">-</span>}
                    </span>
                    {o.donorType === "external" && (
                      <span className="shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap">
                        외부인
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold text-slate-900 whitespace-nowrap tabular-nums text-right">
                    {formatKRW(o.amount)}
                  </span>
                  <span className="shrink-0 w-[42px] text-center text-[11px] font-semibold py-0.5 rounded bg-slate-100 text-slate-600 whitespace-nowrap">
                    {o.method}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DetailModalShell>
  );
}

/* ─────────────────────── 3) 주간 수입·지출 요약 ─────────────────────── */

export function WeeklyFlowDetailModal({
  sundayISO,
  onClose,
}: {
  sundayISO: string;
  onClose: () => void;
}) {
  const { opOfferings, opExpenses, settings } = useOperatingRecords();
  const nav = useSafeNavigate();
  const weekBasis = getFinanceWeekBasis(settings);
  const wk = useMemo(() => getChurchWeek(sundayISO, weekBasis), [sundayISO, weekBasis]);

  const data = useMemo(() => {
    const catMap = new Map(settings.offeringCategories.map((c) => [c.id, c]));
    const expCatMap = new Map(settings.expenseCategories.map((c) => [c.id, c]));
    const weekOff = opOfferings.filter((o) => isInChurchWeek(o.date, wk));
    const weekExp = opExpenses
      .filter((e) => isInChurchWeek(e.date, wk))
      .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);

    const incomeMap = new Map<string, { name: string; count: number; amount: number; order: number }>();
    for (const o of weekOff) {
      const cat = catMap.get(o.categoryId);
      const name = cat?.name || o.categoryName || "기타";
      const key = cat?.id ?? `name:${name}`;
      const order = cat ? settings.offeringCategories.indexOf(cat) : 9999;
      const cur = incomeMap.get(key) ?? { name, count: 0, amount: 0, order };
      cur.count += 1;
      cur.amount += o.amount;
      incomeMap.set(key, cur);
    }
    const incomeRows = Array.from(incomeMap.values()).sort((a, b) => a.order - b.order);
    const incomeTotal = weekOff.reduce((s, o) => s + o.amount, 0);
    const expenseTotal = weekExp.reduce((s, e) => s + e.amount, 0);
    return { incomeRows, weekExp, incomeTotal, expenseTotal, expCatMap, incomeCount: weekOff.length };
  }, [opOfferings, opExpenses, settings, wk]);

  const net = data.incomeTotal - data.expenseTotal;
  const incomeHref = `/finance?mode=income&date=${wk.sundayISO}`;
  const expenseHref = `/finance?mode=expense&date=${wk.sundayISO}`;
  const weeklyHref = `/finance-reports?tab=settlement&period=weekly&date=${wk.sundayISO}`;

  return (
    <DetailModalShell
      title={`${formatShortDate(wk.sundayISO)} (주일) 주간 요약`}
      subtitle={`${wk.shortRange} (${wk.daysLabel}) · 주통장 운영 수입·지출`}
      icon={<CalendarRange className="w-4 h-4" />}
      iconTone="bg-slate-100 text-slate-700"
      onClose={onClose}
      footer={
        <>
          {nav.can(incomeHref) && (
            <LinkButton
              onClick={() => nav.go(incomeHref)}
              tone="bg-teal-700 hover:bg-teal-800 text-white"
              icon={<Wallet className="w-4 h-4" />}
            >
              수입 입력 보기
            </LinkButton>
          )}
          {nav.can(expenseHref) && (
            <LinkButton
              onClick={() => nav.go(expenseHref)}
              tone="bg-rose-700 hover:bg-rose-800 text-white"
              icon={<Receipt className="w-4 h-4" />}
            >
              지출 입력 보기
            </LinkButton>
          )}
          {nav.can(weeklyHref) && (
            <LinkButton
              onClick={() => nav.go(weeklyHref)}
              icon={<FileBarChart2 className="w-4 h-4" />}
            >
              주간 주계표 보기
            </LinkButton>
          )}
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <StatBox label="수입 합계" value={formatKRW(data.incomeTotal)} tone="text-teal-800" />
        <StatBox label="지출 합계" value={formatKRW(data.expenseTotal)} />
        <StatBox
          label="수지 증감"
          value={`${net > 0 ? "+" : ""}${formatKRW(net)}`}
          tone={net >= 0 ? "text-teal-700" : "text-rose-600"}
        />
      </div>

      <div className="space-y-2">
        <SectionTitle aside={`${data.incomeCount}건`}>수입 항목별 소계</SectionTitle>
        {data.incomeRows.length === 0 ? (
          <p className="text-sm text-slate-400 py-3 text-center">이 주간 수입 내역이 없습니다.</p>
        ) : (
          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm tabular-nums">
            {data.incomeRows.map((r) => (
              <li key={r.name} className="px-3 py-2 flex items-center justify-between gap-2.5">
                <span className="min-w-0 font-semibold text-slate-800 truncate">{r.name}</span>
                <span className="shrink-0 flex items-baseline gap-2.5 whitespace-nowrap">
                  <span className="text-slate-500">{r.count}건</span>
                  <span className="font-bold text-slate-900">{formatKRW(r.amount)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <SectionTitle aside={`${data.weekExp.length}건`}>지출 내역</SectionTitle>
        {data.weekExp.length === 0 ? (
          <p className="text-sm text-slate-400 py-3 text-center">이 주간 지출 내역이 없습니다.</p>
        ) : (
          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs sm:text-sm tabular-nums">
            {data.weekExp.map((e) => {
              const cat = data.expCatMap.get(e.categoryId);
              return (
                <li key={e.id} className="px-3 py-2 flex items-center gap-2.5">
                  <span className="w-[52px] shrink-0 text-slate-500 whitespace-nowrap">
                    {formatShortDate(e.date)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold text-slate-500 truncate">
                      {(cat?.groupName ?? e.groupName) || "기타"} › {cat?.name ?? e.categoryName}
                    </span>
                    <span className="block font-medium text-slate-800 truncate">
                      {getExpenseSubItem(e) || <span className="text-slate-300">-</span>}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold text-slate-900 whitespace-nowrap">
                    {formatKRW(e.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DetailModalShell>
  );
}
