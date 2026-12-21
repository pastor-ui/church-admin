"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { formatShortDate, useChurchStore } from "@/lib/mock-store";
import { useEscapeKey } from "@/lib/use-escape-key";
import { buildAttendanceDays } from "@/modules/attendance/attendance-days";
import { MemberYearAttendanceModal } from "@/modules/attendance/components/MemberYearAttendanceModal";
import { useInPageMemberNote } from "@/modules/members/components/MemberNoteHost";
import { useServiceOptions } from "@/modules/settings/use-church-labels";
import {
  buildSundayRows,
  splitSundayBlocks,
  sundayFilterLabel,
  sundayPeriodRange,
  type SundayView,
} from "../../sunday-attendance";
import { SundayStampLegend, SundayStampTable } from "./SundayStampTable";

export interface GroupAttendanceTarget {
  /** 조회 기간과 대상 — `전체 보기`를 누르면 이 조건 그대로 주일 출석 현황으로 이동 */
  view: SundayView;
  /** 주간 현황에서 열었을 때 보고 있던 주일 */
  highlightDate?: string;
}

interface GroupAttendanceModalProps {
  target: GroupAttendanceTarget | null;
  onClose: () => void;
  onOpenSundayTab: (view: SundayView) => void;
}

/** 소그룹·직분 한 줄을 눌렀을 때 여는 날짜별 출석 도장표 */
export function GroupAttendanceModal({
  target,
  onClose,
  onOpenSundayTab,
}: GroupAttendanceModalProps) {
  const { secondaryOn } = useServiceOptions();
  const { members, cellGroups, sundayMorningAttendance, afternoonSessions, settings } =
    useChurchStore();
  const [pickedMemberId, setPickedMemberId] = useState<string | null>(null);
  const pickMember = useCallback((id: string) => setPickedMemberId(id), []);
  // 위에 개인 출석표나 목회 노트가 열려 있으면 ESC 는 맨 위 창만 닫음
  const noteOpen = useInPageMemberNote()?.isNoteOpen ?? false;
  useEscapeKey(onClose, target !== null && pickedMemberId === null && !noteOpen);

  const view = target?.view;
  const data = useMemo(() => {
    if (!view) return null;
    const { startMonth, endMonth, label } = sundayPeriodRange(view);
    const days = buildAttendanceDays(sundayMorningAttendance, afternoonSessions, {
      year: view.year,
      startMonth,
      endMonth,
      secondaryOn,
    });
    return {
      label,
      days,
      blocks: splitSundayBlocks(days, view.period, label),
      rows: buildSundayRows({ ...view, members, cellGroups, settings, days }),
    };
  }, [view, members, cellGroups, settings, sundayMorningAttendance, afternoonSessions, secondaryOn]);

  if (!target || !view || !data) return null;
  const name = sundayFilterLabel(view.filter, cellGroups);
  const service = secondaryOn ? view.service : "morning";

  return (
    <>
      <div
        data-ro-ignore
        className="no-print fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${name} 출석 상세 현황`}
          className="w-full max-w-5xl max-h-[92dvh] bg-white rounded-2xl border border-slate-300 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-300 flex items-start gap-3 shrink-0">
            <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-slate-900">{name} 출석 상세 현황</h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {view.year}년 {data.label} · 기록된 주일 {data.days.length}주 · {data.rows.length}
                  명
                  {target.highlightDate &&
                    ` · 보고 있던 주일 ${formatShortDate(target.highlightDate)} 강조`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSundayTab(view)}
                className="h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                주일 출석 현황에서 전체 보기
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="px-4 py-2 border-b border-slate-200">
              <SundayStampLegend service={service} />
            </div>
            {data.blocks.map((block) => (
              <div key={block.key}>
                {data.blocks.length > 1 && (
                  <h3 className="px-4 pt-3 pb-1.5 text-sm font-extrabold text-slate-800">
                    {block.label}
                  </h3>
                )}
                <SundayStampTable
                  days={block.days}
                  rows={data.rows}
                  service={service}
                  highlightDate={target.highlightDate}
                  onPickMember={pickMember}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <MemberYearAttendanceModal
        memberId={pickedMemberId}
        year={view.year}
        onClose={() => setPickedMemberId(null)}
      />
    </>
  );
}
