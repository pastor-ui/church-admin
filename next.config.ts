import type { NextConfig } from "next";
import { version } from "./package.json";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    // 프로그램·버전 정보 창에 보이는 버전 (배포 날짜. main 에 올릴 때마다 package.json 에서 바꿉니다)
    NEXT_PUBLIC_APP_VERSION: version,
    // 설치 단추로 연결한 저장소가 있을 때만 1. 직접 설치한 교회는 빈 값으로 굳어 기존 방식 그대로 동작합니다.
    NEXT_PUBLIC_MANAGED_INSTALL:
      process.env.POSTGRES_URL_NON_POOLING && process.env.SUPABASE_SECRET_KEY ? "1" : "",
    // 이 앱의 코드가 들어 있는 GitHub 저장소 (새 버전 자동으로 받기를 켜는 주소에 씁니다)
    NEXT_PUBLIC_REPO_OWNER: process.env.VERCEL_GIT_REPO_OWNER ?? "",
    NEXT_PUBLIC_REPO_NAME: process.env.VERCEL_GIT_REPO_SLUG ?? "",
    NEXT_PUBLIC_REPO_BRANCH: process.env.VERCEL_GIT_COMMIT_REF ?? "",
  },
};

export default nextConfig;
