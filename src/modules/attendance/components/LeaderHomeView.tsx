"use client";

import { isCellRosterMember } from "@/modules/groups/roster";
import React, { useEffect, useMemo, useState } from "react";
import {
  Cake,
  Check,
  Crown,
  HandHeart,
  MessageSquare,
  Phone,
  Users,
} from "lucide-react";
import {
  getUpcomingBirthdays,
  useChurchStore,
} from "@/lib/mock-store";
import { recentChurchSundays } from "@/lib/church-week";
import { useSundaySelection } from "@/lib/use-today";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { MemberAvatar } from "@/modules/members/components/MemberAvatar";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { isAttendanceLocked } from "../types";
import { AttendanceDoneButton, AttendanceStateText } from "./AttendanceDoneButton";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { LeaderYoramPrayerCard } from "@/modules/yoram";
import { formatMemberRole } from "@/modules/members/roles";

function formatMD(date: string): string {
  const [, m, d] = date.split("-");
  return `${m}.${d}`;
}

function formatBirth(
  birthDate?: string,
  calendar?: string
): { md: string; lunar: boolean } | null {
  if (!birthDate) return null;
  const parts = birthDate.split("-");
  if (parts.length !== 3) return null;
  return { md: `${parts[1]}.${parts[2]}`, lunar: calendar === "음력" };
}

/** 1줄 입력: Enter 또는 포커스 이동 시 저장 */
function OneLineInput({
  value,
  placeholder,
  onCommit,
  accent = "slate",
}: {
  value: string;
  placeholder: string;
  onCommit: (text: string) => void;
  accent?: "slate" | "teal";
}) {
  const [text, setText] = useState(value);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setText(value);
  }, [value]);

  const commit = () => {
    const trimmed = text.replace(/\s+/g, " ").trim();
    if (trimmed === value.trim()) return;
    onCommit(trimmed);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1600);
  };

  return (
    <div className="relative">
      <input
        type="text"
        value={text}
        maxLength={80}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            commit();
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={placeholder}
        className={`w-full rounded-xl border bg-white pl-3.5 pr-16 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
          accent === "teal"
            ? "border-teal-300 focus:ring-teal-500/20 focus:border-teal-600"
            : "border-slate-300 focus:ring-slate-400/20 focus:border-slate-500"
        }`}
      />
      {savedFlash ? (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 text-[12px] font-bold text-emerald-700">
          <Check className="w-3.5 h-3.5" />
          저장됨
        </span>
      ) : (
        value.trim() !== "" && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-slate-400">
            보고됨
          </span>
        )
      )}
    </div>
  );
}

/**
 * 목장 리더 전용 간편 화면
 *  - 본인 담당 목장 목원만 표시 (타 목장·재정·목회 노트 비공개)
 *  - 주일 출석 원클릭 체크 / 연락처(전화·문자) / 생일 / 결석 사유·기도제목 1줄 보고
 */
