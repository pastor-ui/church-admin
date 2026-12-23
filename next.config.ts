import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    // 설치 단추로 연결한 저장소가 있을 때만 1. 직접 설치한 교회는 빈 값으로 굳어 기존 방식 그대로 동작합니다.
    NEXT_PUBLIC_MANAGED_INSTALL:
      process.env.POSTGRES_URL_NON_POOLING && process.env.SUPABASE_SECRET_KEY ? "1" : "",
  },
};

export default nextConfig;
