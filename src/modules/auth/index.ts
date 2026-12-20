import type { AuthUser } from "./types";

export * from "./types";

/**
 * 1단계 기본 로그인 사용자 정보 (향후 Supabase Auth로 교체 예정)
 */
export const DEFAULT_AUTH_USER: AuthUser = {
  id: "user-pastor-1",
  name: "담임목사",
  title: "목회 관리자",
  role: "pastor",
  roles: ["pastor"],
  churchName: "우리교회",
};