export function LeaderHomeView() {
  const tx = useLabelText();
  const {
    access,
    cellGroups,
    members,
    sundayMorningAttendance,
    leaderReports,
    toggleSundayMorningAttendance,
    saveLeaderReport,
    attendanceLocks,
    setAttendanceLock,
    settings,
  } = useChurchStore();

  const groupId = access.leaderGroupId;
  const group = cellGroups.find((g) => g.id === groupId) ?? null;
  // 기본 = 이번 주일 (주일 00:00에 자동 전환), 최근 8주 최신순
  const { thisSunday, date, setDate } = useSundaySelection();
  const sundays = useMemo(() => recentChurchSundays(thisSunday, 8).reverse(), [thisSunday]);

  // 출석 완료: 본인 목장만 직접 켜고 끔 (담임목사 화면의 완료와 무관하게 언제든 수정 가능)
  const locked = isAttendanceLocked(attendanceLocks, date, "morning", groupId ?? "");

  const groupMembers = useMemo(
    () =>
      members
        .filter((m) => Boolean(groupId) && isCellRosterMember(m, groupId as string, settings))
        .sort((a, b) => {
          // 리더 → 가나다순
          const al = a.name === group?.leaderName ? 0 : 1;
          const bl = b.name === group?.leaderName ? 0 : 1;
          if (al !== bl) return al - bl;
          return a.name.localeCompare(b.name, "ko");
        }),
    [members, groupId, group?.leaderName, settings]
  );

  // 소속 장결자: 목원 목록 맨 아래 은은한 앰버 + [장결] (출석 인원·분모 제외)
  const groupAbsentees = useMemo(
    () =>
      members
        .filter(
          (m) =>
            Boolean(groupId) &&
            m.status === "장결자" &&
            m.previousGroupId === groupId
        )
        .sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [members, groupId]
  );

  const presentIds = useMemo(
    () =>
      new Set(
        sundayMorningAttendance.find((r) => r.date === date)?.memberIds ?? []
      ),
    [sundayMorningAttendance, date]
  );
  const presentCount = groupMembers.filter((m) => presentIds.has(m.id)).length;

  const absenceByMember = useMemo(() => {
    const map = new Map<string, string>();
    leaderReports.forEach((r) => {
      if (r.kind === "absence" && r.date === date && r.memberId) {
        map.set(r.memberId, r.text);
      }
    });
    return map;
  }, [leaderReports, date]);

  const prayerText =
    leaderReports.find(
      (r) => r.kind === "prayer" && r.date === date && r.groupId === groupId
    )?.text ?? "";

  const upcomingBirthdays = useMemo(
    () => getUpcomingBirthdays(groupMembers, 30),
    [groupMembers]
  );
  const absenteePresentCount = groupAbsentees.filter((m) => presentIds.has(m.id)).length;

  if (!groupId || !group) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-2">
        <Users className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="text-lg font-bold text-amber-950">
          {tx("담당 목장이 지정되지 않았습니다")}
        </h1>
        <p className="text-sm text-amber-900/80">
          담임목사에게 <strong>교회 설정 &gt; 사용자 · 권한 관리</strong>{tx("에서 담당 목장 지정을 요청해 주세요.")}
        </p>
      </div>
    );
  }

  const style = getSafeCellGroupStyle(group.color);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* 모바일 요람 실시간 기도요청 (목사님 + 리더 대상 · 미확인 1건 이상일 때만 표시) */}
      <LeaderYoramPrayerCard />

      {/* 목장 헤더 + 주일 선택 */}
      <section
        className={`rounded-2xl border bg-white shadow-sm overflow-hidden ${style.border}`}
      >
        <div className={`px-5 py-4 ${style.bg}`}>
          <p className={`text-xs font-bold ${style.text} opacity-80`}>
            {tx("내 담당 목장")}
          </p>
          <h1 className={`text-2xl font-extrabold tracking-tight ${style.text}`}>
            {group.name}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {tx("목원 ")}{groupMembers.length}{tx("명 · 리더 ")}{group.leaderName}
          </p>
        </div>
        <div className="px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-800">
              <AttendanceStateText
                done={locked}
                before="주일 오전 출석"
                after="주일 오전 출석 완료"
              />
            </p>
            <span className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold tabular-nums text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                {presentCount} / {groupMembers.length}명
              </span>
              {absenteePresentCount > 0 && (
                <span className="text-xs font-bold tabular-nums text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                  +장결 {absenteePresentCount}
                </span>
              )}
            </span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {sundays.map((s, idx) => (
              <button
                key={s}
                type="button"
                onClick={() => setDate(s)}
                className={`shrink-0 px-3.5 py-2 rounded-xl border text-[15px] font-bold tabular-nums transition-colors ${
                  date === s
                    ? "bg-teal-700 border-teal-700 text-white"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {formatMD(s)}
                {idx === 0 && (
                  <span className="ml-1 text-[11px] font-semibold opacity-80">
                    최근
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
            <p className="flex-1 min-w-[180px] text-[13px] text-slate-500 break-keep">
              {locked
                ? "고치려면 출석 완료를 한 번 더 눌러 주세요."
                : "체크를 마치면 출석 완료를 눌러 주세요."}
            </p>
            <AttendanceDoneButton
              done={locked}
              label={`${formatMD(date)} ${group.name}`}
              onChange={(next) =>
                setAttendanceLock({ date, service: "morning", groupId, locked: next })
              }
            />
          </div>
        </div>
      </section>

      {/* 다가오는 생일 */}
      {upcomingBirthdays.length > 0 && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3">
          <p className="text-sm font-bold text-rose-900 flex items-center gap-1.5 mb-1.5">
            <Cake className="w-4 h-4" />
            30일 이내 생일
          </p>
          <div className="flex flex-wrap gap-1.5">
            {upcomingBirthdays.map(
              ({ member, month, day, daysUntil, weekdayLabel }) => (
                <span
                  key={member.id}
                  className="inline-flex items-center gap-1 rounded-full bg-white border border-rose-200 px-3 py-1 text-sm font-semibold text-rose-900"
                >
                  {member.name}
                  <span className="text-xs font-medium tabular-nums text-rose-700">
                    {String(month).padStart(2, "0")}.
                    {String(day).padStart(2, "0")} ({weekdayLabel})
                    {daysUntil === 0 ? " 오늘" : ` D-${daysUntil}`}
                  </span>
                </span>
              )
            )}
          </div>
        </section>
      )}

      {/* 목장 기도제목 1줄 */}
      <section className="rounded-2xl border border-teal-200 bg-white px-4 py-3.5 space-y-2 shadow-sm">
        <p className="text-sm font-bold text-teal-900 flex items-center gap-1.5">
          <HandHeart className="w-4 h-4" />
          {formatMD(date)}{tx(" 목장 기도제목 (한 줄)")}
        </p>
        <OneLineInput
          key={`prayer-${date}`}
          accent="teal"
          value={prayerText}
          placeholder={tx("예) 김민수 집사 건강 회복, 이번 주 목장 모임 은혜")}
          onCommit={(text) =>
            saveLeaderReport({
              date,
              groupId,
              kind: "prayer",
              text,
            })
          }
        />
        <p className="text-[12px] text-slate-400">
          입력 후 Enter 또는 다른 곳을 누르면 담임목사님께 바로 전달됩니다.
        </p>
      </section>

      {/* 목원 목록 */}
      <section className="rounded-2xl border border-slate-300 bg-white shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <p className="text-sm font-bold text-slate-800">
            {tx("목원 출석 · 연락처 · 생일")}
          </p>
          <span className="text-xs text-slate-500">
            {locked ? "출석 완료" : "이름을 누르면 출석 체크"}
          </span>
        </div>

        {groupMembers.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            {tx("현재 목장에 등록된 목원이 없습니다.")}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {groupMembers.map((m) => {
              const present = presentIds.has(m.id);
              const birth = formatBirth(m.birthDate, m.birthCalendar);
              const phoneText = formatPhoneDisplay(m.phone);
              const phoneHref = m.phone ? `tel:${m.phone.replace(/[^0-9+]/g, "")}` : "";
              const smsHref = m.phone ? `sms:${m.phone.replace(/[^0-9+]/g, "")}` : "";
              const isLeader = m.name === group.leaderName;
              return (
                <li key={m.id} className="px-2 sm:px-3 py-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 sm:gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSundayMorningAttendance(date, m.id)}
                      disabled={locked}
                      aria-pressed={present}
                      className={`flex-1 min-w-0 flex items-center gap-1.5 sm:gap-3 rounded-xl border px-2 sm:px-3 py-2.5 text-left transition-colors disabled:pointer-events-none ${
                        present
                          ? "bg-teal-50 border-teal-400"
                          : locked
                          ? "bg-slate-100 border-slate-200"
                          : "bg-white border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {!locked && (
                        <span
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                            present
                              ? "bg-teal-700 border-teal-700 text-white"
                              : "bg-white border-slate-300 text-transparent"
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                      <span className="relative shrink-0">
                        <MemberAvatar member={m} size="sm" />
                        {isLeader && (
                          <span
                            title={tx("목장 리더")}
                            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-white border border-amber-200 flex items-center justify-center"
                          >
                            <Crown className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                          </span>
                        )}
                      </span>
                      {/* 1줄: 이름·직분·생일 / 2줄: 전화번호 단독 (줄바꿈 금지) */}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 min-w-0">
                          <span className="shrink-0 max-w-[5.5em] truncate text-[15px] sm:text-[16px] font-bold text-slate-900">
                            {m.name}
                          </span>
                          {m.role && (
                            <span className="min-w-0 truncate text-[12px] font-medium text-slate-500">
                              {formatMemberRole(m)}
                            </span>
                          )}
                          {birth && (
                            <span className="shrink-0 inline-flex items-center gap-0.5 whitespace-nowrap text-[12px] text-slate-500 tabular-nums">
                              <Cake className="w-3 h-3 text-rose-400" />
                              {birth.md}
                              {birth.lunar && (
                                <span className="text-[10px] text-slate-400">음</span>
                              )}
                            </span>
                          )}
                        </span>
                        {phoneText && (
                          <span className="block whitespace-nowrap text-[13px] text-slate-500 tabular-nums">
                            {phoneText}
                          </span>
                        )}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      <a
                        href={phoneHref || undefined}
                        aria-label={`${m.name} 전화`}
                        className={`w-[38px] h-[38px] sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center ${
                          m.phone
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-slate-200 bg-slate-50 text-slate-300 pointer-events-none"
                        }`}
                      >
                        <Phone className="w-[18px] h-[18px]" />
                      </a>
                      <a
                        href={smsHref || undefined}
                        aria-label={`${m.name} 문자`}
                        className={`w-[38px] h-[38px] sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center ${
                          m.phone
                            ? "border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100"
                            : "border-slate-200 bg-slate-50 text-slate-300 pointer-events-none"
                        }`}
                      >
                        <MessageSquare className="w-[18px] h-[18px]" />
                      </a>
                    </div>
                  </div>

                  {!present && (
                    <OneLineInput
                      key={`absence-${date}-${m.id}`}
                      value={absenceByMember.get(m.id) ?? ""}
                      placeholder={`${m.name} 결석 사유 한 줄 (예: 감기, 출장, 연락 안 됨)`}
                      onCommit={(text) =>
                        saveLeaderReport({
                          date,
                          groupId,
                          memberId: m.id,
                          kind: "absence",
                          text,
                        })
                      }
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {groupAbsentees.length > 0 && (
          <div className="border-t border-dashed border-amber-200 bg-amber-50/30 px-3 py-3 space-y-2">
            <p className="flex items-center justify-between text-[13px]">
              <span className="font-bold text-amber-800">장결자 {groupAbsentees.length}명</span>
              <span className="text-amber-700/80">이름을 보며 챙겨 주세요 · 출석률 분모 제외</span>
            </p>
            <ul className="space-y-2">
              {groupAbsentees.map((m) => {
                const present = presentIds.has(m.id);
                const phoneHref = m.phone ? `tel:${m.phone.replace(/[^0-9+]/g, "")}` : "";
                return (
                  <li key={m.id} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSundayMorningAttendance(date, m.id)}
                      disabled={locked}
                      aria-pressed={present}
                      className={`flex-1 min-w-0 flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:pointer-events-none ${
                        present
                          ? "bg-amber-100/80 border-amber-400"
                          : locked
                          ? "bg-slate-100 border-slate-200"
                          : "bg-amber-50/70 border-amber-200 hover:bg-amber-100/60"
                      }`}
                    >
                      {!locked && (
                        <span
                          className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                            present
                              ? "bg-amber-500 border-amber-500 text-white"
                              : "bg-white border-amber-300 text-transparent"
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                      <MemberAvatar member={m} size="sm" />
                      <span className="min-w-0 flex items-center gap-1.5 text-[16px] font-bold text-amber-950">
                        <span className="truncate">{m.name}</span>
                        <span className="shrink-0 text-[11px] font-extrabold px-1.5 py-px rounded border bg-amber-50 text-amber-800 border-amber-200">
                          장결
                        </span>
                        <span className="text-xs font-medium text-amber-700/80">{formatMemberRole(m)}</span>
                      </span>
                    </button>
                    <a
                      href={phoneHref || undefined}
                      aria-label={`${m.name} 전화`}
                      className={`w-11 h-11 shrink-0 rounded-xl border flex items-center justify-center ${
                        m.phone
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-slate-200 bg-slate-50 text-slate-300 pointer-events-none"
                      }`}
                    >
                      <Phone className="w-[18px] h-[18px]" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
