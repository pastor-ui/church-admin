"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Upload,
  RotateCcw,
  Database,
  CheckCircle2,
  AlertCircle,
  History,
  Camera,
  ShieldCheck,
  Clock,
} from "lucide-react";
import {
  getTodayISO,
  useChurchStore,
  type CloudRestoreSource,
} from "@/lib/mock-store";
import {
  formatBackupTimestamp,
  resolveMilestoneBackups,
  type AutoBackupEntry,
} from "@/lib/auto-backup";
import { CloudMigrationCard } from "./CloudMigrationCard";
import { CloudRestoreModal } from "./CloudRestoreModal";

export function BackupDataTab() {
  const {
    members,
    visitations,
    offerings,
    expenses,
    sundayMorningAttendance,
    autoBackups,
    createManualBackupSnapshot,
    restoreFromAutoBackup,
    exportAllDataJson,
    importAllDataJson,
    resetSampleData,
    dataMode,
  } = useChurchStore();
  const isCloud = dataMode === "cloud";
  // 클라우드 모드: 서버 최신 데이터와 비교하는 안전 복원 창으로 진행
  const [restoreSource, setRestoreSource] = useState<CloudRestoreSource | null>(
    null
  );

  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const jsonSnapshot = exportAllDataJson();
  const sizeKb = (new Blob([jsonSnapshot]).size / 1024).toFixed(1);

  const milestoneSlots = useMemo(
    () => resolveMilestoneBackups(autoBackups),
    [autoBackups]
  );

  const preRestoreEntry = useMemo(
    () => autoBackups.find((b) => b.kind === "pre_restore") ?? null,
    [autoBackups]
  );

  const manualSnapshots = useMemo(
    () =>
      autoBackups
        .filter((b) => b.kind === "manual")
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    [autoBackups]
  );

  const todayAutoBackup = useMemo(() => {
    const today = getTodayISO();
    return (
      autoBackups.find((b) => b.kind === "daily" && b.dateKey === today) ?? null
    );
  }, [autoBackups]);

  const handleSaveManualPoint = () => {
    createManualBackupSnapshot(
      `수동 기준점 (${formatBackupTimestamp(new Date().toISOString())})`
    );
    setFeedback({
      ok: true,
      message:
        "현재 교적·재정 상태가 기준점 스냅샷으로 안전하게 저장되었습니다.",
    });
  };

  const handleRestoreEntry = (entry: AutoBackupEntry, slotLabel: string) => {
    if (isCloud) {
      setRestoreSource({
        label: `${entry.label ?? slotLabel} (${slotLabel})`,
        backupTime: entry.savedAt,
        jsonText: entry.jsonPayload,
      });
      return;
    }
    const safetyNote =
      entry.kind === "pre_restore"
        ? "복원 직전에 자동 저장해 두었던 임시백업 상태로 다시 되돌립니다."
        : "복원을 실행해도 현재 상태가 '복원 직전 자동 임시백업'에 먼저 자동 보관되므로 언제든 다시 되돌릴 수 있습니다.";

    if (
      !window.confirm(
        `[${slotLabel}] (${formatBackupTimestamp(
          entry.savedAt
        )})\n활동 성도 ${entry.summary.activeMemberCount}명 · 헌금 ${
          entry.summary.offeringCount
        }건 · 지출 ${
          entry.summary.expenseCount
        }건 시점으로 복원하시겠습니까?\n\n※ ${safetyNote}`
      )
    ) {
      return;
    }

    const res = restoreFromAutoBackup(entry.id);
    setFeedback(res);
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([jsonSnapshot], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `church-admin-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      ok: true,
      message: `전체 데이터 백업 파일(church-admin-backup-${getTodayISO()}.json)을 다운로드했습니다.`,
    });
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      if (isCloud) {
        let exportedAt: string | null = null;
        try {
          const parsed = JSON.parse(text) as { exportedAt?: unknown };
          exportedAt =
            typeof parsed.exportedAt === "string" ? parsed.exportedAt : null;
        } catch {
          setFeedback({
            ok: false,
            message:
              "JSON 파일을 읽는 중 오류가 발생했습니다. 파일 형식을 확인해 주세요.",
          });
          return;
        }
        setRestoreSource({
          label: `백업 파일 ${file.name}`,
          backupTime: exportedAt,
          jsonText: text,
        });
        return;
      }
      const result = importAllDataJson(text);
      setFeedback(result);
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleReset = () => {
    if (isCloud) return;
    if (
      window.confirm(
        "현재 데이터를 모두 지우고 초기 가상 샘플 데이터로 초기화하시겠습니까?"
      )
    ) {
      resetSampleData();
      setFeedback({
        ok: true,
        message: "기본 가상 샘플 데이터로 안전하게 초기화되었습니다.",
      });
    }
  };

  return (
    <div className="space-y-5">
      {restoreSource && (
        <CloudRestoreModal
          source={restoreSource}
          onClose={() => setRestoreSource(null)}
          onDone={(res) => setFeedback(res)}
        />
      )}
      {isCloud && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900 leading-relaxed flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            클라우드 모드 복원은 실행 직전 서버 최신 데이터와 먼저 비교하고, 현재 서버
            상태를 <strong>복원 직전 서버 자동 백업</strong>에 저장한 뒤{" "}
            <strong>안전 병합 복원(서버 최신 입력 보존)</strong>을 기본으로 진행합니다.
          </span>
        </div>
      )}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            feedback.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          {feedback.message}
        </div>
      )}

      {/* 0. 하이브리드 저장소: 로컬 → 클라우드 업로드(마이그레이션) */}
      <CloudMigrationCard />

      {/* 1. 시점별 자동 백업 복원 (1일 전 · 1주 전 · 2주 전 + 복원 직전 이중 안전장치) */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  시점별 자동 백업 복원
                </h2>
                {todayAutoBackup && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 tabular-nums">
                    <ShieldCheck className="w-3 h-3" />
                    오늘 자동 백업됨 ({formatBackupTimestamp(todayAutoBackup.savedAt)})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                데이터 변경 시 일자별로 자동 보관되며, 복원 실행 시 현재 상태가{" "}
                <strong>복원 직전 자동 임시백업</strong>에 먼저 안전 저장됩니다
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveManualPoint}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            현재 상태 스냅샷 저장
          </button>
        </div>

        {/* 복원 직전 자동 임시백업 슬롯 (복원을 한 번이라도 실행한 경우 상단 노출) */}
        {preRestoreEntry && (
          <div className="rounded-xl bg-amber-50/80 border border-amber-300 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-amber-950">
                  {preRestoreEntry.label ?? "복원 직전 자동 임시백업"} 보관 중
                </span>
                <span className="text-xs text-amber-800 tabular-nums">
                  ({formatBackupTimestamp(preRestoreEntry.savedAt)})
                </span>
              </div>
              <p className="text-xs text-amber-900/90 tabular-nums">
                활동 성도 {preRestoreEntry.summary.activeMemberCount}명 · 헌금{" "}
                {preRestoreEntry.summary.offeringCount}건 · 지출{" "}
                {preRestoreEntry.summary.expenseCount}건
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                handleRestoreEntry(
                  preRestoreEntry,
                  preRestoreEntry.label ?? "복원 직전 자동 임시백업"
                )
              }
              className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-2xs transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              복원 직전 상태로 되돌리기
            </button>
          </div>
        )}

        {/* 핵심 3대 복원 시점 카드: 1일 전 · 1주 전 · 2주 전 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {milestoneSlots.map((slot) => {
            const targetEntry = slot.matched ?? slot.nearestFallback;
            const isExactWindow = Boolean(slot.matched);

            return (
              <div
                key={slot.key}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  isExactWindow
                    ? "bg-white border-slate-300 shadow-2xs"
                    : "bg-slate-50/80 border-slate-300"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {slot.title}
                      </h3>
                      <p className="text-xs text-slate-500">{slot.subtitle}</p>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                        isExactWindow
                          ? "bg-teal-50 text-teal-800 border-teal-200"
                          : "bg-slate-200/70 text-slate-600 border-slate-300"
                      }`}
                    >
                      {isExactWindow
                        ? `${slot.actualDaysAgo}일 전 보관본`
                        : "누적 대기 중"}
                    </span>
                  </div>

                  {isExactWindow && slot.matched ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 space-y-1">
                      <p className="text-xs font-bold text-slate-700 flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-teal-600" />
                        {formatBackupTimestamp(slot.matched.savedAt)}
                      </p>
                      <p className="text-xs text-slate-600 font-semibold tabular-nums">
                        활동 성도{" "}
                        <strong className="text-slate-900">
                          {slot.matched.summary.activeMemberCount}명
                        </strong>{" "}
                        · 헌금{" "}
                        <strong className="text-slate-900">
                          {slot.matched.summary.offeringCount}건
                        </strong>{" "}
                        · 지출{" "}
                        <strong className="text-slate-900">
                          {slot.matched.summary.expenseCount}건
                        </strong>
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 space-y-1 text-xs text-slate-500 leading-relaxed">
                      <p>
                        아직 {slot.title} 경과 백업이 누적되기 전입니다. (앱 사용
                        일수가 쌓이면 자동 활성화)
                      </p>
                      {targetEntry && (
                        <p className="text-[11px] text-slate-600 font-semibold tabular-nums pt-0.5">
                          가장 가까운 백업:{" "}
                          {formatBackupTimestamp(targetEntry.savedAt)} (활동{" "}
                          {targetEntry.summary.activeMemberCount}명 · 헌금{" "}
                          {targetEntry.summary.offeringCount}건 · 지출{" "}
                          {targetEntry.summary.expenseCount}건)
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!targetEntry}
                  onClick={() => {
                    if (targetEntry) {
                      handleRestoreEntry(
                        targetEntry,
                        isExactWindow
                          ? `${slot.title} (${slot.subtitle})`
                          : `${slot.title} 대체 최근 유효 백업`
                      );
                    }
                  }}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    isExactWindow
                      ? "bg-teal-700 hover:bg-teal-800 text-white shadow-2xs"
                      : targetEntry
                      ? "bg-white hover:bg-slate-100 text-slate-700 border border-slate-300"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isExactWindow
                    ? "이 시점으로 복원"
                    : targetEntry
                    ? "가장 가까운 백업으로 복원"
                    : "보관된 백업 없음"}
                </button>
              </div>
            );
          })}
        </div>

        {/* 수동 저장한 기준점 목록 */}
        {manualSnapshots.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <p className="text-xs font-bold text-slate-700">
              직접 찍어 둔 수동 스냅샷 기준점
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {manualSnapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate tabular-nums">
                      {formatBackupTimestamp(snap.savedAt)} 기준점
                    </p>
                    <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                      활동 성도 {snap.summary.activeMemberCount}명 · 헌금{" "}
                      {snap.summary.offeringCount}건 · 지출{" "}
                      {snap.summary.expenseCount}건
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreEntry(snap, "수동 저장 기준점")}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-teal-50 border border-slate-300 hover:border-teal-400 text-xs font-bold text-slate-800 shrink-0"
                  >
                    이 시점으로 복원
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. 현재 데이터 요약 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              저장소 현황 (로컬 localStorage · 스키마 v6)
            </h2>
            <p className="text-xs text-slate-500">
              4단계에서 Supabase 클라우드 DB로 그대로 이관 가능한 JSON 구조로
              보관 중입니다
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 tabular-nums">
          {[
            { label: "전체 교적", value: `${members.length}명` },
            { label: "심방 기록", value: `${visitations.length}건` },
            {
              label: "주일 출석일",
              value: `${sundayMorningAttendance.length}주`,
            },
            { label: "수입 내역", value: `${offerings.length}건` },
            { label: "지출 내역", value: `${expenses.length}건` },
            { label: "데이터 크기", value: `${sizeKb} KB` },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-slate-50 border border-slate-300 p-3 text-center"
            >
              <p className="text-xs text-slate-500">{stat.label}</p>
              <p className="text-base font-extrabold text-slate-900 mt-1">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. JSON 파일 수동 내보내기 / 불러오기 */}
      <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          외부 JSON 파일 백업 및 복원
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4 space-y-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                전체 데이터 파일로 내보내기 (PC 보관용)
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                교적, 목회 노트, 심방, 출석, 수입·지출, 영수증 대장, 교회 설정을
                하나의 JSON 파일로 내려받습니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              JSON 백업 파일 다운로드
            </button>
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-50/60 p-4 space-y-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                백업 파일 불러오기 (복원)
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                기존에 내려받은 JSON 백업 파일을 선택해 데이터를 복원합니다.
                이전 버전 백업 파일도 자동으로 최신 형식으로 변환됩니다.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 transition-colors cursor-pointer shadow-sm">
              <Upload className="w-4 h-4" />
              JSON 파일 선택하여 복원
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 샘플 초기화는 로컬(체험) 모드 전용 — 클라우드 운영 모드에서는 버튼 자체를 숨김 */}
        {!isCloud && (
        <div className="pt-3 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-700">
              가상 샘플 데이터 초기화
            </p>
            <p className="text-xs text-slate-500">
              테스트 중 수정한 내역을 모두 지우고 초기 가상 샘플로 되돌립니다.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            샘플 데이터로 초기화
          </button>
        </div>
        )}
      </section>
    </div>
  );
}
