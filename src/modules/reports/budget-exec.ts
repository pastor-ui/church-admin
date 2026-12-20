/**
 * 예산 집행률 공통 규칙 (결산·예산 보고서 / 재정 통계 현황 / 고액·예산 초과 체크)
 *  - 100% 초과 (누계 > 예산)            → 초과 (빨강)
 *  - 정확히 100% (예산 > 0, 누계 = 예산) → 완료 (에메랄드)
 *  - 85% 이상 ~ 100% 미만                → 주의 (주황)
 * 판정은 반올림된 퍼센트가 아니라 실제 금액으로 하므로
 * 603,000 / 600,000 처럼 살짝 넘은 경우도 '100%'가 아닌 '100.5%' · 초과로 표시됩니다.
 */
export type ExecStatus = "over" | "done" | "warn" | null;

export function getExecStatus(spent: number, budget: number): ExecStatus {
  if (!budget || budget <= 0) return null;
  if (spent > budget) return "over";
  if (spent === budget) return "done";
  if ((spent / budget) * 100 >= 85) return "warn";
  return null;
}

/** 집행률 문자열 (예산 없으면 "-") — 초과는 100% 위로, 미만은 100% 아래로 보이도록 소수 보정 */
export function formatExecRate(spent: number, budget: number): string {
  if (!budget || budget <= 0) return "-";
  const raw = (spent / budget) * 100;
  if (spent === budget) return "100%";
  let v = Math.round(raw * 10) / 10;
  if (spent > budget && v <= 100) v = Math.max(100.1, Math.ceil(raw * 10) / 10);
  if (spent < budget && v >= 100) v = 99.9;
  return `${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}%`;
}

export const EXEC_BADGE: Record<Exclude<ExecStatus, null>, { label: string; cls: string }> = {
  over: { label: "초과", cls: "bg-rose-100 text-rose-700 border-rose-200" },
  done: { label: "완료", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  warn: { label: "주의", cls: "bg-amber-100 text-amber-800 border-amber-200" },
};

export const EXEC_TEXT: Record<Exclude<ExecStatus, null>, string> = {
  over: "text-rose-700",
  done: "text-emerald-700",
  warn: "text-amber-700",
};

export const EXEC_BAR: Record<Exclude<ExecStatus, null>, string> = {
  over: "bg-rose-500",
  done: "bg-emerald-500",
  warn: "bg-amber-500",
};
