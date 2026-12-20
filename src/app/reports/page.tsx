"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LegacyReportsRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "attendance") {
      router.replace("/attendance-reports");
    } else if (tabParam === "receipts") {
      router.replace("/tax-receipts?tab=receipts");
    } else if (tabParam === "stipend") {
      router.replace("/tax-receipts?tab=stipend");
    } else if (tabParam === "settlement") {
      router.replace("/finance-reports?tab=settlement");
    } else {
      router.replace("/finance-reports");
    }
  }, [router, searchParams]);

  return (
    <div className="py-16 text-center text-sm text-slate-500">
      재정 보고서 화면으로 이동하는 중입니다...
    </div>
  );
}

export default function LegacyReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-400">
          페이지를 이동하는 중입니다...
        </div>
      }
    >
      <LegacyReportsRedirect />
    </Suspense>
  );
}
