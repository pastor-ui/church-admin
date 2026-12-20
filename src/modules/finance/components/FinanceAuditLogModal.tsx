"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { History, Loader2, RefreshCw, Search, X } from "lucide-react";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_AREA_LABELS,
  formatAuditRole,
  type FinanceAuditArea,
  type FinanceAuditChange,
  type FinanceAuditLog,
} from "@/modules/finance/audit";
import { isBudgetAudit } from "@/modules/settings/budget-protection";
import { addDaysISO, kstTodayISO } from "@/lib/church-week";
import { useLabelText } from "@/modules/settings/use-church-labels";

type AreaFilter = "all" | "budget" | FinanceAuditArea;

const BUDGET_BADGE = "bg-indigo-50 text-indigo-800 border-indigo-200";
/** 연간 예산 저장·잠금 기록은 서버 구분(수입·지출·월잠금) 대신 `예산`으로 표시 */
const areaLabel = (log: FinanceAuditLog) =>
  isBudgetAudit(log) ? "예산" : AUDIT_AREA_LABELS[log.area];
const areaBadge = (log: FinanceAuditLog) =>
  isBudgetAudit(log) ? BUDGET_BADGE : AREA_BADGE[log.area];

const AREA_BADGE: Record<FinanceAuditArea, string> = {
  income: "bg-teal-50 text-teal-800 border-teal-200",
  expense: "bg-rose-50 text-rose-800 border-rose-200",
  month_lock: "bg-amber-50 text-amber-900 border-amber-300",
  account: "bg-sky-50 text-sky-800 border-sky-200",
  receipt: "bg-violet-50 text-violet-800 border-violet-200",
};

function daysAgoISO(days: number): string {
  return addDaysISO(kstTodayISO(), -days);
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || "-";
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate()
  ).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

function ChangeLine({ c }: { c: FinanceAuditChange }) {
  return (
    <li className="text-[12px] leading-relaxed break-words">
      <span className="font-semibold text-slate-700">{c.label}</span>{" "}
      {c.before && (
        <span className="text-slate-500 line-through decoration-rose-400/70">
          {c.before}
        </span>
      )}
      {c.before && c.after && <span className="text-slate-400"> → </span>}
      {c.after && <span className="font-bold text-slate-900">{c.after}</span>}
    </li>
  );
}

function LogBody({ log }: { log: FinanceAuditLog }) {
  const showChanges =
    log.action === "update" ||
    log.action === "lock" ||
    log.action === "unlock" ||
    log.area === "account" ||
    log.area === "receipt";
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-[13px] font-semibold text-slate-900 break-words">
        {log.summary}
      </p>
      {showChanges && log.changes.length > 0 && (
        <ul className="space-y-0.5">
          {log.changes.map((c, i) => (
            <ChangeLine key={`${c.field}-${i}`} c={c} />
          ))}
        </ul>
      )}
      {log.note && <p className="text-[11px] text-slate-500 break-words">{log.note}</p>}
    </div>
  );
}

/**
 * 재정 변경 이력 (감사 로그) — 기간·구분별로 누가 언제 어떤 숫자를 고쳤는지 열람 (읽기 전용)
 */
