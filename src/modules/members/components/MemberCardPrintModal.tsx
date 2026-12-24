"use client";

import React, { useMemo, useState } from "react";
import { X, Printer, UserCheck, ShieldAlert } from "lucide-react";
import {
  formatDotDate,
  formatKRW,
  formatNewcomerWeekLabel,
  formatShortDate,
  getMemberProgramStamps,
  getNewcomerWeekCount,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import { isNewcomerTeamGroup } from "@/modules/groups";
import { getMemberStatusLabel, type Member } from "../types";
import { getRegistryName } from "@/modules/settings/types";
import { getAfternoonOffMap, secondaryServiceSessions } from "@/modules/attendance/types";
import { useLabelText, useServiceOptions } from "@/modules/settings/use-church-labels";
import { formatMemberRole } from "../roles";

interface MemberCardPrintModalProps {
  isOpen: boolean;
  member: Member | null;
  onClose: () => void;
}

export function MemberCardPrintModal({
  isOpen,
  member,
  onClose,
}: MemberCardPrintModalProps) {
  useCloseOnBack(isOpen && member !== null, onClose);
  const tx = useLabelText();
  const { secondaryOn, separate } = useServiceOptions();
  const {
    members,
    cellGroups,
    ministryTeams,
    visitations,
    programs,
    sundayMorningAttendance,
    afternoonSessions,
    offerings,
    settings,
  } = useChurchStore();

  // 민감 정보 3종 체크박스 — 개인정보 보호를 위해 기본값은 모두 해제(false)
  const [includePastoral, setIncludePastoral] = useState<boolean>(false);
  const [includeAttendance, setIncludeAttendance] = useState<boolean>(false);
  const [includeOfferings, setIncludeOfferings] = useState<boolean>(false);

  const currentYear = Number(getTodayISO().slice(0, 4)) || 2026;

  const attendanceSummary = useMemo(() => {
    if (!member) {
      return {
        totalSundays: 0,
        afternoonSundays: 0,
        morningAttended: 0,
        morningRate: 0,
        afternoonAttended: 0,
        afternoonRate: 0,
        recentLabel: "기록 없음",
      };
    }
    const prefix = `${currentYear}-`;
    const yearMorning = [...sundayMorningAttendance]
      .filter((r) => r.date.startsWith(prefix))
      .sort((a, b) => b.date.localeCompare(a.date));

    const afternoonByDate = new Map<string, Set<string>>();
    for (const s of secondaryServiceSessions(afternoonSessions)) {
      if (!s.date.startsWith(prefix)) continue;
      const set = afternoonByDate.get(s.date) ?? new Set<string>();
      for (const id of s.memberIds) set.add(id);
      afternoonByDate.set(s.date, set);
    }

    let morningAttended = 0;
    let afternoonAttended = 0;
    for (const rec of yearMorning) {
      if (rec.memberIds.includes(member.id)) morningAttended += 1;
      if (afternoonByDate.get(rec.date)?.has(member.id)) afternoonAttended += 1;
    }

    const totalSundays = yearMorning.length;
    const morningRate =
      totalSundays > 0 ? Math.round((morningAttended / totalSundays) * 100) : 0;
    // 오후예배 없음(휴회) 주일은 오후 출석률 분모에서 제외
    const offMap = getAfternoonOffMap(afternoonSessions);
    const afternoonSundays = yearMorning.filter((r) => !offMap.has(r.date)).length;
    const afternoonRate =
      afternoonSundays > 0
        ? Math.round((afternoonAttended / afternoonSundays) * 100)
        : 0;

    let recentLabel = "출석 기록 없음";
    if (yearMorning.length > 0) {
      if (yearMorning[0].memberIds.includes(member.id)) {
        recentLabel = `최근 주일(${formatShortDate(yearMorning[0].date)}) 출석`;
      } else {
        let streak = 0;
        for (const r of yearMorning) {
          if (!r.memberIds.includes(member.id)) streak += 1;
          else break;
        }
        recentLabel = `최근 ${streak}주 결석`;
      }
    }

    return {
      totalSundays,
      afternoonSundays,
      morningAttended,
      morningRate,
      afternoonAttended,
      afternoonRate,
      recentLabel,
    };
  }, [member, currentYear, sundayMorningAttendance, afternoonSessions]);

  const offeringsSummary = useMemo(() => {
    if (!member) {
      return {
        totalAmount: 0,
        totalCount: 0,
        byCategory: [] as { name: string; amount: number; count: number }[],
        recentRows: [] as typeof offerings,
      };
    }
    const prefix = `${currentYear}-`;
    const matched = offerings
      .filter((o) => {
        if (!o.date.startsWith(prefix)) return false;
        if (o.donorType === "anonymous") return false;
        return (
          o.memberId === member.id ||
          (!o.memberId &&
            o.donorType === "member" &&
            o.donorName.trim() === member.name)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const totalAmount = matched.reduce((s, o) => s + o.amount, 0);
    const catMap = new Map<string, { amount: number; count: number }>();
    for (const o of matched) {
      const cur = catMap.get(o.categoryName) ?? { amount: 0, count: 0 };
      cur.amount += o.amount;
      cur.count += 1;
      catMap.set(o.categoryName, cur);
    }
    const byCategory = Array.from(catMap.entries()).map(([name, val]) => ({
      name,
      ...val,
    }));

    return {
      totalAmount,
      totalCount: matched.length,
      byCategory,
      recentRows: matched.slice(0, 12),
    };
  }, [member, currentYear, offerings]);

  if (!isOpen || !member) return null;

  const isDeceased = member.status === "소천";
  const isNewcomer = member.status === "새가족";
  const group = cellGroups.find((g) => g.id === member.cellGroupId);
  const prevGroup = cellGroups.find((g) => g.id === member.previousGroupId);
  const memberTeams = ministryTeams.filter((t) =>
    member.ministryTeamIds.includes(t.id)
  );
  const newcomerWeeks = isNewcomer
    ? getNewcomerWeekCount(member.id, sundayMorningAttendance)
    : 0;

  const groupDisplay = isDeceased
    ? prevGroup
      ? `소천 (기존 ${prevGroup.name})`
      : "소천"
    : isNewcomer
    ? `${formatNewcomerWeekLabel(newcomerWeeks)} (${
        member.newcomerStage ?? "진행중"
      })`
    : member.status === "장결자"
    ? prevGroup
      ? `장결자 (${prevGroup.name})`
      : "장결자"
    : member.status === "해외·기타"
    ? prevGroup
      ? `해외·기타 (기존 ${prevGroup.name})`
      : "해외·기타"
    : group
    ? isNewcomerTeamGroup(group)
      ? `${group.name} (새가족 섬김이)`
      : group.name
    : getMemberStatusLabel(member.status);

  const linkedFamily = member.familyLinks
    .map((fl) => {
      const target = members.find((m) => m.id === fl.memberId);
      return target ? { member: target, relation: fl.relation } : null;
    })
    .filter(
      (
        item
      ): item is {
        member: Member;
        relation: Member["familyLinks"][number]["relation"];
      } => item !== null
    );

  const memberVisitations = [...visitations]
    .filter((v) => v.memberId === member.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const programSummaries = programs
    .map((prog) => {
      const stamps = getMemberProgramStamps(
        member.id,
        prog,
        afternoonSessions
      );
      const completed = stamps.filter((s) => s.completed).length;
      return {
        id: prog.id,
        title: prog.title,
        completed,
        total: prog.totalLessons,
      };
    })
    .filter((p) => p.completed > 0);

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    document.body.classList.add("printing-member-card");
    const cleanup = () => {
      document.body.classList.remove("printing-member-card");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  return (
    <div className="fixed inset-0 lg:left-64 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/55 backdrop-blur-xs member-card-modal-backdrop">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-h-[93vh] flex flex-col member-card-modal-shell">
        {/* 상단 컨트롤 헤더 (인쇄 시 숨김) */}
        <div className="no-print bg-white px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                성도 개인 교적 카드 인쇄 · PDF 저장
              </h2>
              <p className="text-xs text-slate-500">
                {member.name} ({formatMemberRole(member)}) 성도의 기본 교적 정보를 A4 1장 카드로 출력합니다
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5" />
              A4 인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 민감 정보 선택 포함 체크박스 바 (기본 모두 해제) */}
        <div className="no-print bg-white px-5 py-3 border-b border-slate-300 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs shrink-0">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-600">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
            민감 정보 선택 포함 (기본 제외):
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includePastoral}
              onChange={(e) => setIncludePastoral(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            목회 노트 및 심방 기록 포함
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeAttendance}
              onChange={(e) => setIncludeAttendance(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            올해 출석 요약 포함
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeOfferings}
              onChange={(e) => setIncludeOfferings(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            올해 헌금 합계·내역 포함
          </label>
        </div>

        {/* A4 1페이지 개인 교적 카드 미리보기 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 member-card-modal-body">
          <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 mx-auto max-w-[210mm] space-y-5 member-card-print-sheet">
            {/* 카드 공식 헤더 */}
            <div className="border-b-2 border-slate-900 pb-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  {getRegistryName(settings)}
                </p>
                <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
                  성도 개인 교적 카드
                </h1>
              </div>
              <div className="text-right text-xs text-slate-500 tabular-nums">
                <p>출력일: {formatDotDate(getTodayISO())}</p>
                <p>교적 상태: {getMemberStatusLabel(member.status)}</p>
              </div>
            </div>

            {/* 상단 프로필 요약 (3:4 증명사진 + 기본 신상 표) */}
            <div className="flex flex-col sm:flex-row print:flex-row items-start gap-5">
              {/* 3:4 증명사진 영역 */}
              <div className="w-[96px] h-[128px] rounded-xl border border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                {member.photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={member.photoDataUrl}
                    alt={`${member.name} 사진`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center text-slate-400 space-y-1">
                    <span className="block text-2xl font-extrabold text-slate-500">
                      {member.name.slice(0, 1)}
                    </span>
                    <span className="block text-[11px]">사진 미등록</span>
                  </div>
                )}
              </div>

              {/* 기본 교적 명세 표 */}
              <table className="flex-1 w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-24 font-bold text-slate-700 whitespace-nowrap">
                      성명
                    </th>
                    <td className="border border-slate-300 py-2 px-3 font-extrabold text-sm text-slate-900">
                      {isDeceased ? `故 ${member.name}` : member.name}
                      <span className="ml-1.5 text-xs font-semibold text-slate-500">
                        ({member.gender})
                      </span>
                    </td>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-24 font-bold text-slate-700 whitespace-nowrap">
                      직분
                    </th>
                    <td className="border border-slate-300 py-2 px-3 font-bold text-slate-800">
                      {formatMemberRole(member)}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      {tx("소속 목장")}
                    </th>
                    <td className="border border-slate-300 py-2 px-3 font-semibold text-slate-800">
                      {groupDisplay}
                    </td>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      연락처
                    </th>
                    <td className="border border-slate-300 py-2 px-3 tabular-nums font-semibold text-slate-800">
                      {member.phone || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      등록일
                    </th>
                    <td className="border border-slate-300 py-2 px-3 tabular-nums text-slate-800">
                      {member.registeredDate
                        ? formatDotDate(member.registeredDate)
                        : "-"}
                    </td>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      인도자
                    </th>
                    <td className="border border-slate-300 py-2 px-3 text-slate-800">
                      {member.referrer || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      사역팀
                    </th>
                    <td
                      colSpan={3}
                      className="border border-slate-300 py-2 px-3 text-slate-800"
                    >
                      {memberTeams.length > 0
                        ? memberTeams.map((t) => t.name).join(", ")
                        : "-"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 상세 신상 정보 (1열 확장 표) */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                1. 상세 교적 사항
              </h3>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-28 font-bold text-slate-700 whitespace-nowrap">
                      생년월일
                    </th>
                    <td className="border border-slate-300 py-2 px-3 tabular-nums text-slate-800">
                      {member.birthDate
                        ? `${formatDotDate(member.birthDate)} (${
                            member.birthCalendar ?? "양력"
                          })`
                        : "-"}
                    </td>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-28 font-bold text-slate-700 whitespace-nowrap">
                      세례 · 입교
                    </th>
                    <td className="border border-slate-300 py-2 px-3 tabular-nums text-slate-800">
                      {member.baptismType || "미세례"}
                      {member.baptismDate ? ` (${member.baptismDate})` : ""}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      이메일
                    </th>
                    <td
                      colSpan={3}
                      className="border border-slate-300 py-2 px-3 text-slate-800"
                    >
                      {member.email || "-"}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                      집주소
                    </th>
                    <td
                      colSpan={3}
                      className="border border-slate-300 py-2 px-3 text-slate-800"
                    >
                      {member.address || "-"}
                    </td>
                  </tr>
                  {isDeceased && (
                    <tr>
                      <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left font-bold text-slate-700 whitespace-nowrap">
                        소천일
                      </th>
                      <td
                        colSpan={3}
                        className="border border-slate-300 py-2 px-3 tabular-nums font-semibold text-slate-700"
                      >
                        {member.deceasedDate
                          ? formatDotDate(member.deceasedDate)
                          : "소천"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* 가족 사항 */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-800">
                2. 가족 관계 ({member.household || `${member.name} 세대`})
              </h3>
              {linkedFamily.length === 0 ? (
                <div className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs text-slate-500">
                  등록된 연동 가족 구성원이 없습니다.
                </div>
              ) : (
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 py-1.5 px-3 text-left w-24">
                        관계
                      </th>
                      <th className="border border-slate-300 py-1.5 px-3 text-left">
                        성명
                      </th>
                      <th className="border border-slate-300 py-1.5 px-3 text-left">
                        직분
                      </th>
                      <th className="border border-slate-300 py-1.5 px-3 text-left">
                        연락처
                      </th>
                      <th className="border border-slate-300 py-1.5 px-3 text-left">
                        비고(상태)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {linkedFamily.map(({ member: fam, relation }) => (
                      <tr key={fam.id}>
                        <td className="border border-slate-300 py-1.5 px-3 font-semibold text-slate-700">
                          {relation}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 font-bold text-slate-900">
                          {fam.status === "소천" ? `故 ${fam.name}` : fam.name}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-slate-700">
                          {formatMemberRole(fam)}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 tabular-nums text-slate-700">
                          {fam.phone || "-"}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-3 text-slate-600">
                          {fam.status === "소천" && fam.deceasedDate
                            ? `소천 (${formatDotDate(fam.deceasedDate)})`
                            : getMemberStatusLabel(fam.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* 양육·훈련 및 목장 이력 (2열) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <h3 className="text-xs font-extrabold text-slate-800">
                  3. 양육 · 제자훈련 이력
                </h3>
                <div className="rounded-lg border border-slate-300 p-3 text-xs space-y-1.5 min-h-[68px]">
                  {programSummaries.length === 0 &&
                  member.manualTrainings.length === 0 ? (
                    <p className="text-slate-400">등록된 훈련 이력이 없습니다.</p>
                  ) : (
                    <>
                      {programSummaries.map((p) => (
                        <p key={p.id} className="text-slate-800 font-semibold tabular-nums">
                          • {p.title}: {p.completed}/{p.total}강 이수
                        </p>
                      ))}
                      {member.manualTrainings.map((tr) => (
                        <p key={tr.id} className="text-slate-700 tabular-nums">
                          • [{tr.year}] {tr.title}
                        </p>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-extrabold text-slate-800">
                  {tx("4. 연도별 목장 이력")}
                </h3>
                <div className="rounded-lg border border-slate-300 p-3 text-xs space-y-1.5 min-h-[68px]">
                  {!member.groupHistory || member.groupHistory.length === 0 ? (
                    <p className="text-slate-400">{tx("저장된 연도별 목장 이력이 없습니다.")}</p>
                  ) : (
                    [...member.groupHistory]
                      .sort((a, b) => b.year - a.year)
                      .map((gh) => (
                        <p key={`${gh.year}-${gh.groupName}`} className="text-slate-700 tabular-nums">
                          • {gh.year}년 · <strong className="text-slate-900">{gh.groupName}</strong>{" "}
                          {tx("(리더 ")}{gh.leaderName})
                        </p>
                      ))
                  )}
                </div>
              </div>
            </div>

            {/* [선택 1] 목회 노트 및 심방 기록 */}
            {includePastoral && (
              <div className="space-y-2 pt-1 break-inside-avoid">
                <h3 className="text-xs font-extrabold text-slate-800">
                  • 목회 노트 및 심방 기록
                </h3>
                <div className="rounded-lg border border-slate-300 p-3 text-xs space-y-2">
                  <div>
                    <p className="font-bold text-slate-700 mb-1">목회 브리핑 노트</p>
                    <p className="whitespace-pre-line text-slate-800 leading-relaxed">
                      {member.pastoralNote?.trim() || "작성된 목회 노트가 없습니다."}
                    </p>
                  </div>
                  {memberVisitations.length > 0 && (
                    <div className="pt-2 border-t border-slate-200">
                      <p className="font-bold text-slate-700 mb-1.5">
                        최근 심방 내역 (총 {memberVisitations.length}건)
                      </p>
                      <table className="w-full border-collapse border border-slate-300 text-xs">
                        <thead>
                          <tr className="bg-slate-100">
                            <th className="border border-slate-300 py-1 px-2.5 text-left w-28">
                              일자
                            </th>
                            <th className="border border-slate-300 py-1 px-2.5 text-center w-16">
                              구분
                            </th>
                            <th className="border border-slate-300 py-1 px-2.5 text-left">
                              심방 메모
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {memberVisitations.slice(0, 8).map((v) => (
                            <tr key={v.id}>
                              <td className="border border-slate-300 py-1 px-2.5 tabular-nums text-slate-700">
                                {formatDotDate(v.date)}
                              </td>
                              <td className="border border-slate-300 py-1 px-2.5 text-center font-semibold text-slate-700">
                                {v.type}
                              </td>
                              <td className="border border-slate-300 py-1 px-2.5 text-slate-800">
                                {v.memo}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* [선택 2] 올해 출석 요약 */}
            {includeAttendance && (
              <div className="space-y-2 pt-1 break-inside-avoid">
                <h3 className="text-xs font-extrabold text-slate-800">
                  • {currentYear}년 출석 요약
                </h3>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <tbody>
                    <tr>
                      <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-32">
                        주일 오전예배
                      </th>
                      <td
                        colSpan={secondaryOn ? 1 : 3}
                        className="border border-slate-300 py-2 px-3 tabular-nums font-bold text-slate-900"
                      >
                        {attendanceSummary.morningAttended} /{" "}
                        {attendanceSummary.totalSundays}주 출석 (
                        {attendanceSummary.morningRate}%)
                      </td>
                      {secondaryOn && (
                        <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left w-32">
                          {separate ? tx("오후예배") : tx("오후예배 · 과정")}
                        </th>
                      )}
                      {secondaryOn && (
                        <td className="border border-slate-300 py-2 px-3 tabular-nums font-bold text-slate-900">
                          {attendanceSummary.afternoonAttended} /{" "}
                          {attendanceSummary.afternoonSundays}주 참석 (
                          {attendanceSummary.afternoonRate}%)
                        </td>
                      )}
                    </tr>
                    <tr>
                      <th className="border border-slate-300 bg-slate-100 py-2 px-3 text-left">
                        최근 출석 상태
                      </th>
                      <td
                        colSpan={3}
                        className="border border-slate-300 py-2 px-3 font-semibold text-slate-800"
                      >
                        {attendanceSummary.recentLabel}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* [선택 3] 올해 헌금 합계 · 내역 */}
            {includeOfferings && (
              <div className="space-y-2 pt-1 break-inside-avoid">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-slate-800">
                    • {currentYear}년 헌금 요약 및 내역 (대표 헌금자 귀속 기준)
                  </h3>
                  <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                    연간 합계 {formatKRW(offeringsSummary.totalAmount)} (
                    {offeringsSummary.totalCount}건)
                  </span>
                </div>

                {offeringsSummary.totalCount === 0 ? (
                  <div className="rounded-lg border border-slate-300 px-3 py-2.5 text-xs text-slate-500">
                    {currentYear}년에 집계된 헌금 내역이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2 text-xs">
                      {offeringsSummary.byCategory.map((cat) => (
                        <span
                          key={cat.name}
                          className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-300 font-semibold text-slate-800 tabular-nums"
                        >
                          {cat.name}: {formatKRW(cat.amount)} ({cat.count}건)
                        </span>
                      ))}
                    </div>

                    <table className="w-full border-collapse border border-slate-300 text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 py-1.5 px-2.5 text-left w-28">
                            일자
                          </th>
                          <th className="border border-slate-300 py-1.5 px-2.5 text-left">
                            항목
                          </th>
                          <th className="border border-slate-300 py-1.5 px-2.5 text-center w-16">
                            구분
                          </th>
                          <th className="border border-slate-300 py-1.5 px-2.5 text-left">
                            주보 표기 · 비고
                          </th>
                          <th className="border border-slate-300 py-1.5 px-2.5 text-right w-28">
                            금액
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {offeringsSummary.recentRows.map((row) => (
                          <tr key={row.id}>
                            <td className="border border-slate-300 py-1 px-2.5 tabular-nums text-slate-700">
                              {formatDotDate(row.date)}
                            </td>
                            <td className="border border-slate-300 py-1 px-2.5 font-semibold text-slate-800">
                              {row.categoryName}
                            </td>
                            <td className="border border-slate-300 py-1 px-2.5 text-center text-slate-700">
                              {row.method}
                            </td>
                            <td className="border border-slate-300 py-1 px-2.5 text-slate-700">
                              {row.bulletinName || row.donorName}
                              {row.memo ? ` (${row.memo})` : ""}
                            </td>
                            <td className="border border-slate-300 py-1 px-2.5 text-right tabular-nums font-bold text-slate-900">
                              {row.amount === 0
                                ? "헌물 (0원)"
                                : formatKRW(row.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-slate-400 text-right pt-2 tabular-nums">
              {settings.officialName} 교적·목회 시스템 개인 교적 카드 (대외비 · 목회 전용)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
