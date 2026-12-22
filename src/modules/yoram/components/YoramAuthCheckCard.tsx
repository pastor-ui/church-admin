"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  UserCheck,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { getYoramVisibility, type Member } from "@/modules/members/types";

const BIRTH_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 요람 공개 활동 성도 중 전화번호 또는 생년월일이 누락된 인원 수 계산 (서브 탭 배지 공용) */
export function countIncompleteYoramAuthMembers(members: readonly Member[]): number {
  let count = 0;
  for (const m of members) {
    if ((m.status !== "출석" && m.status !== "새가족") || !getYoramVisibility(m).visible) {
      continue;
    }
    const phoneDigits = (m.phone ?? "").replace(/[^0-9]/g, "");
    const missingPhone = phoneDigits.length < 8;
    const missingBirth = !BIRTH_DATE_RE.test((m.birthDate ?? "").trim());
    if (missingPhone || missingBirth) count += 1;
  }
  return count;
}

/**
 * 교인 요람 인증 사전 점검 카드
 *  - 활동 성도(출석·새가족) 중 요람 공개(yoramVisible !== false) 대상에서
 *    휴대폰 번호 또는 생년월일이 비어 있어 본인 인증이 불가능한 성도를 자동 집계합니다.
 */
export function YoramAuthCheckCard() {
  const { members, cellGroups } = useChurchStore();
  const [expanded, setExpanded] = useState(true);

  const { totalEligible, readyCount, incompleteList } = useMemo(() => {
    const groupNameById = new Map(cellGroups.map((g) => [g.id, g.name]));
    const activeVisible = members.filter(
      (m) =>
        (m.status === "출석" || m.status === "새가족") &&
        getYoramVisibility(m).visible
    );

    const incomplete = activeVisible
      .map((m) => {
        const phoneDigits = (m.phone ?? "").replace(/[^0-9]/g, "");
        const missingPhone = phoneDigits.length < 8;
        const missingBirth = !BIRTH_DATE_RE.test((m.birthDate ?? "").trim());
        return {
          member: m,
          groupName:
            m.status === "새가족"
              ? "새가족"
              : groupNameById.get(m.cellGroupId) ?? "소속 없음",
          missingPhone,
          missingBirth,
        };
      })
      .filter((item) => item.missingPhone || item.missingBirth)
      .sort((a, b) => a.member.name.localeCompare(b.member.name, "ko"));

    return {
      totalEligible: activeVisible.length,
      readyCount: activeVisible.length - incomplete.length,
      incompleteList: incomplete,
    };
  }, [members, cellGroups]);

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              incompleteList.length > 0
                ? "bg-amber-50 text-amber-700"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            <UserCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              6. 교인 요람 인증 사전 점검
            </h3>
            <p className="text-xs text-slate-500 break-keep">
              요람 앱은 <strong>이름 · 휴대폰 번호 · 생년월일 6자리</strong>로 성도 본인을 확인합니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
            공개 활동 성도 {totalEligible}명
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-800 tabular-nums whitespace-nowrap">
            인증 가능 {readyCount}명
          </span>
          {incompleteList.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-1 text-xs font-bold text-amber-900 tabular-nums whitespace-nowrap">
              <AlertTriangle className="w-3.5 h-3.5" />
              보완 필요 {incompleteList.length}명
            </span>
          )}
        </div>
      </div>

      {incompleteList.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          모든 요람 공개 활동 성도의 휴대폰 번호와 생년월일이 등록되어 있습니다.
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 overflow-hidden">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-amber-50/80 transition-colors"
          >
            <span className="text-xs sm:text-sm font-bold text-amber-950 break-keep">
              휴대폰 번호 또는 생년월일이 비어 있어 인증이 불가한 성도 {incompleteList.length}명
              <span className="font-normal text-amber-800/80 ml-1.5">
                (이름을 누르면 바로 교적 수정으로 이동합니다)
              </span>
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-amber-700 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-amber-700 shrink-0" />
            )}
          </button>

          {expanded && (
            <ul className="divide-y divide-amber-200/70 border-t border-amber-200 bg-white max-h-80 overflow-y-auto">
              {incompleteList.map(({ member, groupName, missingPhone, missingBirth }) => (
                <li key={member.id}>
                  <Link
                    href={`/members?memberId=${encodeURIComponent(member.id)}&edit=1`}
                    className="flex items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-teal-50/50 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-slate-900">
                        {member.name}
                      </span>
                      {member.role && (
                        <span className="text-xs text-slate-500">
                          {member.role}
                        </span>
                      )}
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 whitespace-nowrap">
                        {groupName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {missingPhone && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                          전화번호 누락
                        </span>
                      )}
                      {missingBirth && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          생년월일 누락
                        </span>
                      )}
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
