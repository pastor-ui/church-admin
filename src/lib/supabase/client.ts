import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

/**
 * 하이브리드(이중 저장소) 분기 기준:
 *  - NEXT_PUBLIC_SUPABASE_URL 과 공개 키(아래 둘 중 하나)가 모두 있으면 → 클라우드 모드
 *      NEXT_PUBLIC_SUPABASE_ANON_KEY        : 직접 붙여 넣어 설치한 교회
 *      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : 설치 단추로 만든 교회 (Vercel 이 자동으로 넣음)
 *  - 하나라도 없으면 → 기존 localStorage 모드 (오프라인·타 교회 단독 배포)
 *
 * NEXT_PUBLIC_* 값은 빌드 시점에 리터럴로 치환되어야 하므로 아래처럼 직접 참조합니다.
 */
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ""
).trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export type DataMode = "local" | "cloud";
export const DATA_MODE: DataMode = isSupabaseConfigured ? "cloud" : "local";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return cachedClient;
}
