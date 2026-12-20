import React, { Suspense } from "react";
import { SettingsView } from "@/modules/settings";

export default function SettingsPage() {
  // SettingsView 가 ?tab= 주소를 읽으므로(useSearchParams) Suspense 경계 필요
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          교회 설정 화면을 불러오는 중입니다...
        </div>
      }
    >
      <SettingsView />
    </Suspense>
  );
}
