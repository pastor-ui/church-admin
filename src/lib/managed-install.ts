import type { WeekBasis } from "./church-week";

/**
 * 설치 단추로 만든 교회인지 (빌드할 때 next.config.ts 가 정해 굳히는 값)
 *  - true : 첫 화면에서 교회 이름과 담임목사 계정을 만들고, 가입은 앱 서버(/api/signup)를 거칩니다.
 *  - false: 연결 값을 직접 붙여 넣어 설치한 교회 — 기존 가입 방식 그대로 동작합니다.
 */
export const MANAGED_INSTALL = process.env.NEXT_PUBLIC_MANAGED_INSTALL === "1";

export interface SetupStatus {
  /** 담임목사 계정이 이미 있는지 */
  claimed: boolean;
  /** 첫 담임목사 계정을 지금 만들 수 있는지 (설치 후 3일) */
  open: boolean;
  /** 저장소가 서울이 아닌 곳에 만들어졌는지 (첫 계정을 만들기 전에만 알려 줌) */
  outsideSeoul: boolean;
}

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
  /** 첫 담임목사 계정을 만들 때만 보냄 */
  churchName?: string;
  /** 첫 화면에서 고른 재정 주간 기준 (교회 이름과 함께만 보냄) */
  weekBasis?: WeekBasis;
}

/** 요람 앱 설치 화면 주소 — 교적 앱과 같은 저장소(Supabase)를 고르게 합니다 */
export const YORAM_DEPLOY_URL =
  "https://vercel.com/new/clone?" +
  new URLSearchParams({
    "repository-url": "https://github.com/pastor-ui/church-yoram",
    "project-name": "church-yoram",
    "repository-name": "church-yoram",
    stores: JSON.stringify([
      {
        type: "integration",
        integrationSlug: "supabase",
        productSlug: "supabase",
        protocol: "storage",
        allowConnectExistingProduct: true,
      },
    ]),
  }).toString();
