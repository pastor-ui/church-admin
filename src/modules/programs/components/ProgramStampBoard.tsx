"use client";

import React, { useMemo, useState } from "react";
import { Search, GraduationCap } from "lucide-react";
import {
  useChurchStore,
  formatShortDate,
  getMemberProgramStamps,
  getTodayISO,
  type MemberLessonStamp,
} from "@/lib/mock-store";
import { getSafeCellGroupStyle } from "@/modules/groups";
import {
  getAfternoonOffMap,
  getSessionService,
  isAttendanceLocked,
  PROGRAM_SERVICE,
} from "@/modules/attendance/types";
import {
  projectTrackSessions,
  trackLockService,
  type AttendanceTrack,
} from "@/modules/attendance/session-tracks";
import type { Program } from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { formatMemberRole } from "@/modules/members/roles";

interface ProgramStampBoardProps {
  program: Program;
  selectedDateForToggle?: string;
  /** 새 도장을 찍는 방식 — program 이면 보조 예배 출석과 따로 기록 */
  track?: Extract<AttendanceTrack, "integrated" | "program">;
}

export function ProgramStampBoard({
  program,
  selectedDateForToggle,
  track = "integrated",
}: ProgramStampBoardProps) {
  const tx = useLabelText();
  const {
    members,
    cellGroups,
    afternoonSessions,
    attendanceLocks,
    toggleAfternoonAttendance,
  } = useChurchStore();
  const [cellFilter, setCellFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const filteredMembers = useMemo(() => {
    return members
      .filter(
        (m) =>
          m.status !== "소천" &&
          m.status !== "이명/휴적" &&
          m.status !== "미정착(방문종료)"
      )
      .filter((m) => {
        if (cellFilter === "all") return true;
        if (cellFilter === "newcomer") return m.status === "새가족";
        return m.status === "출석" && m.cellGroupId === cellFilter;
      })
      .filter((m) =>
        search.trim() ? m.name.includes(search.trim()) : true
      );
  }, [members, cellFilter, search]);

  const activeDate = selectedDateForToggle || getTodayISO();

  /** 도장을 찍을 날짜: 이 강의 기록이 이미 있으면 그 날짜, 없으면 선택한 날짜 */
  const lessonSessionOf = (lessonNumber: number) =>
    afternoonSessions.find(
      (s) =>
        s.type === "program" &&
        s.programId === program.id &&
        s.lessonNumber === lessonNumber
    );
  const targetDateOf = (lessonNumber: number) =>
    lessonSessionOf(lessonNumber)?.date || activeDate;
  /** 도장을 고칠 방식: 따로 기록된 과정 출석은 통합 운영으로 돌아온 뒤에도 그 기록 안에서만 고침 */
  const trackOf = (stamp: MemberLessonStamp): typeof track => {
    const service = stamp.completed
      ? stamp.serviceType
      : lessonSessionOf(stamp.lessonNumber)?.serviceType;
    return getSessionService({ serviceType: service }) === PROGRAM_SERVICE ? "program" : track;
  };
  const isStampLocked = (stampTrack: typeof track, date: string) =>
    isAttendanceLocked(
      attendanceLocks,
      date,
      trackLockService(stampTrack, afternoonSessions, date, program.id)
    );

  /** 선택한 주일이 오후예배 없음(휴회)이면 새 도장을 찍지 않음 */
  const offDates = getAfternoonOffMap(afternoonSessions);

  /** 선택한 주일에 이미 기록된 강의·예배 이름 (다른 강의 도장을 새로 찍으면 안 됨) */
  const activeRecord = projectTrackSessions(afternoonSessions, track, program.id).find(
    (s) => s.date === activeDate && s.memberIds.length > 0
  );
  const activeRecordLabel = activeRecord?.lessonNumber
    ? `${activeRecord.lessonNumber}강`
    : tx("일반 오후예배");
  const isOtherRecord = (lessonNumber: number) =>
    Boolean(activeRecord) &&
    targetDateOf(lessonNumber) === activeDate &&
    !(
      activeRecord?.type === "program" &&
      activeRecord.programId === program.id &&
      activeRecord.lessonNumber === lessonNumber
    );

  const handleToggleStamp = (
    memberId: string,
    stamp: MemberLessonStamp
  ) => {
    const { lessonNumber } = stamp;
    // 찍힌 도장은 그 도장의 날짜에서 해제
    const targetDate = stamp.date ?? targetDateOf(lessonNumber);

    toggleAfternoonAttendance({
      date: targetDate,
      type: "program",
      programId: program.id,
      lessonNumber,
      memberId,
      track: trackOf(stamp),
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-300 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {program.title} · 도장형 진도표
              </h2>
              <p className="text-xs text-slate-500">
                성도별 1강~{program.totalLessons}강 이수 날짜와 ✅/❌ 현황 (칸을 눌러 직접 도장을 찍거나 해제할 수 있습니다)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span>✅</span> 이수(날짜)
            </span>
            <span className="inline-flex items-center gap-1">
              <span>❌</span> 미이수
            </span>
          </div>
        </div>

        {track !== "program" && offDates.has(activeDate) && (
          <p className="text-[13px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 break-keep">
            {formatShortDate(activeDate)}{tx(" 주일은 오후예배 없음으로 기록되어 새 강의 도장을 찍을 수 없습니다. 지난 강의 도장은 그대로 고칠 수 있습니다.")}
          </p>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCellFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                cellFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              전체 (
              {
                members.filter(
                  (m) =>
                    m.status !== "소천" &&
                    m.status !== "이명/휴적" &&
                    m.status !== "미정착(방문종료)"
                ).length
              }
              )
            </button>
            <button
              type="button"
              onClick={() => setCellFilter("newcomer")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                cellFilter === "newcomer"
                  ? "bg-blue-600 text-white"
                  : "bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              새가족
            </button>
            {cellGroups.map((cg) => (
              <button
                key={cg.id}
                type="button"
                onClick={() => setCellFilter(cg.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  cellFilter === cg.id
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cg.name}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="성도 이름 검색..."
              className="w-full rounded-xl border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </div>
        </div>
      </div>

      {/* Scrollable Matrix Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-300 text-[13px] font-semibold text-slate-500">
              <th className="sticky left-0 z-10 bg-slate-50 py-3 px-4 w-40 border-r border-slate-300">
                {tx("성도 (목장)")}
              </th>
              {program.lessons.map((lesson) => (
                <th
                  key={lesson.number}
                  title={`${lesson.number}강: ${lesson.title}`}
                  className="py-3 px-1.5 text-center w-16"
                >
                  <span className="block text-slate-700 font-bold">
                    {lesson.number}강
                  </span>
                </th>
              ))}
              <th className="py-3 px-3 text-center w-20 border-l border-slate-300">
                진도율
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {filteredMembers.map((member) => {
              const group = cellGroups.find((g) => g.id === member.cellGroupId);
              const groupStyle = getSafeCellGroupStyle(group?.color);
              const stamps = getMemberProgramStamps(
                member.id,
                program,
                afternoonSessions
              );
              const doneCount = stamps.filter((s) => s.completed).length;

              return (
                <tr
                  key={member.id}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="sticky left-0 z-10 bg-white py-2.5 px-4 border-r border-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-800">
                          {member.name}
                        </span>
                        <span className="ml-1 text-[13px] text-slate-400">
                          {formatMemberRole(member)}
                        </span>
                      </div>
                      {member.status === "새가족" ? (
                        <span className="text-[12px] font-semibold px-1.5 py-0.5 rounded-md border bg-blue-50 text-blue-700 border-blue-200">
                          새가족
                        </span>
                      ) : member.status === "장결자" ? (
                        <span className="text-[12px] font-semibold px-1.5 py-0.5 rounded-md border bg-amber-50 text-amber-800 border-amber-200">
                          장결자
                        </span>
                      ) : member.status === "해외·기타" ? (
                        <span className="text-[12px] font-semibold px-1.5 py-0.5 rounded-md border bg-sky-50 text-sky-800 border-sky-200">
                          해외·기타
                        </span>
                      ) : group ? (
                        <span
                          className={`text-[12px] font-semibold px-1.5 py-0.5 rounded-md border ${groupStyle.bg} ${groupStyle.text} ${groupStyle.border}`}
                        >
                          {group.name}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  {stamps.map((stamp) => {
                    // 출석 완료된 날짜의 도장은 바꿀 수 없음
                    const stampDate = stamp.date ?? targetDateOf(stamp.lessonNumber);
                    const stampTrack = trackOf(stamp);
                    const stampOff = stampTrack !== "program" && offDates.has(stampDate);
                    const stampOther = !stamp.completed && isOtherRecord(stamp.lessonNumber);
                    const stampLocked = stampOff || stampOther || isStampLocked(stampTrack, stampDate);
                    return (
                    <td key={stamp.lessonNumber} className="p-1 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleStamp(member.id, stamp)
                        }
                        disabled={stampLocked}
                        title={`${member.name} · ${stamp.lessonNumber}강 (${stamp.title}) — ${
                          stampOff
                            ? `${formatShortDate(activeDate)}${tx(" 주일은 오후예배 없음으로 기록되어 새 도장을 찍을 수 없습니다")}`
                            : stampOther
                            ? `${formatShortDate(activeDate)}에는 ${activeRecordLabel}${track === "program" ? " 출석이 기록되어 있습니다. 강의 번호는 과정 출석 체크 화면에서 바꿔 주세요" : tx(" 출석이 기록되어 있습니다. 강의 번호는 오후 출석 체크 화면에서 바꿔 주세요")}`
                            : stampLocked
                            ? "출석 완료된 날짜라 바꿀 수 없습니다"
                            : "클릭하여 출석 도장 전환"
                        }`}
                        className={`w-full py-1.5 px-1 rounded-lg border transition-all flex flex-col items-center justify-center disabled:cursor-default ${
                          stampLocked
                            ? stamp.completed
                              ? "bg-emerald-50/90 border-emerald-200/80"
                              : "bg-slate-50/60 border-transparent"
                            : stamp.completed
                            ? "bg-emerald-50/90 border-emerald-200/80 hover:bg-emerald-100"
                            : "bg-slate-50/60 border-transparent hover:border-slate-300 hover:bg-slate-100/80"
                        }`}
                      >
                        <span className="text-xs leading-none">
                          {stamp.completed ? "✅" : "❌"}
                        </span>
                        <span
                          className={`text-[12px] mt-0.5 leading-none font-medium ${
                            stamp.completed
                              ? "text-emerald-700"
                              : "text-slate-300"
                          }`}
                        >
                          {stamp.completed && stamp.date
                            ? formatShortDate(stamp.date)
                            : "-"}
                        </span>
                      </button>
                    </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-center border-l border-slate-300">
                    <span
                      className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[13px] font-bold ${
                        doneCount >= 6
                          ? "bg-emerald-100 text-emerald-800"
                          : doneCount >= 3
                          ? "bg-blue-50 text-blue-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {doneCount}/{program.totalLessons}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
