"use client";

import React from "react";
import { LeaderHomeView } from "@/modules/attendance/components/LeaderHomeView";

/**
 * /my-group — 목장 리더 겸직 계정(열람 전용·재정 담당자 + 목장 리더)의 `내 목장` 화면
 *  - 목장 리더 단독 계정은 AppShell 의 간편 셸에서 같은 화면(LeaderHomeView)을 봅니다.
 *  - 접근은 canAccessPath(목장 리더 권한 보유)로 제한, 쓰기는 이 화면에서만 출석·리더 보고 허용
 */
export default function MyGroupPage() {
  return <LeaderHomeView />;
}
