"use client";

import React, { useState } from "react";
import {
  CloudOff,
  History,
  Loader2,
  LogIn,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { useAuth } from "@/modules/auth/AuthProvider";

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

/**
 * 클라우드 저장 상태 상단 고정 경고 바
 *  - 저장 실패: 임시 보관 안내 + [지금 다시 저장] (세션 만료면 재로그인 안내)
 *  - 새로고침·재접속 전 미전송 대기열이 남아 있으면: 서버 데이터로 덮어쓰지 않고 [다시 저장] / [버리기] 선택
 */
export function CloudSaveBanner({
  edgeClassName = "-mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8",
}: {
  /** 바깥 여백을 상쇄해 화면 폭 전체로 붙이는 클래스 (셸마다 다름) */
  edgeClassName?: string;
}) {
  const { cloud, dataMode } = useChurchStore();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);

  if (dataMode !== "cloud") return null;

  if (cloud.recovery) {
    const rec = cloud.recovery;
    return (
      <div
        data-ro-ignore
        className={`no-print sticky top-14 lg:top-0 z-[44] ${edgeClassName} mb-4 py-3 bg-amber-50 border-y border-amber-300 shadow-sm`}
      >
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <History className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-amber-950">
                이전 접속에서 클라우드에 저장되지 못한 변경 {rec.count}건이 이 기기에
                안전하게 임시 보관되어 있습니다.
              </p>
              <p className="text-xs text-amber-900/90 mt-0.5 break-words">
                보관 시각 {formatTime(rec.savedAt)} · 서버 데이터로 덮어쓰지 않았습니다.
                [지금 다시 저장]을 누르면 보관된 입력이 서버에 다시 저장됩니다.
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => cloud.applyRecovery()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              지금 다시 저장
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `임시 보관된 미전송 변경 ${rec.count}건을 버립니다.\n버린 내용은 되돌릴 수 없습니다. 계속할까요?`
                  )
                ) {
                  cloud.discardRecovery();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              버리기
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cloud.saveState !== "error") return null;

  const isAuth = cloud.errorKind === "auth";
  const isLock = cloud.errorKind === "lock";
  const isNetwork = cloud.errorKind === "network";

  return (
    <div
      data-ro-ignore
      role="alert"
      className={`no-print sticky top-14 lg:top-0 z-[44] ${edgeClassName} mb-4 py-3 bg-rose-600 text-white shadow-md`}
    >
      <div className="flex flex-col md:flex-row md:items-center gap-2.5">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {isNetwork ? (
            <CloudOff className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <TriangleAlert className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-extrabold">
              클라우드 저장에 실패했습니다. 입력 내용은 안전하게 임시 보관 중입니다.
            </p>
            <p className="text-xs text-rose-50/95 mt-0.5 break-words">
              {isAuth
                ? "로그인 세션이 만료되었습니다. 다시 로그인하면 임시 보관된 내용을 다시 저장할 수 있습니다. (창을 닫아도 이 기기에 보관됩니다)"
                : isLock
                ? "결재 완료(확인 잠금)된 월의 재정 내역이 포함되어 서버가 저장을 거부했습니다. 담임목사 잠금 해제 후 다시 저장하거나, 미전송분을 버리고 서버 데이터로 다시 불러오세요."
                : isNetwork
                ? "인터넷 연결이 끊겼습니다. 연결이 돌아오면 자동으로 다시 저장합니다."
                : `서버 오류로 저장하지 못했습니다. 잠시 후 자동으로 다시 시도합니다.`}
              {cloud.pendingCount > 0 && ` · 미전송 ${cloud.pendingCount}건`}
            </p>
            {cloud.error && !isNetwork && (
              <p className="text-[11px] text-rose-100/80 mt-0.5 break-all line-clamp-2">
                {cloud.error}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {isAuth ? (
            <button
              type="button"
              onClick={() => void auth.signOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-xs font-extrabold"
            >
              <LogIn className="w-3.5 h-3.5" />
              다시 로그인
            </button>
          ) : (
            <button
              type="button"
              onClick={() => cloud.retry()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-xs font-extrabold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              지금 다시 저장
            </button>
          )}
          {isLock && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (
                  !window.confirm(
                    "아직 서버에 저장되지 않은 변경을 모두 버리고 서버 데이터로 다시 불러옵니다.\n버린 내용은 되돌릴 수 없습니다. 계속할까요?"
                  )
                ) {
                  return;
                }
                setBusy(true);
                try {
                  await cloud.discardPendingAndReload();
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/60 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              미전송분 버리고 서버 데이터 불러오기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
