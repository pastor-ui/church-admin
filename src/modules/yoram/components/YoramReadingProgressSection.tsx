"use client";

import React, { useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { kstDateOf, kstTodayISO, parseISO } from "@/lib/church-week";
import { formatMemberRole } from "@/modules/members/roles";
import type { YoramBibleProgress } from "../types";

const OT_TOTAL = 929;
const NT_TOTAL = 260;

type SortKey = "read" | "rested" | "name";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "read", label: "많이 읽은 순" },
  { key: "rested", label: "오래 쉰 순" },
  { key: "name", label: "이름순" },
];

/** 다 읽었을 때만 100%, 한 장이라도 읽었으면 1%부터 */
function percentOf(count: number, total: number): number {
  if (count <= 0) return 0;
  if (count >= total) return 100;
  return Math.max(1, Math.floor((count / total) * 100));
}

function daysAgoLabel(dateISO: string, todayISO: string): string {
  const days = Math.round(
    (parseISO(todayISO).getTime() - parseISO(dateISO).getTime()) / 86_400_000
  );
  if (days <= 0) return "오늘";
  return days === 1 ? "어제" : `${days}일 전`;
}

/** 요람에서 성경읽기를 체크한 성도마다 읽은 장 수 · 진행률 · 마지막으로 체크한 날 */
export function YoramReadingProgressSection({
  year,
  rows,
  loadError,
}: {
  year: number;
  rows: YoramBibleProgress[] | null;
  loadError: string;
}) {
  const { members } = useChurchStore();
  const [sort, setSort] = useState<SortKey>("read");
  const today = kstTodayISO();

  const readers = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    return (rows ?? [])
      .flatMap((row) => {
        const member = byId.get(row.member_id);
        return member
          ? [{ ...row, member, total: row.ot_count + row.nt_count }]
          : [];
      })
      .sort((a, b) => {
        const byName = a.member.name.localeCompare(b.member.name, "ko");
        if (sort === "read") return b.total - a.total || byName;
        if (sort === "rested")
          return (
            Date.parse(a.last_checked_at) - Date.parse(b.last_checked_at) ||
            byName
          );
        return byName;
      });
  }, [rows, members, sort]);

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-teal-50 text-teal-700">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              9. 성도별 성경읽기 현황
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              요람에서 한 장이라도 체크한 성도가 나옵니다. 구약만, 신약만 읽는
              성도도 있어 구약 {OT_TOTAL}장과 신약 {NT_TOTAL}장을 따로 셉니다.
            </p>
          </div>
        </div>
        {readers.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              읽는 성도 {readers.length}명
            </span>
            <select
              aria-label="보는 순서"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
            >
              {SORTS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loadError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 break-keep">
          읽기 현황을 {loadError}
        </p>
      ) : rows === null ? (
        <p className="px-1 text-sm text-slate-500">확인하는 중…</p>
      ) : readers.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 break-keep">
          {year}년 성경읽기를 체크한 성도가 아직 없습니다.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 max-h-[32rem] overflow-y-auto">
          {readers.map((r) => {
            const lastDate = kstDateOf(r.last_checked_at);
            return (
              <li
                key={r.member.id}
                className="px-4 py-3 grid grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-5 gap-y-2 lg:items-center"
              >
                <div className="col-span-2 lg:col-span-1">
                  <p className="text-sm font-bold text-slate-900">
                    {r.member.name}
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      {formatMemberRole(r.member)}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    마지막 체크 {lastDate.slice(5).replace("-", ".")} (
                    {daysAgoLabel(lastDate, today)})
                  </p>
                </div>
                <Progress label="구약" count={r.ot_count} total={OT_TOTAL} />
                <Progress label="신약" count={r.nt_count} total={NT_TOTAL} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Progress({
  label,
  count,
  total,
}: {
  label: string;
  count: number;
  total: number;
}) {
  const percent = percentOf(count, total);
  const done = percent === 100;
  return (
    <div className="min-w-0">
      <p className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
        <span className="text-slate-600">
          {label} <b className="font-semibold text-slate-900">{count}</b>장
        </span>
        <span
          className={
            done ? "font-bold text-amber-700" : "font-semibold text-slate-600"
          }
        >
          {done ? "완독" : `${percent}%`}
        </span>
      </p>
      <div
        role="progressbar"
        aria-label={`${label} 진행률`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1 h-2 rounded-full bg-slate-100 overflow-hidden"
      >
        <div
          className={`h-full rounded-full ${done ? "bg-amber-500" : "bg-teal-600"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
