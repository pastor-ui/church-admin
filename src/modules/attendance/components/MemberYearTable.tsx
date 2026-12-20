"use client";

import React from "react";
import { formatShortDate } from "@/lib/mock-store";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { tallyMember, weekSlotOf, type AttendanceDay } from "../attendance-days";

type DayState = "both" | "morning" | "afternoon" | "absent";

const STATE_STYLE: Record<DayState, string> = {
  both: "bg-cyan-700 border-cyan-800 text-white",
  morning: "bg-sky-100 border-sky-300 text-sky-900",
  afternoon: "bg-orange-100 border-orange-300 text-orange-900",
  absent: "bg-slate-100 border-slate-200 text-slate-500",
};

/** 좁은 칸용 짧은 예배 이름: 오후예배 → 오후 · 주일 2부 예배 → 2부 (전체 이름은 색 안내·소계에 표시) */
function shortServiceName(name: string): string {
  return name.replace(/^주일\s*/, "").replace(/\s*예배$/, "") || name;
}

function stateOf(day: AttendanceDay, memberId: string): DayState {
  const m = day.morning.has(memberId);
  const a = day.afternoon.has(memberId);
  return m && a ? "both" : m ? "morning" : a ? "afternoon" : "absent";
}

function DayStamp({
  day,
  memberId,
  print,
}: {
  day: AttendanceDay;
  memberId: string;
  print: boolean;
}) {
  const tx = useLabelText();
  const state = stateOf(day, memberId);
  return (
    <div
      className={`w-full min-w-0 rounded-md border flex flex-col items-center justify-center leading-tight tabular-nums ${STATE_STYLE[state]} ${
        print ? "h-[13.4mm]" : "h-10 sm:h-9 px-0.5"
      }`}
    >
      <span className={`font-semibold ${print ? "text-[8.5pt]" : "text-[11px]"}`}>
        {formatShortDate(day.date)}
      </span>
      <span
        className={`max-w-full flex items-center justify-center gap-x-[3px] font-extrabold ${
          print
            ? "text-[9pt]"
            : "flex-col sm:flex-row text-[10px] leading-[11px] sm:text-[12px] sm:leading-tight"
        }`}
      >
        {state === "absent" && <span aria-label="결석">×</span>}
        {(state === "both" || state === "morning") && <span className="shrink-0">오전</span>}
        {state === "both" && <span className={print ? "" : "hidden sm:inline"}>·</span>}
        {(state === "both" || state === "afternoon") && (
          <span className="min-w-0 max-w-full truncate" title={tx("오후")}>
            {shortServiceName(tx("오후"))}
          </span>
        )}
      </span>
    </div>
  );
}

interface MemberYearTableProps {
  memberId: string;
  days: AttendanceDay[];
  secondaryOn: boolean;
  /** A4 인쇄용 고정 크기 */
  print?: boolean;
}

