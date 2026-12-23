"use client";

import React from "react";
import { Smartphone } from "lucide-react";
import { YORAM_DEPLOY_URL } from "@/lib/managed-install";
import { SetupCard, SetupLink, SetupSteps } from "./SetupCard";

/** 설치 단추로 만든 교회: 요람 앱을 같은 저장소에 이어서 만드는 안내 */
export function YoramInstallCard() {
  return (
    <SetupCard
      title="성도용 요람 앱 만들기"
      icon={Smartphone}
      storageKey="church-admin-yoram-install-collapsed"
    >
      <SetupSteps>
        <li>
          아래 단추를 누르고 <strong>Create</strong>를 누릅니다.
        </li>
        <li>
          Supabase 옆의 <strong>Add</strong>를 누르면 목록이 나옵니다. <strong>Existing Database</strong>
          라고 적힌 줄의 <strong>Connect</strong>를 누르고, 이어서{" "}
          <strong>Acknowledge and Continue</strong>, <strong>Connect Project</strong>를 차례로 누릅니다. 새로
          만드는 줄의 Add는 누르지 않습니다.
        </li>
        <li>
          &quot;자료가 바뀔 수 있다&quot;는 영어 안내가 보여도 괜찮습니다. 요람을 설치해도 교적 자료는
          그대로입니다.
        </li>
        <li>
          1~5분 뒤 <strong>Visit</strong>를 눌러 열리는 주소를 성도님들께 알려 주시면 됩니다.
        </li>
      </SetupSteps>
      <SetupLink href={YORAM_DEPLOY_URL}>요람 앱 만들기</SetupLink>
    </SetupCard>
  );
}
