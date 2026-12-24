"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { NotebookPen, X } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { useEscapeKey } from "@/lib/use-escape-key";
import { getSafeCellGroupStyle } from "@/modules/groups";
import { getMemberAffiliation } from "@/modules/groups/affiliation";
import { useInPageMemberNote } from "@/modules/members/components/MemberNoteHost";
import { MemberYearAttendancePanel } from "./MemberYearAttendancePanel";
import { formatMemberRole } from "@/modules/members/roles";

interface MemberYearAttendanceModalProps {
  memberId: string | null;
  year?: number;
  onClose: () => void;
}

/** 성도 이름을 눌렀을 때 여는 개인별 연간 출석표 팝업 */
export function MemberYearAttendanceModal({
  memberId,
  year,
  onClose,
}: MemberYearAttendanceModalProps) {
  const router = useRouter();
  const inPageNote = useInPageMemberNote();
  const { members, cellGroups, settings } = useChurchStore();
  const member = memberId ? members.find((m) => m.id === memberId) : undefined;
  useEscapeKey(onClose, Boolean(member));

  if (!member) return null;
  const affiliation = getMemberAffiliation(member, cellGroups, settings);
  const style = getSafeCellGroupStyle(affiliation.color);

  return (
    <div
      data-ro-ignore
      className="no-print fixed inset-0 lg:left-64 z-[55] flex items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${member.name} 개인별 연간 출석표`}
        className="w-full max-w-3xl max-h-[92dvh] bg-slate-100 rounded-2xl border border-slate-300 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="bg-white border-b border-slate-300 px-4 py-3 flex items-center gap-2 shrink-0">
          <h2 className="text-lg font-extrabold text-slate-900 whitespace-nowrap">{member.name}</h2>
          <span className="text-sm text-slate-500 whitespace-nowrap">{formatMemberRole(member)}</span>
          <span
            className={`min-w-0 truncate px-2 py-0.5 rounded-lg border text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
          >
            {affiliation.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <MemberYearAttendancePanel
            key={member.id}
            member={member}
            initialYear={year}
            printLabel="개인 출석표 인쇄"
            actions={
              <button
                type="button"
                onClick={() => {
                  // 출석 통계·보고서처럼 제자리 목회 노트가 있는 화면: 이 팝업만 닫고 그 자리에서 열기
                  if (inPageNote) {
                    onClose();
                    inPageNote.openMemberNote(member.id);
                    return;
                  }
                  router.push(`/members?memberId=${encodeURIComponent(member.id)}`);
                }}
                className="h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold whitespace-nowrap"
              >
                <NotebookPen className="w-4 h-4 shrink-0" />
                목회노트 열기
              </button>
            }
          />
        </div>
      </div>
    </div>
  );
}
