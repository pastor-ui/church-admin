"use client";

import React, { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App route error:", error);
  }, [error]);

  return (
    <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-8 text-center space-y-4 max-w-lg mx-auto my-12">
      <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-extrabold text-slate-900">
          화면을 불러오는 중 일시적인 오류가 발생했습니다
        </h2>
        <p className="text-sm text-slate-500">
          개발 서버가 재시작되었거나 캐시가 갱신되었을 수 있습니다. 아래 버튼으로
          다시 불러와 주세요.
        </p>
      </div>
      <div className="flex items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold"
        >
          <RotateCcw className="w-4 h-4" />
          다시 시도
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
        >
          페이지 새로고침
        </button>
      </div>
    </div>
  );
}
