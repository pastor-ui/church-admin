import React, { Suspense } from "react";
import { AttendanceView } from "@/modules/attendance";

export default function AttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-400">
          출석 체크 화면을 불러오는 중입니다...
        </div>
      }
    >
      <AttendanceView />
    </Suspense>
  );
}
