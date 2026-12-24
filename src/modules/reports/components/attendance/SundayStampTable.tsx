"use client";

import React, { memo, useMemo } from "react";
import { formatShortDate } from "@/lib/mock-store";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { tallyMember, type AttendanceDay } from "@/modules/attendance/attendance-days";
import { useLabelText } from "@/modules/settings/use-church-labels";
import {
  hasSundayVisitors,
  sumSundayDays,
  type SundayRow,
  type SundayService,
} from "../../sunday-attendance";
import { formatMemberRole } from "@/modules/members/roles";

const WHITE = { backgroundColor: "#ffffff" };
const HEAD = { backgroundColor: "#e9eef4" };
const HEAD_ACTIVE = { backgroundColor: "#99f6e4" };

function Stamp({ on, tone }: { on: boolean; tone: "am" | "pm" }) {
  if (!on) {
    return (
      <span className="inline-flex w-6 h-6 items-center justify-center text-[13px] text-slate-400">
        ×
      </span>
    );
  }
  return (
    <span
      className={`inline-flex w-6 h-6 items-center justify-center rounded-md border text-[13px] font-extrabold ${
        tone === "am"
          ? "bg-emerald-50 border-emerald-300 text-emerald-700"
          : "bg-orange-50 border-orange-300 text-orange-700"
      }`}
    >
      ✓
    </span>
  );
}

function OffMark() {
  return (
    <span className="inline-flex h-6 items-center justify-center text-[11px] text-slate-400">
      휴회
    </span>
  );
}

interface SundayStampTableProps {
  days: AttendanceDay[];
  rows: SundayRow[];
  service: SundayService;
  /** 필터 없이 전체 성도를 보는 중 — 합계 줄에 그날 기록 전체를 표시 */
  wholeChurch?: boolean;
  /** 강조할 주일 (주간 현황에서 연 팝업) */
  highlightDate?: string;
  onPickMember: (memberId: string) => void;
}

