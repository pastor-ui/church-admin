"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, FolderInput } from "lucide-react";

/** `분류 이동` 버튼 + 바로 아래 말풍선 카드 — 바깥 클릭·Esc 로 닫힘 */
export function MoveCategoryPopover({
  itemName,
  currentGroup,
  targetGroups,
  open,
  target,
  error,
  paused,
  onOpen,
  onClose,
  onTargetChange,
  onSubmit,
}: {
  itemName: string;
  currentGroup: string;
  targetGroups: string[];
  open: boolean;
  target: string;
  error: string | null;
  /** 확인창이 떠 있는 동안에는 바깥 클릭·Esc 로 닫지 않음 */
  paused: boolean;
  onOpen: () => void;
  onClose: () => void;
  onTargetChange: (groupName: string) => void;
  onSubmit: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  /** 좁은 화면에서 왼쪽으로 넘치는 만큼 오른쪽으로 당김 (px) */
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const wrap = wrapRef.current;
      const card = cardRef.current;
      if (!wrap || !card) return;
      const left = wrap.getBoundingClientRect().right - card.offsetWidth;
      setShift(Math.max(0, 12 - left));
    };
    fit();
    cardRef.current?.scrollIntoView({ block: "nearest" });
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

  useEffect(() => {
    if (!open || paused) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, paused, onClose]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={open ? onClose : onOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${itemName} 분류 이동`}
        title="다른 대분류로 옮기기"
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${
          open
            ? "border-teal-400 bg-teal-50 text-teal-800"
            : "border-slate-300 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-800"
        }`}
      >
        <FolderInput className="w-3.5 h-3.5" />
        분류 이동
      </button>
      {open && (
        <div
          ref={cardRef}
          role="dialog"
          aria-label={`${itemName} 소속 대분류 이동`}
          style={{ right: -shift }}
          className="absolute top-full mt-1.5 z-30 w-60 scroll-mb-24 lg:scroll-mb-4 rounded-xl border border-slate-300 bg-white p-3 shadow-lg space-y-2.5 text-left"
        >
          <p className="text-xs font-bold text-slate-800">소속 대분류 이동</p>
          <select
            value={target}
            autoFocus
            aria-label="이동할 대분류"
            onChange={(e) => onTargetChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            <option value="" disabled>
              {currentGroup} (현재)
            </option>
            {targetGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          {error && (
            <p role="alert" className="text-[11.5px] leading-snug font-semibold text-rose-600 break-keep">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100"
            >
              취소
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={!target}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Check className="w-3.5 h-3.5" />
              이동 저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
