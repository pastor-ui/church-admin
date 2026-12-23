"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { AUTO_UPDATE_URLS } from "@/lib/auto-update";
import { SetupCard, SetupLink, SetupSteps } from "./SetupCard";

/** 설치 단추로 만든 교회: 새 버전 자동으로 받기를 켜는 안내 */
export function AutoUpdateCard() {
  if (!AUTO_UPDATE_URLS) return null;
  return (
    <SetupCard
      title="새 버전 자동으로 받기"
      icon={RefreshCw}
      storageKey="church-admin-auto-update-collapsed"
    >
      <p className="text-sm text-slate-700 leading-relaxed break-keep">
        한 번만 켜 두면 새 기능과 고친 내용을 매주 화요일 새벽에 저절로 받습니다. 성도·재정 자료는 그대로입니다.
      </p>
      <SetupSteps>
        <li>
          먼저{" "}
          <a
            href="https://github.com/login"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-teal-800 underline"
          >
            GitHub에 로그인
          </a>
          합니다. 설치할 때 쓴 계정이어야 합니다. 로그인하지 않으면 404 화면이 나옵니다.
        </li>
        <li>아래 단추를 누르면 GitHub 화면이 열립니다. 내용은 미리 적혀 있으니 고치지 않습니다.</li>
        <li>
          오른쪽 위 초록색 <strong>Commit changes…</strong>를 누르고, 작은 창에서{" "}
          <strong>Commit changes</strong>를 한 번 더 누르면 끝입니다.
        </li>
        <li>요람 앱도 만드셨다면 요람 단추도 똑같이 합니다.</li>
      </SetupSteps>
      <div className="flex flex-wrap gap-2">
        <SetupLink href={AUTO_UPDATE_URLS.admin}>교적 앱 켜기</SetupLink>
        <SetupLink href={AUTO_UPDATE_URLS.yoram}>요람 앱 켜기</SetupLink>
      </div>
    </SetupCard>
  );
}
