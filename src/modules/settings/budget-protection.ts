/**
 * 연간 예산 실수 방지
 *
 *  - 연도별 `확정 잠금`: settings.lockedBudgetYears["YYYY"] = true/false. 직접 정하지 않은 연도는
 *    2026년 이하와 이미 지난 연도를 잠긴 것으로 봅니다(읽을 때 계산 → 기존 설정을 다시 쓰지 않음).
 *  - 잠긴 연도는 수정·복사 버튼이 꺼지고 저장도 거부됩니다. 저장은 항상 saveYearBudgets 한 곳을 지나며
 *    바뀐 항목만 골라 재정 변경 이력(감사 로그)에 이전 → 변경 금액을 남깁니다.
 *  - 감사 로그 테이블의 구분(area)은 서버에서 정해져 있어, 예산 기록은 수입/지출/월잠금 구분을 쓰고
 *    대상 ID(`budget:YYYY`)로 예산 기록임을 구분합니다.
 */
import type { FinanceAuditChange, FinanceAuditLog } from "@/modules/finance/audit";
import type { ChurchSettings } from "./types";
import {
  getBudgetSource,
  getBudgetYear,
  getYearBudget,
  isValidBudgetYear,
  type BudgetKind,
} from "./year-budgets";

const DEFAULT_LOCKED_THROUGH = 2026;

type LockSettings = Pick<ChurchSettings, "lockedBudgetYears">;

export function isBudgetYearLocked(
  settings: LockSettings,
  year: number,
  today: Date = new Date()
): boolean {
  const saved = settings.lockedBudgetYears?.[String(year)];
  if (typeof saved === "boolean") return saved;
  return year <= DEFAULT_LOCKED_THROUGH || year < today.getFullYear();
}

export function normalizeLockedBudgetYears(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isValidBudgetYear(Number(key)) && typeof v === "boolean") out[key] = v;
  }
  return out;
}

export type BudgetPatch = Partial<Record<BudgetKind, Record<string, number>>>;

export interface BudgetChange {
  kind: BudgetKind;
  id: string;
  /** 지출은 `대분류 > 항목` */
  label: string;
  before: number;
  after: number;
}

type BudgetSettings = Pick<
  ChurchSettings,
  "offeringCategories" | "expenseCategories" | "budgetYear" | "budgetsByYear"
>;

/** 지금 화면에 보이는 그해 예산과 실제로 달라지는 항목만 (설정 순서대로) */
export function diffYearBudget(
  settings: BudgetSettings,
  year: number,
  patch: BudgetPatch
): BudgetChange[] {
  const out: BudgetChange[] = [];
  const collect = (
    kind: BudgetKind,
    cats: { id: string; annualBudget?: number; isHidden?: boolean; label: string }[]
  ) => {
    const next = patch[kind];
    if (!next) return;
    for (const c of cats) {
      const after = next[c.id];
      if (after === undefined) continue;
      const before = getYearBudget(settings, kind, c, year);
      if (before !== after) out.push({ kind, id: c.id, label: c.label, before, after });
    }
  };
  collect(
    "offering",
    settings.offeringCategories.map((c) => ({ ...c, label: c.name }))
  );
  collect(
    "expense",
    settings.expenseCategories.map((c) => ({ ...c, label: `${c.groupName} > ${c.name}` }))
  );
  return out;
}

const BUDGET_TARGET_PREFIX = "budget:";
export const budgetAuditTarget = (year: number) => `${BUDGET_TARGET_PREFIX}${year}`;
export const isBudgetAudit = (log: Pick<FinanceAuditLog, "targetId">) =>
  Boolean(log.targetId?.startsWith(BUDGET_TARGET_PREFIX));

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;

type AuditEntry = Pick<
  FinanceAuditLog,
  "area" | "action" | "targetId" | "summary" | "changes" | "note"
>;

/** 예산 저장 1회 → 수입·지출별 이력 1건씩 (항목별 이전 → 변경 금액 포함) */
export function buildBudgetAudit(
  settings: BudgetSettings,
  year: number,
  changes: BudgetChange[]
): AuditEntry[] {
  const firstPlan = getBudgetSource(settings, year) === "carryover";
  const entries: AuditEntry[] = [];
  for (const kind of ["offering", "expense"] as const) {
    const mine = changes.filter((c) => c.kind === kind);
    if (mine.length === 0 && !firstPlan) continue;
    const cats =
      kind === "offering" ? settings.offeringCategories : settings.expenseCategories;
    const before = cats.reduce((s, c) => s + getYearBudget(settings, kind, c, year), 0);
    const after = mine.reduce((s, c) => s + c.after - c.before, before);
    const rows: FinanceAuditChange[] = mine.map((c) => ({
      field: c.id,
      label: c.label,
      before: won(c.before),
      after: won(c.after),
    }));
    entries.push({
      area: kind === "offering" ? "income" : "expense",
      action: "update",
      targetId: budgetAuditTarget(year),
      summary: `${year}년 ${kind === "offering" ? "수입" : "지출"} 예산 ${
        firstPlan ? "편성" : "수정"
      } · ${
        mine.length > 0
          ? `${mine.length}개 항목 변경 (합계 ${won(before)} → ${won(after)})`
          : `합계 ${won(after)}`
      }`,
      changes: rows,
      ...(firstPlan
        ? { note: `${getBudgetYear(settings)}년 예산을 이어받아 편성했습니다` }
        : {}),
    });
  }
  return entries;
}