export function FinanceAuditLogModal({ onClose }: { onClose: () => void }) {
  const tx = useLabelText();
  const { fetchFinanceAuditLogs, dataMode } = useChurchStore();
  const [from, setFrom] = useState(daysAgoISO(30));
  const [to, setTo] = useState(getTodayISO());
  const [area, setArea] = useState<AreaFilter>("all");
  const [keyword, setKeyword] = useState("");
  const [logs, setLogs] = useState<FinanceAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchFinanceAuditLogs({ from, to });
    setLogs(res.logs);
    if (!res.ok) setError(res.message ?? "변경 이력을 불러오지 못했습니다.");
    setLoading(false);
  }, [fetchFinanceAuditLogs, from, to]);

  useEffect(() => {
    void load();
    // 기간 변경 시 다시 조회
  }, [load]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return logs.filter((l) => {
      if (area === "budget" && !isBudgetAudit(l)) return false;
      if (area !== "all" && area !== "budget" && (l.area !== area || isBudgetAudit(l))) {
        return false;
      }
      if (!kw) return true;
      const hay = [
        l.summary,
        l.actorName,
        l.actorEmail ?? "",
        l.note ?? "",
        ...l.changes.map((c) => `${c.label} ${c.before} ${c.after}`),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(kw);
    });
  }, [logs, area, keyword]);

  return (
    <div className="fixed inset-0 lg:left-64 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-5xl rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <History className="w-5 h-5 text-teal-700 shrink-0" />
              재정 변경 이력
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              수입·지출 추가·수정·삭제·복구, 연간 예산 변경, 월별 확인 잠금이 자동 기록됩니다.
              {dataMode === "cloud"
                ? " 기록은 서버에 추가만 가능하며 누구도 수정·삭제할 수 없습니다."
                : " (로컬 모드: 이 브라우저에 보관)"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 필터 */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 grid grid-cols-2 md:flex md:flex-wrap md:items-end gap-2.5">
          <label className="text-[11px] font-bold text-slate-600 space-y-1">
            <span className="block">시작일</span>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full md:w-40 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600 space-y-1">
            <span className="block">종료일</span>
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="w-full md:w-40 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600 space-y-1">
            <span className="block">구분</span>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value as AreaFilter)}
              className="w-full md:w-32 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="all">전체</option>
              <option value="income">수입</option>
              <option value="expense">지출</option>
              <option value="budget">예산</option>
              <option value="month_lock">월잠금</option>
              <option value="account">통장</option>
              <option value="receipt">영수증</option>
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600 space-y-1">
            <span className="block">검색 (작업자·헌금자·내용)</span>
            <span className="relative block">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="예: 김민수, 50,000"
                className="w-full md:w-56 rounded-lg border border-slate-300 bg-white pl-7 pr-2 py-1.5 text-xs font-semibold text-slate-800"
              />
            </span>
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="col-span-2 md:col-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            조회
          </button>
          <span className="col-span-2 md:col-auto md:ml-auto text-xs font-semibold text-slate-500 tabular-nums self-center">
            {filtered.length}건
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && (
            <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 break-words">
              {error}
            </div>
          )}
          {!loading && filtered.length === 0 && !error && (
            <p className="py-12 text-center text-sm text-slate-400">
              선택한 기간에 기록된 변경 이력이 없습니다.
            </p>
          )}

          {/* PC: 표 */}
          {filtered.length > 0 && (
            <table className="hidden md:table w-full text-sm">
              <thead className="sticky top-0 bg-white shadow-[0_1px_0_0_rgb(226_232_240)]">
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-2 pl-5 pr-3 font-semibold w-36">일시</th>
                  <th className="py-2 pr-3 font-semibold w-44">작업자</th>
                  <th className="py-2 pr-3 font-semibold w-28">구분 · 동작</th>
                  <th className="py-2 pr-5 font-semibold">대상 · 변경 전 → 변경 후</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="py-2.5 pl-5 pr-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.at)}
                      {log.pending && (
                        <span className="block mt-0.5 text-[10px] font-bold text-amber-700">
                          서버 전송 대기
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      <p className="font-bold text-slate-900 break-words">
                        {log.actorName || "-"}
                      </p>
                      <p className="text-slate-500 break-all">
                        {tx(formatAuditRole(log.actorRole))}
                        {log.actorEmail ? ` · ${log.actorEmail}` : ""}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded-md border text-[11px] font-bold ${areaBadge(log)}`}
                      >
                        {areaLabel(log)}
                      </span>
                      <p className="text-xs font-semibold text-slate-700 mt-1">
                        {AUDIT_ACTION_LABELS[log.action]}
                      </p>
                    </td>
                    <td className="py-2.5 pr-5">
                      <LogBody log={log} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* 모바일: 카드 */}
          {filtered.length > 0 && (
            <ul className="md:hidden divide-y divide-slate-100">
              {filtered.map((log) => (
                <li key={log.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex px-1.5 py-0.5 rounded-md border text-[11px] font-bold ${areaBadge(log)}`}
                    >
                      {areaLabel(log)}
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      {AUDIT_ACTION_LABELS[log.action]}
                    </span>
                    <span className="ml-auto text-[11px] text-slate-500 tabular-nums">
                      {formatDateTime(log.at)}
                    </span>
                  </div>
                  <LogBody log={log} />
                  <p className="text-[11px] text-slate-500 break-all">
                    {log.actorName} ·{" "}
                    {tx(formatAuditRole(log.actorRole))}
                    {log.actorEmail ? ` · ${log.actorEmail}` : ""}
                    {log.pending && (
                      <span className="ml-1 font-bold text-amber-700">· 서버 전송 대기</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
