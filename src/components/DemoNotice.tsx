import React from "react";
import { DATA_MODE } from "@/lib/supabase/client";

/**
 * 체험용 안내 띠 (화면 맨 위)
 *  - 데이터베이스를 연결하지 않은 로컬 체험 모드에만 나옴. 설치한 교회의 앱(클라우드 모드)에는 나오지 않음
 *  - 인쇄물에는 찍히지 않음
 */
export function DemoNotice() {
  if (DATA_MODE !== "local") return null;
  return (
    <p
      role="note"
      className="no-print border-b border-amber-300 bg-amber-100 px-4 sm:px-6 lg:px-8 py-2.5 text-sm font-medium leading-relaxed text-amber-950 break-keep"
    >
      <strong className="font-extrabold">체험용입니다.</strong> 적은 내용은 이 브라우저에만 남고 사라질 수
      있습니다. 실제 자료는 우리 교회 앱을 설치한 뒤 입력해 주세요.
    </p>
  );
}
