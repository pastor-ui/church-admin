"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import type { Member } from "../types";
import { formatMemberRole } from "../roles";

interface MemberPhotoLightboxProps {
  member: Pick<Member, "name" | "role" | "status" | "photoDataUrl"> | null;
  groupLabel?: string;
  onClose: () => void;
}

export function MemberPhotoLightbox({
  member,
  groupLabel,
  onClose,
}: MemberPhotoLightboxProps) {
  useCloseOnBack(Boolean(member?.photoDataUrl), onClose);
  useEffect(() => {
    if (!member) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [member, onClose]);

  if (!member || !member.photoDataUrl) return null;

  const isDeceased = member.status === "소천";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${member.name} 프로필 사진 확대 보기`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-md w-full rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="text-base font-extrabold text-slate-900 truncate">
              {isDeceased ? `故 ${member.name}` : member.name}
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              {formatMemberRole(member)}
            </span>
            {groupLabel && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200">
                {groupLabel}
              </span>
            )}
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

        <div className="bg-slate-900/95 p-4 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={member.photoDataUrl}
            alt={`${member.name} 큰 프로필 사진`}
            className={`max-h-[72vh] w-auto max-w-full rounded-xl object-contain shadow-lg ${
              isDeceased ? "grayscale opacity-90" : ""
            }`}
          />
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-center text-xs text-slate-500">
          배경을 클릭하거나 <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold text-slate-700">ESC</kbd>를 누르면 닫힙니다
        </div>
      </div>
    </div>
  );
}
