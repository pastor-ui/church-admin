"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { kstTodayISO } from "@/lib/church-week";
import type { DataMode } from "@/lib/supabase/client";
import { loadBibleFinishers, loadBibleProgress } from "../yoram-api";
import { YoramCertificateSection } from "./YoramCertificateSection";
import { YoramReadingProgressSection } from "./YoramReadingProgressSection";

/** 읽기 기록이 처음 생긴 해 */
const FIRST_YEAR = 2026;

/** 한 해의 목록을 불러옴. 불러오는 동안은 null */
function useYearRows<T>(
  loader: (dataMode: DataMode, year: number) => Promise<T[]>,
  year: number
) {
  const { dataMode } = useChurchStore();
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let active = true;
    setRows(null);
    setError("");
    loader(dataMode, year).then(
      (next) => {
        if (active) setRows(next);
      },
      (e) => {
        if (!active) return;
        setRows([]);
        setError(
          `불러오지 못했습니다. ${e instanceof Error ? e.message : ""}`.trim()
        );
      }
    );
    return () => {
      active = false;
    };
  }, [loader, dataMode, year, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { rows, error, reload };
}

/** 교회 설정 > 요람 앱 관리 > 성경읽기 · 완독 인증서 */
export function YoramReadingTab({ startYear }: { startYear: number }) {
  const lastYear = Math.max(startYear, Number(kstTodayISO().slice(0, 4)));
  const [year, setYear] = useState(lastYear);
  const progress = useYearRows(loadBibleProgress, year);
  const finishers = useYearRows(loadBibleFinishers, year);

  const years = Array.from(
    { length: lastYear - FIRST_YEAR + 1 },
    (_, i) => lastYear - i
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5">
        <select
          aria-label="읽은 해"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            progress.reload();
            finishers.reload();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/70"
        >
          <RefreshCw className="w-4 h-4" />
          새로고침
        </button>
      </div>

      <YoramReadingProgressSection
        year={year}
        rows={progress.rows}
        loadError={progress.error}
      />
      <YoramCertificateSection
        year={year}
        finishers={finishers.rows}
        loadError={finishers.error}
      />
    </div>
  );
}
