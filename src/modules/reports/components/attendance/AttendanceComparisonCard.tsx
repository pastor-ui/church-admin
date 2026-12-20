"use client";

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { UI_TABLE_SEGMENT_GROUP, UI_TABLE_SEGMENT_ITEM } from "@/lib/ui-tokens";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { useLabelText } from "@/modules/settings/use-church-labels";
import type { ComparisonRow } from "../../sunday-attendance";

function afternoonText(value: number | null): string {
  return value === null ? "휴회" : `${value}명`;
}

/** 비교 막대 한 줄 — PC는 이름·막대·숫자 한 줄, 모바일은 두 줄. 누르면 그룹 상세 팝업 */
function CompareRow({ row, onSelect }: { row: ComparisonRow; onSelect: () => void }) {
  const tx = useLabelText();
  const style = getSafeCellGroupStyle(row.color);
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        title={`${row.name} 출석 상세 보기`}
        className="w-full grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-x-3 gap-y-1 px-2 py-1.5 rounded-lg text-left hover:bg-slate-100 focus-visible:bg-slate-100 transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0 text-sm">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
          <span className="font-extrabold text-slate-900 truncate">{row.name}</span>
          {row.sub && <span className="text-xs text-slate-500 truncate">{row.sub}</span>}
        </span>
        <span className="order-3 col-span-2 sm:order-none sm:col-span-1 h-2.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
          <span
            className={`block h-full rounded-full ${style.bar}`}
            style={{ width: `${Math.min(100, row.rate)}%` }}
          />
        </span>
        <span className="flex items-center justify-end gap-2 text-xs tabular-nums text-slate-600 whitespace-nowrap">
          <span className="sm:w-24 text-right">
            오전 <strong className="text-slate-900">{row.avgMorning}</strong>/{row.headcount}명
          </span>
          {row.avgAfternoon !== undefined && (
            <span className="max-w-28 sm:w-20 truncate text-right">
              {tx("오후")}{" "}
              <strong className="text-slate-900">{afternoonText(row.avgAfternoon)}</strong>
            </span>
          )}
          <strong className="w-14 text-right text-sm font-extrabold text-slate-900">
            {row.rate}%
          </strong>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </span>
      </button>
    </li>
  );
}

function PrintTable({ title, rows }: { title: string; rows: ComparisonRow[] }) {
  const tx = useLabelText();
  const withAfternoon = rows.some((r) => r.avgAfternoon !== undefined);
  return (
    <div>
      <h3 className="mb-1 text-[10px] font-extrabold text-slate-900">{title}</h3>
      <table className="w-full border-collapse text-[9.5px] leading-tight tabular-nums [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap">
        <thead>
          <tr>
            <th className="py-0.5 px-1 text-left">구분</th>
            <th className="py-0.5 px-1 text-right">재적</th>
            <th className="py-0.5 px-1 text-right">평균 오전</th>
            {withAfternoon && <th className="py-0.5 px-1 text-right">{tx("평균 오후")}</th>}
            <th className="py-0.5 px-1 text-left w-[30%]">오전 출석률</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-slate-200">
              <td className="py-0.5 px-1 font-bold text-slate-900">{r.name}</td>
              <td className="py-0.5 px-1 text-right">{r.headcount}명</td>
              <td className="py-0.5 px-1 text-right">{r.avgMorning}명</td>
              {withAfternoon && (
                <td className="py-0.5 px-1 text-right">{afternoonText(r.avgAfternoon ?? null)}</td>
              )}
              <td className="py-0.5 px-1">
                <span className="flex items-center gap-1">
                  <span className="flex-1 h-1.5 bg-slate-100 border border-slate-200">
                    <span
                      className={`block h-full ${getSafeCellGroupStyle(r.color).bar}`}
                      style={{ width: `${Math.min(100, r.rate)}%` }}
                    />
                  </span>
                  <strong className="w-9 text-right">{r.rate}%</strong>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface AttendanceComparisonCardProps {
  periodLabel: string;
  groupRows: ComparisonRow[];
  roleRows: ComparisonRow[];
  /** 누른 줄의 대상 필터 */
  onSelect: (filter: string) => void;
}

/** [소그룹별 | 직분별] 출석 비교 — 화면은 하나씩, 인쇄에는 둘 다 */
export function AttendanceComparisonCard({
  periodLabel,
  groupRows,
  roleRows,
  onSelect,
}: AttendanceComparisonCardProps) {
  const tx = useLabelText();
  const [mode, setMode] = useState<"group" | "role">("group");
  const rows = mode === "group" ? groupRows : roleRows;
  const modes = [
    { id: "group" as const, label: tx("목장별") },
    { id: "role" as const, label: "직분별" },
  ];

  return (
    <section
      data-ro-ignore
      className="lg:col-span-7 print:col-span-12 bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden print:break-inside-avoid"
    >
      <div className="px-5 py-3.5 print:px-3 print:py-1.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base print:text-xs font-extrabold text-slate-900">
            {periodLabel} 출석 비교
          </h2>
          <p className="text-xs text-slate-500 print:hidden">
            주일 평균 출석 / 재적 · 줄을 누르면 날짜별 출석이 열립니다
          </p>
        </div>
        <div className={`${UI_TABLE_SEGMENT_GROUP} print:hidden`}>
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`${UI_TABLE_SEGMENT_ITEM} ${
                mode === m.id ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="p-3 print:hidden">
        {rows.length === 0 ? (
          <li className="py-6 text-center text-sm text-slate-400">표시할 자료가 없습니다.</li>
        ) : (
          rows.map((row) => (
            <CompareRow key={row.key} row={row} onSelect={() => onSelect(row.key)} />
          ))
        )}
      </ul>
      <div className="hidden print:grid grid-cols-2 gap-4 p-2.5">
        <PrintTable title={modes[0].label} rows={groupRows} />
        <PrintTable title={modes[1].label} rows={roleRows} />
      </div>
    </section>
  );
}
