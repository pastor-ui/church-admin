"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginScreen } from "@/modules/auth/components/LoginScreen";
import { useAuth } from "@/modules/auth/AuthProvider";
import { getHomePath } from "@/modules/auth/permissions";

/**
 * /login — 로컬 모드: 4종 권한 미리보기(테스트용 권한 전환) 입장 화면
 *          클라우드 모드: 이미 로그인된 상태면 권한별 첫 화면으로 이동
 * (AppShell 이 이 경로는 사이드바 없이 단독으로 표시합니다)
 */
export default function LoginPage() {
  const router = useRouter();
  const { mode, status, effectiveRoles } = useAuth();
  const alreadySignedIn = mode === "cloud" && status === "ready";

  useEffect(() => {
    if (alreadySignedIn) router.replace(getHomePath(effectiveRoles));
  }, [alreadySignedIn, effectiveRoles, router]);

  if (alreadySignedIn) return null;
  return <LoginScreen />;
}
