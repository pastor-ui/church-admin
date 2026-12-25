"use client";

import React, { useMemo, useState } from "react";
import {
  formatDateWithWeekday,
  formatDotDate,
  formatKoreanDate,
  formatKRW,
  formatShortDate,
  getOperatingBalanceInfo,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { addDaysISO } from "@/lib/church-week";
import { buildDailyLedger } from "../daily-ledger";

const fmtNum = (n: number) => Math.round(n).toLocaleString("ko-KR");
const fmtOrDash = (n: number) => (n === 0 ? "-" : fmtNum(n));

const SIGN_COLUMNS = ["담당", "재정부장", "담임목사"];

const TH =
  "border-b border-slate-300 print:border print:border-slate-400 py-2 px-3 print:py-1 print:px-1.5 font-bold whitespace-nowrap";
const TD =
  "border-b border-slate-200 print:border print:border-slate-300 py-2 px-3 print:py-0.5 print:px-1.5";
const TF =
  "border-t-2 border-slate-300 print:border print:border-slate-400 py-2.5 px-3 print:py-1 print:px-1.5";
const CARD =
  "bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden print:rounded-none print:border-0 print:shadow-none print:overflow-visible";
const CARD_TITLE =
  "px-4 py-3 border-b border-slate-300 bg-slate-50/80 text-sm sm:text-base font-bold text-slate-900 print:border-0 print:bg-transparent print:px-0 print:pt-0 print:pb-1 print:text-xs";
const TABLE =
  "w-full border-collapse text-[14px] print:text-[10px] tabular-nums";

/**
 * 일계표 — 하루치 수입·지출을 A4 세로 1장으로 (화면과 인쇄가 같은 내용)
 * 계산은 daily-ledger.ts, 날짜 선택과 인쇄 단추는 SettlementReportTab 상단 카드에 있음
 */
export function DailyFinanceReportSheet({ date }: { date: string }) {
  const { settings, offerings, expenses } = useChurchStore();
  const [note, setNote] = useState("");

  const { primaryAccount, buildingFundAccount } = useMemo(
    () =>
      getOperatingBalanceInfo(
        settings.bankAccounts,
        offerings,
        expenses,
        settings.yearlyOpeningBalances
      ),
    [settings.bankAccounts, settings.yearlyOpeningBalances, offerings, expenses]
  );

  const ledger = useMemo(
    () =>
      buildDailyLedger({
        dateISO: date,
        offerings,
        expenses,
        offeringCategories: settings.offeringCategories,
        expenseCategories: settings.expenseCategories,
        initialBalance: primaryAccount?.account.initialBalance ?? 0,
        yearlyOpeningBalances: settings.yearlyOpeningBalances,
        buildingFundAccountId: buildingFundAccount?.account.id,
      }),
    [
      date,
      offerings,
      expenses,
      settings.offeringCategories,
      settings.expenseCategories,
      settings.yearlyOpeningBalances,
      primaryAccount,
      buildingFundAccount,
    ]
  );

  const boxes = [
    {
      label: "전일 이월금",
      value: formatKRW(ledger.openingBalance),
      sub: `${formatShortDate(addDaysISO(date, -1))} 마감 잔액`,
      cls: "bg-slate-50 border-slate-300 text-slate-900",
    },
    {
      label: "+ 금일 수입",
      value: formatKRW(ledger.income),
      sub: `성전 ${fmtNum(ledger.sanctuaryTotal)} · 계좌 ${fmtNum(ledger.accountTotal)}`,
      cls: "bg-emerald-50/60 border-emerald-200 text-emerald-900",
    },
    {
      label: "- 금일 지출",
      value: formatKRW(ledger.expense),
      sub: `${ledger.expenseRows.length}건`,
      cls: "bg-rose-50/60 border-rose-200 text-rose-900",
    },
    {
      label: "= 금일 잔액",
      value: formatKRW(ledger.closingBalance),
      sub: `${primaryAccount?.account.name ?? "주통장"} 기준`,
      cls: "bg-slate-900 border-slate-900 text-white",
    },
  ];

  return (
    <article className="space-y-5 print:space-y-3 print:bg-white print:px-px text-slate-900">
      <style>{`@media print { @page { size: A4 portrait; margin: 10mm; } }`}</style>

      {/* 인쇄 머리글: 교회 이름 · 제목 · 결재란 */}
      <div className="hidden print:flex items-end justify-between gap-3 border-b-2 border-slate-900 pb-2.5">
        <div>
          <p className="text-[11px] font-semibold text-slate-600">
            {settings.officialName || settings.shortName} 재정부
          </p>
          <h1 className="text-xl font-extrabold mt-0.5">
            일계표 ({formatKoreanDate(date)})
          </h1>
          <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
            기준일: {formatDateWithWeekday(date)} · 작성일: {formatDotDate(getTodayISO())} · 단위: 원
          </p>
        </div>
        <table className="border-collapse border border-slate-600 text-[10.5px] text-center shrink-0">
          <tbody>
            <tr className="bg-slate-100">
              {SIGN_COLUMNS.map((name) => (
                <td
                  key={name}
                  className="border border-slate-600 px-3 py-1 font-bold whitespace-nowrap min-w-[72px]"
                >
                  {name}
                </td>
              ))}
            </tr>
            <tr>
              {SIGN_COLUMNS.map((name) => (
                <td key={name} className="border border-slate-600 h-9" />
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* 전일 이월금 + 수입 - 지출 = 금일 잔액 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-3 print:gap-2">
        {boxes.map((b) => (
          <div key={b.label} className={`rounded-xl print:rounded border p-3.5 print:p-2 ${b.cls}`}>
            <p className="text-[13px] print:text-[10px] font-semibold opacity-80">{b.label}</p>
            <p className="text-lg sm:text-xl print:text-sm font-extrabold tabular-nums mt-1 print:mt-0.5">
              {b.value}
            </p>
            <p className="text-[12px] print:text-[9px] opacity-70 mt-0.5 tabular-nums">{b.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 print:grid-cols-2 gap-5 print:gap-3 items-start">
        <section className={CARD}>
          <h2 className={CARD_TITLE}>1. 수입 ({ledger.incomeCount}건)</h2>
          <table className={TABLE}>
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs print:text-[10px]">
                <th className={`${TH} text-left`}>항목</th>
                <th className={`${TH} text-right`}>성전</th>
                <th className={`${TH} text-right`}>계좌</th>
                <th className={`${TH} text-right`}>합계</th>
              </tr>
            </thead>
            <tbody>
              {ledger.incomeRows.length === 0 && (
                <tr>
                  <td colSpan={4} className={`${TD} text-center text-slate-400`}>
                    이 날짜로 입력된 수입이 없습니다.
                  </td>
                </tr>
              )}
              {ledger.incomeRows.map((r) => (
                <tr key={r.id}>
                  <td className={`${TD} font-semibold`}>
                    {r.name} <span className="font-normal text-slate-500 whitespace-nowrap">({r.count}건)</span>
                  </td>
                  <td className={`${TD} text-right whitespace-nowrap`}>{fmtOrDash(r.sanctuary)}</td>
                  <td className={`${TD} text-right whitespace-nowrap`}>{fmtOrDash(r.account)}</td>
                  <td className={`${TD} text-right whitespace-nowrap font-bold`}>{fmtNum(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-teal-50 font-extrabold">
                <td className={TF}>수입 합계</td>
                <td className={`${TF} text-right whitespace-nowrap`}>{fmtNum(ledger.sanctuaryTotal)}</td>
                <td className={`${TF} text-right whitespace-nowrap`}>{fmtNum(ledger.accountTotal)}</td>
                <td className={`${TF} text-right whitespace-nowrap`}>{fmtNum(ledger.income)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className={CARD}>
          <h2 className={CARD_TITLE}>2. 지출 ({ledger.expenseRows.length}건)</h2>
          <table className={TABLE}>
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs print:text-[10px]">
                <th className={`${TH} text-left`}>항목 · 내용</th>
                <th className={`${TH} text-right`}>금액</th>
              </tr>
            </thead>
            <tbody>
              {ledger.expenseRows.length === 0 && (
                <tr>
                  <td colSpan={2} className={`${TD} text-center text-slate-400`}>
                    이 날짜로 입력된 지출이 없습니다.
                  </td>
                </tr>
              )}
              {ledger.expenseRows.map((r) => (
                <tr key={r.id}>
                  <td className={TD}>
                    <strong>{r.categoryName}</strong>
                    {r.detail && ` · ${r.detail}`}
                  </td>
                  <td className={`${TD} text-right whitespace-nowrap font-bold`}>{fmtNum(r.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-rose-50 font-extrabold">
                <td className={TF}>지출 합계</td>
                <td className={`${TF} text-right whitespace-nowrap`}>{fmtNum(ledger.expense)}</td>
              </tr>
            </tfoot>
          </table>
          {ledger.expenseRows.length === 0 && (
            <p className="no-print px-4 py-2.5 text-xs text-slate-500">
              지출은 날짜를 바꾸지 않으면 주일 날짜로 저장됩니다. 이날 쓴 지출은 지출 입력에서 날짜를{" "}
              {formatShortDate(date)}로 바꿔 주세요.
            </p>
          )}
        </section>
      </div>

      <section className={CARD}>
        <h2 className={CARD_TITLE}>3. 비고</h2>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          aria-label="일계표 비고"
          placeholder="인쇄할 때 아래에 함께 남길 말이 있으면 적으세요. 저장되지는 않습니다."
          className="no-print block w-full px-4 py-3 text-sm placeholder:text-slate-400 focus:outline-none focus:bg-teal-50/30 resize-none"
        />
        <p className="hidden print:block text-[10.5px] whitespace-pre-wrap">
          {note.trim() || "특이사항 없음"}
        </p>
      </section>
    </article>
  );
}
