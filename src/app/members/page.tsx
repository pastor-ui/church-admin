import React, { Suspense } from "react";
import { MembersView } from "@/modules/members";

export default function MembersPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          교적 정보를 불러오는 중입니다...
        </div>
      }
    >
      <MembersView />
    </Suspense>
  );
}
