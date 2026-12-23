"use client";

import React, { useState } from "react";
import { useYoramSessions } from "../use-yoram-sessions";
import { YoramSessionTimes } from "./YoramSessionTimes";

/** 성도 정보 창의 요람 인증 칸: 인증한 때·마지막으로 쓴 때 표시와 `인증 모두 끊기` (저장 버튼과 상관없이 바로 적용) */
export function YoramSessionCut({
  memberId,
  memberName,
}: {
  memberId: string;
  memberName: string;
}) {
  const { sessions, loadError, cut } = useYoramSessions();
  const [step, setStep] = useState<"idle" | "confirm" | "cutting">("idle");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const mine = (sessions ?? []).filter((s) => s.member_id === memberId);

  const handleCut = async () => {
    setStep("cutting");
    setResult(await cut(memberId));
    setStep("idle");
  };

  return (
    <div className="pt-2.5 border-t border-slate-200 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-slate-800">
          요람 인증{mine.length > 0 && ` ${mine.length}건`}
        </p>
        {step === "idle" && mine.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setStep("confirm");
            }}
            className="shrink-0 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 border border-rose-200 bg-white hover:bg-rose-50 whitespace-nowrap"
          >
            인증 모두 끊기
          </button>
        )}
      </div>
      {loadError ? (
        <p className="text-xs text-rose-700 break-keep">{loadError}</p>
      ) : sessions === null ? (
        <p className="text-xs text-slate-500">확인하는 중…</p>
      ) : mine.length === 0 ? (
        <p className="text-xs text-slate-500 break-keep">
          지금 요람에 인증된 휴대폰이 없습니다.
        </p>
      ) : (
        <div>
          {mine.map((s) => (
            <YoramSessionTimes key={s.created_at} session={s} />
          ))}
        </div>
      )}

      {step !== "idle" && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 space-y-2.5">
          <p className="text-xs text-rose-900 leading-relaxed break-keep">
            <strong>{memberName} 성도의 요람 인증을 모두 끊을까요?</strong> 지금
            쓰는 휴대폰도 함께 끊깁니다. 이름 · 휴대폰 번호 · 생년월일로 다시
            인증하면 바로 쓸 수 있습니다.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={step === "cutting"}
              onClick={() => setStep("idle")}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-white disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="button"
              disabled={step === "cutting"}
              onClick={() => void handleCut()}
              className="px-3 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60"
            >
              {step === "cutting" ? "끊는 중…" : "모두 끊기"}
            </button>
          </div>
        </div>
      )}

      {result && (
        <p
          role="status"
          className={`text-xs font-semibold break-keep ${
            result.ok ? "text-teal-800" : "text-rose-700"
          }`}
        >
          {result.text}
        </p>
      )}
    </div>
  );
}
