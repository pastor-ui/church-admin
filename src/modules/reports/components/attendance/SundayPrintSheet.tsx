"use client";

import React, { memo } from "react";
import { formatShortDate } from "@/lib/mock-store";
import { tallyMember } from "@/modules/attendance/attendance-days";
import { useLabelText } from "@/modules/settings/use-church-labels";
import {
  hasSundayVisitors,
  sumSundayDays,
  type SundayBlock,
  type SundayRow,
  type SundayService,
} from "../../sunday-attendance";
import { formatMemberRole } from "@/modules/members/roles";

interface SundayPrintSheetProps {
  churchName: string;
  year: number;
  blocks: SundayBlock[];
  rows: SundayRow[];
  service: SundayService;
  wholeChurch: boolean;
  /** 대상 · 정렬 · 인원 · 출력일 */
  metaLine: string;
}

const NAME_MM = 19;
const ROLE_MM = 15;
const GROUP_MM = 21;
const COUNT_MM = 14;
const RATE_MM = 11.5;
const YEAR_COUNT_MM = 12;
const PAGE_MM = 276;

/** 주일 출석 현황 A4 가로 인쇄 서식 — 연간이면 상반기 장 다음에 하반기 장 */
export const SundayPrintSheet = memo(function SundayPrintSheet({
  churchName,
  year,
  blocks,
  rows,
  service,
  wholeChurch,
  metaLine,
}: SundayPrintSheetProps) {
  const tx = useLabelText();
  const am = service !== "afternoon";
  const pm = service !== "morning";
  const both = am && pm;
  const pair = (morning: React.ReactNode, afternoon: React.ReactNode) => (
    <>
      {am && <div>{morning}</div>}
      {pm && <div>{afternoon}</div>}
    </>
  );

  // 기록이 아직 없는 반기는 빈 장으로 나오지 않게 건너뜀
  const recorded = blocks.filter((b) => b.days.length > 0);
  const pages = recorded.length > 0 ? recorded : blocks.slice(0, 1);

  return (
    <div className="sunday-sheet bg-white text-slate-900">
      {pages.map((block, blockIndex) => {
        const { days } = block;
        // 나누어 인쇄하면 마지막 표에 연간 합계를 함께 표시
        const withYear = pages.length > 1 && blockIndex === pages.length - 1;
        const tail = COUNT_MM + RATE_MM + (withYear ? YEAR_COUNT_MM + RATE_MM : 0);
        const dayWidth = Math.min(
          20,
          (PAGE_MM - NAME_MM - ROLE_MM - GROUP_MM - tail) / Math.max(1, days.length)
        );
        const width = NAME_MM + ROLE_MM + GROUP_MM + tail + dayWidth * days.length;
        // 주일이 많아 칸이 좁아지면 날짜가 잘리지 않게 글자를 줄임
        const dayStyle: React.CSSProperties | undefined =
          dayWidth < 7.2
            ? { fontSize: "6.2pt", padding: "0.7mm 0" }
            : dayWidth < 9
              ? { fontSize: "6.8pt", padding: "0.7mm 0" }
              : undefined;
        const { totals, outside } = sumSundayDays(days, rows, wholeChurch, service);
        return (
          <section key={block.key} className="half">
            <header className="flex items-end justify-between border-b-2 border-slate-900 pb-[1.5mm] mb-[2mm]">
              <div>
                <p className="text-[8.5pt] font-semibold text-slate-500">{churchName}</p>
                <h1 className="text-[14pt] leading-tight font-extrabold">
                  {year}년 {block.label} 주일 출석 현황
                </h1>
              </div>
              <p className="text-right text-[8.5pt] leading-snug text-slate-600 tabular-nums">
                {metaLine}
                <br />
                <span className={am ? "on" : "pm"}>✓</span> {both ? "오전 출석(윗줄)" : "출석"}
                {both && (
                  <>
                    {" · "}
                    <span className="pm">✓</span> {tx("오후예배 출석(아랫줄)")}
                  </>
                )}
                {" · "}
                <span className="x">×</span> 결석
              </p>
            </header>
            {days.length === 0 ? (
              <p className="py-[4mm] text-[10pt] text-slate-500">
                이 기간에 기록된 주일 출석이 없습니다.
              </p>
            ) : (
              <table style={{ width: `${width}mm` }} className="tabular-nums">
                <colgroup>
                  <col style={{ width: `${NAME_MM}mm` }} />
                  <col style={{ width: `${ROLE_MM}mm` }} />
                  <col style={{ width: `${GROUP_MM}mm` }} />
                  {days.map((d) => (
                    <col key={d.date} style={{ width: `${dayWidth}mm` }} />
                  ))}
                  <col style={{ width: `${COUNT_MM}mm` }} />
                  <col style={{ width: `${RATE_MM}mm` }} />
                  {withYear && <col style={{ width: `${YEAR_COUNT_MM}mm` }} />}
                  {withYear && <col style={{ width: `${RATE_MM}mm` }} />}
                </colgroup>
                <thead>
                  <tr>
                    <th>성도명</th>
                    <th>직분</th>
                    <th>{tx("목장")}</th>
                    {days.map((d) => (
                      <th key={d.date} style={dayStyle}>
                        {formatShortDate(d.date)}
                      </th>
                    ))}
                    <th>출석/주수</th>
                    <th>출석률</th>
                    {withYear && <th>연간</th>}
                    {withYear && <th>연간율</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ member, affiliation, tally }) => {
                    const t = tallyMember(days, member.id);
                    return (
                      <tr key={member.id}>
                        <td className="l" style={{ fontWeight: 700 }}>
                          {member.name}
                        </td>
                        <td className="l">{formatMemberRole(member)}</td>
                        <td className="l">{affiliation.name}</td>
                        {days.map((d) => (
                          <td key={d.date}>
                            {pair(
                              d.morning.has(member.id) ? (
                                <span className="on">✓</span>
                              ) : (
                                <span className="x">×</span>
                              ),
                              d.afternoonOff !== null ? (
                                <span className="x" style={{ fontSize: "6.5pt" }}>
                                  휴회
                                </span>
                              ) : d.afternoon.has(member.id) ? (
                                <span className="pm">✓</span>
                              ) : (
                                <span className="x">×</span>
                              )
                            )}
                          </td>
                        ))}
                        <td>
                          {pair(
                            `${t.morning}/${t.morningTotal}`,
                            `${t.afternoon}/${t.afternoonTotal}`
                          )}
                        </td>
                        <td style={{ fontWeight: 700 }}>
                          {pair(
                            `${t.morningRate}%`,
                            t.afternoonTotal > 0 ? `${t.afternoonRate}%` : "-"
                          )}
                        </td>
                        {withYear && (
                          <td>
                            {pair(
                              `${tally.morning}/${tally.morningTotal}`,
                              `${tally.afternoon}/${tally.afternoonTotal}`
                            )}
                          </td>
                        )}
                        {withYear && (
                          <td style={{ fontWeight: 700 }}>
                            {pair(
                              `${tally.morningRate}%`,
                              tally.afternoonTotal > 0 ? `${tally.afternoonRate}%` : "-"
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {wholeChurch && hasSundayVisitors(days, service) && (
                    <tr>
                      <td colSpan={3} className="l" style={{ fontWeight: 700 }}>
                        방문자
                      </td>
                      {days.map((d) => (
                        <td key={d.date} style={dayStyle}>
                          {pair(d.visitors.morning || "-", d.visitors.afternoon || "-")}
                        </td>
                      ))}
                      <td colSpan={withYear ? 4 : 2}>출석률 미포함</td>
                    </tr>
                  )}
                  <tr className="sum">
                    <td colSpan={3} className="l">
                      총 출석 인원
                    </td>
                    {days.map((d, i) => (
                      <td key={d.date} style={dayStyle}>
                        {pair(
                          `${totals[i].morning}명`,
                          d.afternoonOff === null ? `${totals[i].afternoon}명` : "휴회"
                        )}
                      </td>
                    ))}
                    <td colSpan={withYear ? 4 : 2}>명단 {rows.length}명</td>
                  </tr>
                </tbody>
              </table>
            )}
            {outside > 0 && (
              <p className="mt-[1.5mm] text-[8pt] text-slate-500">
                총 출석 인원에는 명단에 없는 성도(장결자·해외 성도 등)의 출석 {outside}건이 포함되어
                있습니다.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
});
