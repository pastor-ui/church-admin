import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MANAGED_INSTALL } from "@/lib/managed-install";

/**
 * 앱 서버 전용 Supabase 클라이언트 (비밀 키 사용 — "use client" 파일에서 불러오지 않습니다)
 *  - 설치 단추로 만든 교회에서만 씁니다. 그 밖에는 null 을 돌려줍니다.
 */
const SERVER_AUTH_OPTIONS = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";

export function getSupabaseAdmin(): SupabaseClient | null {
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!MANAGED_INSTALL || !supabaseUrl() || !secretKey) return null;
  return createClient(supabaseUrl(), secretKey, SERVER_AUTH_OPTIONS);
}

/** 이메일·비밀번호가 맞으면 사용자 id, 아니면 null */
export async function verifyPassword(email: string, password: string): Promise<string | null> {
  const publicKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();
  const client = createClient(supabaseUrl(), publicKey, SERVER_AUTH_OPTIONS);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  return error ? null : data.user.id;
}
