"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, type LucideIcon } from "lucide-react";

/** 설치 뒤 한 번만 하는 일을 안내하는 카드 (접어 두면 기기에 기억) */
export function SetupCard({
  title,
  icon: Icon,
  storageKey,
  children,
}: {
  title: string;
  icon: LucideIcon;
  storageKey: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(localStorage.getItem(storageKey) !== "1");
  }, [storageKey]);
  const toggle = () => {
    localStorage.setItem(storageKey, open ? "1" : "0");
    setOpen(!open);
  };

  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 sm:p-5">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center gap-2.5 text-left"
      >
        <Icon className="w-5 h-5 text-teal-700 shrink-0" />
        <span className="flex-1 text-sm font-bold text-teal-950">{title}</span>
        <ChevronDown
          className={`w-4 h-4 text-teal-700 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          {children}
          <p className="text-xs text-slate-500 break-keep">이미 하셨다면 제목을 눌러 접어 두세요.</p>
        </div>
      )}
    </section>
  );
}

export function SetupSteps({ children }: { children: React.ReactNode }) {
  return (
    <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-700 leading-relaxed break-keep">
      {children}
    </ol>
  );
}

export function SetupLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold"
    >
      {children}
      <ExternalLink className="w-4 h-4" />
    </a>
  );
}
