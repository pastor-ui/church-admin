"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Smartphone } from "lucide-react";
import { YORAM_DEPLOY_URL } from "@/lib/managed-install";

const COLLAPSED_KEY = "church-admin-yoram-install-collapsed";

/** 설치 단추로 만든 교회: 요람 앱을 같은 저장소에 이어서 만드는 안내 (접어 두면 기기에 기억) */
export function YoramInstallCard() {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(localStorage.getItem(COLLAPSED_KEY) !== "1");
  }, []);
  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, open ? "1" : "0");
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
        <Smartphone className="w-5 h-5 text-teal-700 shrink-0" />
        <span className="flex-1 text-sm font-bold text-teal-950">성도용 요람 앱 만들기</span>
        <ChevronDown
          className={`w-4 h-4 text-teal-700 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-700 leading-relaxed break-keep">
            <li>
              아래 단추를 누르고 <strong>Create</strong>를 누릅니다.
            </li>
            <li>
              Supabase 옆의 <strong>Add</strong>를 누르면 목록이 나옵니다. <strong>Existing Database</strong>
              라고 적힌 줄의 <strong>Connect</strong>를 누르고, 이어서{" "}
              <strong>Acknowledge and Continue</strong>, <strong>Connect Project</strong>를 차례로 누릅니다. 새로 만드는 줄의 Add는 누르지 않습니다.
            </li>
            <li>
              &quot;자료가 바뀔 수 있다&quot;는 영어 안내가 보여도 괜찮습니다. 요람을 설치해도 교적 자료는
              그대로입니다.
            </li>
            <li>
              1~5분 뒤 <strong>Visit</strong>를 눌러 열리는 주소를 성도님들께 알려 주시면 됩니다.
            </li>
          </ol>
          <a
            href={YORAM_DEPLOY_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold"
          >
            요람 앱 만들기
            <ExternalLink className="w-4 h-4" />
          </a>
          <p className="text-xs text-slate-500 break-keep">이미 만드셨다면 제목을 눌러 접어 두세요.</p>
        </div>
      )}
    </section>
  );
}