/** 성도 × 주일 도장표 (조회 전용). 이름 열·머리글·합계 줄은 스크롤해도 고정 */
export const SundayStampTable = memo(function SundayStampTable({
  days,
  rows,
  service,
  wholeChurch = false,
  highlightDate,
  onPickMember,
}: SundayStampTableProps) {
  const tx = useLabelText();
  const am = service !== "afternoon";
  const pm = service !== "morning";
  const both = am && pm;
  const { totals } = useMemo(
    () => sumSundayDays(days, rows, wholeChurch, service),
    [days, rows, wholeChurch, service]
  );
  const border = "border-b border-slate-200";

  if (days.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-400">
        이 기간에 기록된 주일 출석이 없습니다.
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-400">조건에 해당하는 성도가 없습니다.</p>
    );
  }

  return (
    <div data-ro-ignore className="max-h-[72vh] overflow-auto">
      <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
        <thead>
          <tr>
            <th
              style={HEAD}
              className="sticky left-0 top-0 z-30 py-2 pl-3 pr-2 text-left whitespace-nowrap border-r border-slate-300"
            >
              <span className="md:hidden">성도</span>
              <span className="hidden md:inline">{tx("성도명 · 직분 · 소속 목장")}</span>
            </th>
            {days.map((d) => (
              <th
                key={d.date}
                style={d.date === highlightDate ? HEAD_ACTIVE : HEAD}
                className="sticky top-0 z-20 py-2 px-1 min-w-[46px] text-center text-[13px] whitespace-nowrap"
              >
                {formatShortDate(d.date)}
              </th>
            ))}
            <th
              style={HEAD}
              className="sticky top-0 z-20 py-2 px-2 text-center text-[13px] whitespace-nowrap border-l border-slate-300"
            >
              출석 / 총 주수
            </th>
            <th
              style={HEAD}
              className="sticky top-0 z-20 py-2 pl-1 pr-3 text-right text-[13px] whitespace-nowrap"
            >
              출석률
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ member, affiliation }) => {
            const style = getSafeCellGroupStyle(affiliation.color);
            const t = tallyMember(days, member.id);
            const rates = [
              ...(am
                ? [{ key: "am", n: t.morning, total: t.morningTotal, rate: t.morningRate }]
                : []),
              ...(pm
                ? [{ key: "pm", n: t.afternoon, total: t.afternoonTotal, rate: t.afternoonRate }]
                : []),
            ];
            const toneOf = (key: string, rate: number) =>
              both && key === "pm"
                ? "text-orange-700"
                : rate >= 80
                ? "text-emerald-700"
                : rate >= 50
                ? "text-slate-800"
                : "text-amber-700";
            return (
              <tr
                key={member.id}
                onClick={() => onPickMember(member.id)}
                className="cursor-pointer group"
              >
                <td
                  style={WHITE}
                  className={`sticky left-0 z-10 py-1 pl-3 pr-2 ${border} border-r border-r-slate-300`}
                >
                  <div className="flex flex-col md:flex-row md:items-center md:gap-1.5 w-[92px] md:w-auto">
                    <span className="flex items-baseline gap-1 min-w-0">
                      <button
                        type="button"
                        title={`${member.name} 개인별 연간 출석표 보기`}
                        className="font-extrabold text-teal-800 underline decoration-teal-300 underline-offset-2 group-hover:decoration-teal-700 whitespace-nowrap"
                      >
                        {member.name}
                      </button>
                      <span className="text-[12px] text-slate-500 truncate">{formatMemberRole(member)}</span>
                    </span>
                    <span
                      className={`self-start md:self-auto md:ml-auto max-w-full truncate px-1.5 rounded-md border text-[11px] md:text-[12px] font-semibold ${style.bg} ${style.text} ${style.border}`}
                    >
                      {affiliation.name}
                    </span>
                  </div>
                </td>
                {days.map((d) => (
                  <td
                    key={d.date}
                    className={`py-1 px-0.5 text-center whitespace-nowrap ${border} ${
                      d.date === highlightDate ? "bg-teal-50" : ""
                    }`}
                  >
                    <span className="inline-flex items-center justify-center gap-0.5">
                      {am && <Stamp on={d.morning.has(member.id)} tone="am" />}
                      {pm &&
                        (d.afternoonOff === null ? (
                          <Stamp on={d.afternoon.has(member.id)} tone="pm" />
                        ) : (
                          <OffMark />
                        ))}
                    </span>
                  </td>
                ))}
                <td
                  className={`py-1 px-2 text-center whitespace-nowrap text-[13px] ${border} border-l border-l-slate-300`}
                >
                  {rates.map((r) => (
                    <span key={r.key} className="block leading-tight">
                      <strong className="text-slate-900">{r.n}</strong>
                      <span className="text-slate-500"> / {r.total}주</span>
                    </span>
                  ))}
                </td>
                <td className={`py-1 pl-1 pr-3 text-right whitespace-nowrap text-[13px] ${border}`}>
                  {rates.map((r) => (
                    <span
                      key={r.key}
                      className={`block leading-tight font-extrabold ${toneOf(r.key, r.rate)}`}
                    >
                      {r.total > 0 ? `${r.rate}%` : "-"}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
          {wholeChurch && hasSundayVisitors(days, service) && (
            <tr className="font-semibold text-indigo-800">
              <td
                style={WHITE}
                className={`sticky left-0 z-10 py-2 pl-3 pr-2 text-[13px] whitespace-nowrap border-r border-slate-300 ${border}`}
              >
                방문자
              </td>
              {days.map((d) => (
                <td
                  key={d.date}
                  className={`py-2 px-0.5 text-center text-[13px] leading-tight whitespace-nowrap ${border} ${
                    d.date === highlightDate ? "bg-teal-50" : ""
                  }`}
                >
                  {am && <span className="block">{d.visitors.morning || "-"}</span>}
                  {pm && <span className="block">{d.visitors.afternoon || "-"}</span>}
                </td>
              ))}
              <td
                colSpan={2}
                className={`py-2 px-2 text-center text-xs font-medium text-slate-500 whitespace-nowrap border-l border-l-slate-300 ${border}`}
              >
                출석률에는 미포함
              </td>
            </tr>
          )}
          <tr className="font-extrabold text-slate-900">
            <td
              style={HEAD}
              className="sticky left-0 bottom-0 z-30 py-2 pl-3 pr-2 text-[13px] whitespace-nowrap border-r border-t border-slate-300"
            >
              총 출석 인원
            </td>
            {days.map((d, i) => (
              <td
                key={d.date}
                style={d.date === highlightDate ? HEAD_ACTIVE : HEAD}
                className="sticky bottom-0 z-20 py-2 px-0.5 text-center text-[13px] leading-tight whitespace-nowrap border-t border-slate-300"
              >
                {am && <span className="block">{totals[i].morning}명</span>}
                {pm && (
                  <span className={`block ${both ? "text-orange-700" : ""}`}>
                    {d.afternoonOff === null ? `${totals[i].afternoon}명` : "휴회"}
                  </span>
                )}
              </td>
            ))}
            <td
              colSpan={2}
              style={HEAD}
              className="sticky bottom-0 z-20 py-2 px-2 text-center text-[13px] whitespace-nowrap border-l border-t border-slate-300"
            >
              {rows.length}명 표시
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
});

/** 도장 안내 */
export function SundayStampLegend({ service }: { service: SundayService }) {
  const tx = useLabelText();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
      {service !== "afternoon" && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Stamp on tone="am" /> {service === "both" ? "오전 출석" : "출석"}
        </span>
      )}
      {service !== "morning" && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Stamp on tone="pm" /> {tx("오후예배 출석")}
        </span>
      )}
      <span className="inline-flex items-center whitespace-nowrap">
        <Stamp on={false} tone="am" /> 결석
      </span>
    </div>
  );
}
