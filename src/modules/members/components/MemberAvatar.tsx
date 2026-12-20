"use client";

import React from "react";
import type { Member } from "../types";

const INITIAL_PALETTES = [
  "bg-teal-100 text-teal-800 border-teal-200",
  "bg-sky-100 text-sky-800 border-sky-200",
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200",
  "bg-amber-100 text-amber-800 border-amber-200",
  "bg-rose-100 text-rose-800 border-rose-200",
  "bg-violet-100 text-violet-800 border-violet-200",
];

function getInitialPalette(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % INITIAL_PALETTES.length;
  }
  return INITIAL_PALETTES[Math.abs(hash) % INITIAL_PALETTES.length];
}

interface MemberAvatarProps {
  member: Pick<Member, "name" | "status" | "photoDataUrl">;
  size?: "sm" | "md" | "list" | "lg" | "drawer";
  className?: string;
}

/**
 * 교적 표준 3:4 세로 비율(aspect-[3/4], 단정한 둥근 직사각형) 프로필 사진 / 이니셜 카드
 */
export function MemberAvatar({
  member,
  size = "sm",
  className = "",
}: MemberAvatarProps) {
  const safeName = member?.name || "성";
  const isDeceased = member?.status === "소천";
  const photoUrl =
    typeof member?.photoDataUrl === "string" &&
    member.photoDataUrl.startsWith("data:image/")
      ? member.photoDataUrl
      : undefined;

  const sizeClass =
    size === "drawer"
      ? "w-[96px] h-[128px] text-3xl sm:w-24 sm:h-32 rounded-xl"
      : size === "lg"
      ? "w-16 aspect-[3/4] text-xl rounded-xl"
      : size === "list"
      ? "w-[50px] h-[66px] text-lg rounded-lg"
      : size === "md"
      ? "w-11 aspect-[3/4] text-base rounded-lg"
      : "w-8 aspect-[3/4] text-xs rounded-lg";

  if (photoUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={photoUrl}
        alt={`${safeName} 프로필 사진`}
        className={`${sizeClass} object-cover shrink-0 border border-slate-300 shadow-2xs ${
          isDeceased ? "grayscale opacity-85" : ""
        } ${className}`}
      />
    );
  }

  const palette = isDeceased
    ? "bg-slate-200 text-slate-600 border-slate-300"
    : getInitialPalette(safeName);

  return (
    <div
      className={`${sizeClass} ${palette} border font-extrabold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {isDeceased ? "故" : safeName.slice(0, 1)}
    </div>
  );
}
