import { NextResponse } from "next/server";
import type { SignupRequest } from "@/lib/managed-install";
import { PASSWORD_MIN_LENGTH } from "@/modules/auth/types";
import { getSupabaseAdmin, verifyPassword } from "@/lib/supabase/server-admin";

export const dynamic = "force-dynamic";

const reply = (status: number, message: string) => NextResponse.json({ message }, { status });
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

/**
 * 설치 단추로 만든 교회의 가입 처리
 *  - 새 Supabase 저장소는 인증 메일이 켜져 있지만 기본 메일은 교회 직분자에게 도착하지 않습니다.
 *    그래서 앱 서버가 인증이 끝난 계정으로 만들고, 승인은 담임목사가 합니다.
 *  - 담임목사가 아직 없으면 교회 이름 · 재정 주간 기준과 함께 첫 담임목사 계정을 만듭니다. 그 뒤에는 모두 승인 대기입니다.
 */
export async function POST(request: Request) {
  const admin = getSupabaseAdmin();
  if (!admin) return reply(404, "사용하지 않는 기능입니다.");

  const body = (await request.json().catch(() => null)) as Partial<SignupRequest> | null;
  const email = clean(body?.email, 254).toLowerCase();
  const name = clean(body?.name, 30);
  const churchName = clean(body?.churchName, 60);
  const weekBasis = body?.weekBasis === "sun-sat" ? "sun-sat" : "mon-sun";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^\S+@\S+\.\S+$/.test(email)) return reply(400, "이메일 주소 형식을 확인해 주세요.");
  if (name.length < 2) return reply(400, "이름(실명)을 2자 이상 입력해 주세요.");
  if (password.length < PASSWORD_MIN_LENGTH) {
    return reply(400, `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`);
  }

  const { data: status, error: statusError } = await admin.rpc("app_setup_status");
  if (statusError) return reply(503, "교회 자료 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  const isFirst = status.claimed !== true;
  if (isFirst && !churchName) return reply(400, "교회 이름을 입력해 주세요.");
  if (isFirst && status.open !== true) {
    return reply(403, "설치한 지 3일이 지나 첫 계정 만들기가 닫혔습니다. Vercel에서 다시 배포(Redeploy)하면 열립니다.");
  }
  if (!isFirst && status.accepting !== true) {
    return reply(429, "사용 신청이 너무 많이 들어와 잠시 받지 않습니다. 담임목사님께 알려 주세요.");
  }

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, full_name: name, display_name: name },
  });
  let userId = created?.user?.id ?? null;
  if (error) {
    if (error.code === "email_exists") {
      // 첫 계정을 만들던 중 끊긴 경우: 같은 비밀번호를 아는 본인이면 이어서 진행
      userId = isFirst ? await verifyPassword(email, password) : null;
      if (!userId) return reply(409, "이미 신청(가입)된 이메일입니다. 로그인 탭에서 로그인해 주세요.");
    } else if (error.code === "weak_password") {
      return reply(400, "비밀번호가 너무 쉽습니다. 영문·숫자를 섞어 주세요.");
    } else {
      return reply(502, "계정을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  }

  if (isFirst) {
    const { data: claimed, error: claimError } = await admin.rpc("app_claim_first_pastor", {
      p_user_id: userId,
      p_church_name: churchName,
      p_week_basis: weekBasis,
    });
    if (claimError) return reply(502, "계정을 마무리하지 못했습니다. 같은 내용으로 한 번 더 눌러 주세요.");
    if (!claimed) return reply(409, "다른 분이 먼저 담임목사 계정을 만들었습니다. 이 계정은 승인 대기로 등록되었습니다.");
  }
  return NextResponse.json({ ok: true });
}