/** 12개월 × 5주 개인 연간 출석표 (6월 아래 상반기 소계 · 12월 아래 하반기 소계와 연간 합계) */
export function MemberYearTable({
  memberId,
  days,
  secondaryOn,
  print = false,
}: MemberYearTableProps) {
  const tx = useLabelText();
  const cellPad = print ? "p-[0.8mm]" : "p-0.5";
  const line = print ? "border-slate-400" : "border-slate-200";

  const renderSummary = (label: string, range: AttendanceDay[], strong = false) => {
    const t = tallyMember(range, memberId);
    return (
      <tr key={label}>
        <td colSpan={7} className={`border ${line} p-0`}>
          <div
            className={`flex flex-wrap items-center justify-between gap-x-3 font-bold tabular-nums ${
              strong ? "bg-slate-800 text-white" : "bg-slate-200/70 text-slate-800"
            } ${print ? "px-[3mm] py-[1.6mm] text-[9.5pt]" : "px-3 py-1.5 text-xs sm:text-sm"}`}
          >
            <span className="font-extrabold">{label}</span>
            {range.length === 0 ? (
              <span className="font-medium opacity-70">기록 없음</span>
            ) : (
              <span className="flex flex-wrap gap-x-4">
                <span>
                  오전 {t.morning}/{t.morningTotal}주 ({t.morningRate}%)
                </span>
                {secondaryOn && (
                  <span>
                    {tx("오후")}{" "}
                    {t.afternoonTotal > 0
                      ? `${t.afternoon}/${t.afternoonTotal}주 (${t.afternoonRate}%)`
                      : "휴회"}
                  </span>
                )}
              </span>
            )}
          </div>
        </td>
      </tr>
    );
  };

  const renderMonth = (month: number) => {
    const inMonth = days.filter((d) => d.month === month);
    const t = tallyMember(inMonth, memberId);
    return (
      <tr key={month}>
        <th
          scope="row"
          className={`border ${line} bg-slate-50 text-center font-extrabold text-slate-800 whitespace-nowrap ${
            print ? "text-[10pt]" : "text-xs sm:text-sm"
          }`}
        >
          {month}월
        </th>
        {Array.from({ length: 5 }, (_, slot) => {
          const cell = inMonth.filter((d) => weekSlotOf(d.date) === slot);
          return (
            <td key={slot} className={`border ${line} ${cellPad} text-center align-middle`}>
              {cell.length === 0 ? (
                <div
                  className={`flex items-center justify-center text-slate-300 ${
                    print ? "h-[13.4mm]" : "h-10 sm:h-9"
                  }`}
                >
                  -
                </div>
              ) : (
                <div className="space-y-0.5">
                  {cell.map((d) => (
                    <DayStamp key={d.date} day={d} memberId={memberId} print={print} />
                  ))}
                </div>
              )}
            </td>
          );
        })}
        <td
          className={`border ${line} px-0.5 text-center tabular-nums leading-snug text-slate-700 ${
            print ? "text-[8.5pt]" : "text-[11px] sm:text-xs"
          }`}
        >
          {inMonth.length === 0 ? (
            <span className="text-slate-300">-</span>
          ) : (
            <>
              <span className="block whitespace-nowrap font-bold text-slate-900">
                오전 {t.morning}/{t.morningTotal}
              </span>
              {secondaryOn && (
                <span className="flex justify-center gap-x-1" title={tx("오후")}>
                  {t.afternoonTotal > 0 ? (
                    <>
                      <span className="min-w-0 truncate">{shortServiceName(tx("오후"))}</span>
                      <span className="shrink-0">
                        {t.afternoon}/{t.afternoonTotal}
                      </span>
                    </>
                  ) : (
                    "휴회"
                  )}
                </span>
              )}
            </>
          )}
        </td>
      </tr>
    );
  };

  const months = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => renderMonth(from + i));

  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col style={{ width: print ? "13mm" : "11%" }} />
        {Array.from({ length: 5 }, (_, i) => (
          <col key={i} />
        ))}
        <col style={{ width: print ? "26mm" : "18%" }} />
      </colgroup>
      <thead>
        <tr>
          {["월", "1주", "2주", "3주", "4주", "5주", "월 합계"].map((h) => (
            <th
              key={h}
              className={`border ${line} text-center whitespace-nowrap ${
                print ? "py-[1.2mm] text-[9pt]" : "py-1.5 text-xs sm:text-sm"
              }`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {months(1, 6)}
        {renderSummary("상반기 소계", days.filter((d) => d.month <= 6))}
        {months(7, 12)}
        {renderSummary("하반기 소계", days.filter((d) => d.month >= 7))}
        {renderSummary("연간 합계", days, true)}
      </tbody>
    </table>
  );
}

/** 색 안내 (화면·인쇄 공용) */
export function MemberYearLegend({ secondaryOn }: { secondaryOn: boolean }) {
  const tx = useLabelText();
  const items: { state: DayState; label: string }[] = [
    ...(secondaryOn
      ? [{ state: "both" as const, label: `오전 · ${tx("오후")} 모두 출석` }]
      : []),
    { state: "morning", label: secondaryOn ? "오전만 출석" : "오전 출석" },
    ...(secondaryOn ? [{ state: "afternoon" as const, label: `${tx("오후")}만 출석` }] : []),
    { state: "absent", label: "× 결석" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] print:text-[8.5pt] text-slate-600">
      {items.map((it) => (
        <span key={it.state} className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className={`w-3 h-3 rounded-sm border ${STATE_STYLE[it.state]}`} />
          {it.label}
        </span>
      ))}
      <span className="whitespace-nowrap">- 기록 없음</span>
    </div>
  );
}
