"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Loader2,
} from "lucide-react";
import {
  readLocalStoreSnapshot,
  snapshotContainsSampleData,
  summarizeStoreData,
  useChurchStore,
  type LocalSnapshotSummary,
} from "@/lib/mock-store";
import { TABLE_LABELS, type UploadProgress } from "@/lib/supabase/cloud-sync";

/**
 * 백업·자료 탭: 로컬 데이터 → 클라우드 업로드(마이그레이션)
 *  - 로컬 모드: 연결 방법 안내 (버튼 비활성)
 *  - 클라우드 모드 + 담임목사: 이 브라우저 localStorage 의 기존 데이터를 Supabase 로 일괄 업로드
 *    (같은 ID 는 덮어쓰기, 클라우드에만 있는 데이터는 삭제하지 않음)
 */
export function CloudMigrationCard() {
  const { dataMode, access, cloud, migrateLocalToCloud } = useChurchStore();
  const [summary, setSummary] = useState<LocalSnapshotSummary | null>(null);
  // 로컬 데이터가 체험용 가상 샘플이면 운영 클라우드 업로드 차단
  const [hasSample, setHasSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const isCloud = dataMode === "cloud";
  const canUpload = isCloud && access.isAdmin && !access.isPreviewing;

  useEffect(() => {
    const local = readLocalStoreSnapshot();
    setSummary(local ? summarizeStoreData(local) : null);
    setHasSample(local ? snapshotContainsSampleData(local) : false);
  }, []);

  const handleUpload = async () => {
    if (!canUpload || busy || hasSample) return;
    if (
      !window.confirm(
        "이 브라우저에 저장된 로컬 데이터를 클라우드(Supabase)로 업로드합니다.\n\n" +
          "· 같은 항목(ID)은 로컬 내용으로 덮어씁니다.\n" +
          "· 클라우드에만 있는 데이터는 삭제되지 않습니다.\n\n계속하시겠습니까?"
      )
    ) {
      return;
    }
    setBusy(true);
    setResult(null);
    setProgress(null);
    try {
      const res = await migrateLocalToCloud((p) => setProgress(p));
      setResult(res);
    } catch (e) {
      setResult({
        ok: false,
        message: `업로드 중 오류: ${e instanceof Error ? e.message : String(e)}`,
      });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isCloud ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-500"
            }`}
          >
            {isCloud ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              로컬 데이터 → 클라우드 업로드 (마이그레이션)
            </h2>
            <p className="text-xs text-slate-500">
              {isCloud
                ? `클라우드 모드 · Supabase 연결됨${
                    cloud.lastSyncedAt ? " · 실시간 동기화 중" : ""
                  }`
                : "로컬 모드 · .env.local 에 Supabase 주소·키가 없어 이 브라우저에만 저장 중"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleUpload}
          disabled={!canUpload || busy || !summary || hasSample}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-sky-700 text-white hover:bg-sky-800 disabled:bg-slate-300 disabled:cursor-not-allowed shadow-sm"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CloudUpload className="w-4 h-4" />
          )}
          {busy ? "업로드 중…" : "로컬 데이터 클라우드 업로드"}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 leading-relaxed">
        {summary ? (
          <>
            이 브라우저의 로컬 데이터: 성도 <strong>{summary.members}</strong>명 ·
            심방 <strong>{summary.visitations}</strong>건 · 헌금{" "}
            <strong>{summary.offerings}</strong>건 · 지출{" "}
            <strong>{summary.expenses}</strong>건 · 주일 출석{" "}
            <strong>{summary.attendanceRecords}</strong>주일
          </>
        ) : (
          "이 브라우저에는 업로드할 로컬 데이터가 없습니다. (다른 PC에서 쓰던 자료는 아래 JSON 내보내기 → 이 PC에서 불러오기로 옮길 수 있습니다)"
        )}
      </div>

      {isCloud && hasSample && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            이 브라우저의 로컬 데이터에 체험용 <strong>가상 샘플</strong>(샘플 성도·헌금)이 섞여 있어
            운영 클라우드로 업로드할 수 없습니다. 실제 자료는 아래 JSON 백업 복원으로 옮겨 주세요.
          </span>
        </div>
      )}

      {!isCloud && (
        <ol className="list-decimal pl-5 text-xs text-slate-600 space-y-1">
          <li>
            Supabase 프로젝트를 만들고 SQL Editor 에서{" "}
            <code className="px-1 rounded bg-slate-100">supabase/install.sql</code>{" "}
            전체를 실행합니다.
          </li>
          <li>
            <code className="px-1 rounded bg-slate-100">.env.example</code> 을{" "}
            <code className="px-1 rounded bg-slate-100">.env.local</code> 로 복사하고
            URL·anon 키를 입력한 뒤 앱을 다시 시작합니다.
          </li>
          <li>
            맨 처음 가입한 <strong>1명</strong>은 자동으로 담임목사로 지정되고, 그 다음
            가입자는 모두 승인 대기로 만들어집니다. 로그인 후 이 버튼으로 기존 로컬
            데이터를 업로드하세요.
          </li>
        </ol>
      )}

      {isCloud && !canUpload && (
        <p className="text-xs text-amber-700 font-semibold">
          담임목사 계정(권한 미리보기 해제 상태)에서만 업로드할 수 있습니다.
        </p>
      )}

      {progress && (
        <p className="text-xs text-sky-800 font-semibold tabular-nums">
          {TABLE_LABELS[progress.table] ?? progress.table} 업로드 중 · {progress.done}/
          {progress.total}
        </p>
      )}

      {result && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-start gap-2 ${
            result.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {result.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span>{result.message}</span>
        </div>
      )}
    </section>
  );
}
