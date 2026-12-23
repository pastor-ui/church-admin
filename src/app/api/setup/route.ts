import { NextResponse } from "next/server";
import type { SetupStatus } from "@/lib/managed-install";
import { getSupabaseAdmin } from "@/lib/supabase/server-admin";

export const dynamic = "force-dynamic";

const SEOUL_REGION = "ap-northeast-2";

/** 저장소 접속 주소(aws-0-지역.pooler.supabase.com)에 적힌 지역이 서울이 아닌지. 읽지 못하면 false */
function isOutsideSeoul(): boolean {
  const region = process.env.POSTGRES_URL_NON_POOLING?.match(
    /@aws-\d+-([a-z0-9-]+)\.pooler\.supabase\.com/,
  )?.[1];
  return region !== undefined && region !== SEOUL_REGION;
}

/** 설치 단추로 만든 교회: 첫 담임목사 계정이 있는지 · 지금 만들 수 있는지 */
export async function GET() {
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ message: "사용하지 않는 기능입니다." }, { status: 404 });

  const { data, error } = await admin.rpc("app_setup_status");
  if (error) {
    return NextResponse.json({ message: "교회 자료 저장소에 연결하지 못했습니다." }, { status: 503 });
  }
  const claimed = data.claimed === true;
  const status: SetupStatus = {
    claimed,
    open: data.open === true,
    outsideSeoul: !claimed && isOutsideSeoul(),
  };
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
