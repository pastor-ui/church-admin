"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useChurchStore, type MemberUpsertPayload } from "@/lib/mock-store";
import type { Member } from "../types";
import { MemberDetailDrawer } from "./MemberDetailDrawer";
import { MemberFormModal } from "./MemberFormModal";

interface MemberNoteHostValue {
  /** 현재 화면 위에 그 성도의 목회 노트 패널을 엽니다 (페이지 이동 없음) */
  openMemberNote: (memberId: string) => void;
  /** 목회 노트 패널이 열려 있는지 — 아래에 깔린 팝업이 ESC 를 가로채지 않게 할 때 사용 */
  isNoteOpen: boolean;
}

const MemberNoteHostContext = createContext<MemberNoteHostValue | null>(null);

/** 이 화면에서 목회 노트를 제자리로 열 수 있으면 그 기능을, 아니면 null 을 돌려줍니다 */
export function useInPageMemberNote(): MemberNoteHostValue | null {
  return useContext(MemberNoteHostContext);
}

/**
 * 심방 관리와 같은 방식의 제자리 목회 노트 패널.
 * 감싼 화면 위에 `MemberDetailDrawer` 와 성도 정보 수정 창을 띄우고,
 * 닫으면 아래 화면(탭·기간·필터·검색어·스크롤)이 그대로 남습니다.
 */
export function MemberNoteHostProvider({ children }: { children: React.ReactNode }) {
  const { members, cellGroups, ministryTeams, addMember, updateMember, deleteMember } =
    useChurchStore();
  const [noteMemberId, setNoteMemberId] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const noteMember = noteMemberId ? members.find((m) => m.id === noteMemberId) ?? null : null;
  const openMemberNote = useCallback((memberId: string) => setNoteMemberId(memberId), []);
  const value = useMemo(
    () => ({ openMemberNote, isNoteOpen: noteMember !== null }),
    [openMemberNote, noteMember]
  );

  const handleSave = (payload: MemberUpsertPayload, editingId?: string) => {
    if (editingId) {
      updateMember(editingId, payload);
      setToast(`${payload.name} 성도님 정보가 수정되었습니다.`);
    } else {
      addMember(payload);
    }
    setEditingMember(null);
  };

  const handleDelete = (memberId: string) => {
    deleteMember(memberId);
    setEditingMember(null);
    if (noteMemberId === memberId) setNoteMemberId(null);
    setToast("성도 정보가 영구 삭제되었습니다.");
  };

  return (
    <MemberNoteHostContext.Provider value={value}>
      {children}
      {/* 화면 안의 다른 팝업(소그룹 출석 상세 등) 위로 올라오도록 한 층 위에 둠 */}
      <div className="relative z-[60]">
        <MemberDetailDrawer
          member={noteMember}
          onClose={() => setNoteMemberId(null)}
          onEdit={(m) => setEditingMember(m)}
          onSelectMember={(nextId) => setNoteMemberId(nextId)}
        />
        <MemberFormModal
          isOpen={Boolean(editingMember)}
          editingMember={editingMember}
          allMembers={members}
          cellGroups={cellGroups}
          ministryTeams={ministryTeams}
          onClose={() => setEditingMember(null)}
          onSave={handleSave}
          onDelete={handleDelete}
          onSyncFamilyAddress={(familyIds, nextAddress) => {
            familyIds.forEach((fid) => updateMember(fid, { address: nextAddress }));
          }}
        />
        {toast && (
          <div className="no-print fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            {toast}
          </div>
        )}
      </div>
    </MemberNoteHostContext.Provider>
  );
}
