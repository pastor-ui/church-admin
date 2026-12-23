"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  useChurchStore,
  type CloudRestoreSource,
} from "@/lib/mock-store";
import type {
  CloudRestorePlan,
  RestoreMode,
} from "@/lib/supabase/restore-merge";
import { formatBackupTimestamp } from "@/lib/auto-backup";

interface Props {
  source: CloudRestoreSource;
  onClose: () => void;
  onDone: (result: { ok: boolean; message: string }) => void;
}

/**
 * 클라우드 모드 안전 복원 창
 *  ① 실행 직전 서버 최신 데이터를 다시 읽어 백업과 비교 → 경고 요약
 *  ② 실행 시 현재 서버 전체 데이터를 '복원 직전 서버 자동 백업' 슬롯에 먼저 저장
 *  ③ 안전 병합 복원(기본) / 전체 덮어쓰기 복원(담임목사 + 삭제 건수 확인 체크)
 */
export function CloudRestoreModal({ source, onClose, onDone }: Props) {
  const { access, prepareCloudRestore, executeCloudRestore } = useChurchStore();
  const [phase, setPhase] = useState<"loading" | "ready" | "running" | "error">(
    "loading"
  );
  const [plan, setPlan] = useState<CloudRestorePlan | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [mode, setMode] = useState<RestoreMode>("merge");
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const canOverwrite = access.isAdmin && !access.isPreviewing;

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await prepareCloudRestore(source);
      if (!active) return;
      if (res.ok) {
        setPlan(res.plan);
        setPhase("ready");
      } else {
        setMessage(res.message);
        setPhase("error");
      }
    })();
    return () => {
      active = false;
    };
    // 창을 연 시점에 1회만 비교
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    if (!plan) return;
    if (mode === "overwrite" && (!canOverwrite || !confirmOverwrite)) return;
    setPhase("running");
    setMessage(null);
    const res = await executeCloudRestore(plan, mode, source);
    if (res.replan) {
      setPlan(res.replan);
      setConfirmOverwrite(false);
      setMessage(res.message);
      setPhase("ready");
      return;
    }
    if (!res.ok) {
      setMessage(res.message);
      setPhase("ready");
      return;
    }
    onDone(res);
    onClose();
  };

  const newerTotal = plan ? plan.totals.serverOnly + plan.totals.serverNewer : 0;

  return (
    <div className="fixed inset-0 lg:left-64 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
              클라우드 안전 복원
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 break-words">
              {source.label}
              {source.backupTime
                ? ` · 백업 시점 ${formatBackupTimestamp(source.backupTime)}`
                : " · 백업 시점 정보 없음(충돌 시 항상 서버 최신 우선)"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === "running"}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {phase === "loading" && (
            <div className="py-10 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
              Supabase 서버의 최신 데이터를 다시 불러와 백업과 비교하는 중…
            </div>
          )}

          {phase === "error" && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              {message}
            </div>
          )}

          {plan && phase !== "loading" && phase !== "error" && (
            <>
              {message && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {message}
                </div>
              )}

              {/* ① 서버 최신 데이터 사전 비교 경고 요약 */}
              <div
                className={`rounded-2xl border px-4 py-3.5 space-y-3 ${
                  newerTotal > 0
                    ? "border-amber-300 bg-amber-50/80"
                    : "border-emerald-200 bg-emerald-50/70"
                }`}
              >
                <p
                  className={`text-sm font-extrabold flex items-start gap-2 ${
                    newerTotal > 0 ? "text-amber-950" : "text-emerald-900"
                  }`}
                >
                  {newerTotal > 0 ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  {newerTotal > 0
                    ? `백업 이후 서버에 새로 추가 ${plan.totals.serverOnly}건 · 더 최신으로 수정 ${plan.totals.serverNewer}건이 있습니다.`
                    : "백업 이후 서버에 새로 추가·수정된 기록이 없습니다."}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {plan.categories.map((c) => (
                    <div
                      key={c.key}
                      className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2 text-xs tabular-nums"
                    >
                      <p className="font-bold text-slate-900">{c.label}</p>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">
                        서버 신규{" "}
                        <strong className={c.serverOnly ? "text-amber-800" : ""}>
                          {c.serverOnly}
                        </strong>{" "}
                        · 서버 최신 수정{" "}
                        <strong className={c.serverNewer ? "text-amber-800" : ""}>
                          {c.serverNewer}
                        </strong>{" "}
                        · 백업에만 있음{" "}
                        <strong className={c.backupOnly ? "text-teal-800" : ""}>
                          {c.backupOnly}
                        </strong>
                        {c.backupReverted > 0 && (
                          <>
                            {" "}
                            · 백업 값으로 되돌림 <strong>{c.backupReverted}</strong>
                          </>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed tabular-nums">
                  현재 서버: 헌금 {plan.serverSummary.offerings}건 · 지출{" "}
                  {plan.serverSummary.expenses}건 · 교적 {plan.serverSummary.members}명 ·
                  출석 {plan.serverSummary.attendance}주 · 심방{" "}
                  {plan.serverSummary.visitations}건
                  <br />
                  백업 파일: 헌금 {plan.backupSummary.offerings}건 · 지출{" "}
                  {plan.backupSummary.expenses}건 · 교적 {plan.backupSummary.members}명 ·
                  출석 {plan.backupSummary.attendance}주 · 심방{" "}
                  {plan.backupSummary.visitations}건
                </p>
                {plan.lockedMonths.length > 0 && (
                  <p className="text-[11px] font-semibold text-slate-700">
                    결재 완료(확인 잠금)된 {plan.lockedMonths.join(", ")} 재정 내역은 두 방식
                    모두 현재 서버 상태 그대로 유지됩니다.
                  </p>
                )}
              </div>

              {/* ③ 복원 방식 이원화 */}
              <div className="space-y-2.5">
                <label
                  className={`block rounded-2xl border-2 px-4 py-3 cursor-pointer ${
                    mode === "merge"
                      ? "border-teal-600 bg-teal-50/60"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={mode === "merge"}
                      onChange={() => setMode("merge")}
                      className="mt-1"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        안전 병합 복원 (서버 최신 입력 보존){" "}
                        <span className="text-[11px] font-bold text-teal-700">[기본]</span>
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        백업 이후 서버에 새로 입력되거나 더 최신으로 수정된 헌금·지출·교적
                        기록은 삭제하지 않고 그대로 유지하면서, 백업에만 있는 누락·과거 데이터{" "}
                        <strong>{plan.totals.backupOnly}건</strong>을 병합 복원합니다.
                      </p>
                    </div>
                  </div>
                </label>

                {canOverwrite && (
                  <label
                    className={`block rounded-2xl border-2 px-4 py-3 cursor-pointer ${
                      mode === "overwrite"
                        ? "border-rose-500 bg-rose-50/60"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="restore-mode"
                        checked={mode === "overwrite"}
                        onChange={() => setMode("overwrite")}
                        className="mt-1"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-rose-800">
                          전체 덮어쓰기 복원 (서버 최신 기록 삭제 포함)
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          서버를 백업 시점과 똑같이 만듭니다. 백업 이후 서버에 입력된{" "}
                          <strong className="text-rose-700">
                            {plan.overwriteDeleteCount}건이 삭제
                          </strong>
                          되고{" "}
                          <strong className="text-rose-700">
                            {plan.overwriteRevertCount}건이 백업 값으로 되돌아갑니다
                          </strong>
                          . (담임목사 전용)
                        </p>
                        {mode === "overwrite" && (
                          <label className="mt-2 flex items-start gap-2 text-xs font-bold text-rose-800">
                            <input
                              type="checkbox"
                              checked={confirmOverwrite}
                              onChange={(e) => setConfirmOverwrite(e.target.checked)}
                              className="mt-0.5"
                            />
                            서버 최신 기록 {plan.overwriteDeleteCount}건 삭제 ·{" "}
                            {plan.overwriteRevertCount}건 되돌림을 확인했으며 전체 덮어쓰기에
                            동의합니다.
                          </label>
                        )}
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                ② 실행하면 현재 서버의 최신 전체 데이터가 먼저{" "}
                <strong>복원 직전 서버 자동 백업</strong> 슬롯에 저장되어, 언제든
                [복원 직전 상태로 되돌리기]로 즉시 되돌릴 수 있습니다.
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={phase === "running"}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700"
          >
            닫기
          </button>
          {plan && (phase === "ready" || phase === "running") && (
            <button
              type="button"
              onClick={() => void run()}
              disabled={
                phase === "running" || (mode === "overwrite" && !confirmOverwrite)
              }
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white disabled:opacity-50 ${
                mode === "overwrite"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-teal-700 hover:bg-teal-800"
              }`}
            >
              {phase === "running" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              {mode === "overwrite" ? "전체 덮어쓰기 복원 실행" : "안전 병합 복원 실행"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
