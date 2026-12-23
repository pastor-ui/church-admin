"use client";

import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { useAuth } from "../AuthProvider";
import { ChangePasswordModal } from "./ChangePasswordModal";

/** 교회 설정 > 사용자 · 권한 맨 아래: 로그인한 본인 계정의 비밀번호 변경 (열람 전용 계정도 사용) */
export function MyPasswordCard() {
  const { dataMode } = useChurchStore();
  const { isPreviewing, user } = useAuth();
  const [open, setOpen] = useState(false);
  if (dataMode !== "cloud" || isPreviewing) return null;
  return (
    <section
      data-ro-ignore
      className="mt-5 rounded-2xl bg-white border border-slate-300 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-slate-900">내 비밀번호</h2>
        <p className="text-[13px] text-slate-500 break-keep">
          지금 로그인한 {user?.name ?? "내"} 계정의 비밀번호를 바꿉니다.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <KeyRound className="w-4 h-4 text-slate-400" />
        비밀번호 변경
      </button>
      <ChangePasswordModal open={open} onClose={() => setOpen(false)} />
    </section>
  );
}
