import { useMemo } from "react";
import { useChurchStore } from "@/lib/mock-store";

/** 항목 하나가 어디에 쓰이고 있는지 — 삭제 가능 여부와 `기록 N건` 표시에 사용 */
export interface ItemUsage {
  /** 현재 내역의 기록 수 (휴지통 제외) */
  records: number;
  /** 휴지통에 있는 기록 수 (복원할 수 있으므로 항목을 지우면 안 됨) */
  trashed: number;
  /** 어느 연도든 예산이 편성되어 있음 */
  hasBudget: boolean;
  /** 고정 지출에서 사용 중 (지출 항목만) */
  recurring: number;
}

const EMPTY: ItemUsage = { records: 0, trashed: 0, hasBudget: false, recurring: 0 };

/** 쓰이는 항목이면 삭제 대신 보여 줄 안내, 비어 있는 항목이면 null */
export function getKeepReason(usage: ItemUsage): string | null {
  if (usage.records > 0 || usage.hasBudget) {
    return "기록·예산이 있는 항목은 숨김으로 관리됩니다";
  }
  if (usage.trashed > 0) return "휴지통에 이 항목의 기록이 있어 숨김으로 관리됩니다";
  if (usage.recurring > 0) return "고정 지출에서 쓰는 항목은 숨김으로 관리됩니다";
  return null;
}

/** 수입 또는 지출 항목별 사용 현황 (항목 ID 기준) */
export function useItemUsage(kind: "offering" | "expense"): (id: string) => ItemUsage {
  const {
    settings,
    offerings,
    deletedOfferings,
    expenses,
    deletedExpenses,
    recurringExpenseTemplates,
  } = useChurchStore();
  const records = kind === "offering" ? offerings : expenses;
  const trash = kind === "offering" ? deletedOfferings : deletedExpenses;
  const categories =
    kind === "offering" ? settings.offeringCategories : settings.expenseCategories;

  const map = useMemo(() => {
    const out = new Map<string, ItemUsage>();
    const at = (id: string) => {
      let usage = out.get(id);
      if (!usage) out.set(id, (usage = { ...EMPTY }));
      return usage;
    };
    for (const r of records) at(r.categoryId).records += 1;
    for (const d of trash) at(d.record.categoryId).trashed += 1;
    for (const c of categories) if ((c.annualBudget ?? 0) > 0) at(c.id).hasBudget = true;
    for (const snap of Object.values(settings.budgetsByYear ?? {})) {
      for (const [id, amount] of Object.entries(snap?.[kind] ?? {})) {
        if ((amount ?? 0) > 0) at(id).hasBudget = true;
      }
    }
    if (kind === "expense") {
      for (const t of recurringExpenseTemplates) at(t.categoryId).recurring += 1;
    }
    return out;
  }, [records, trash, categories, settings.budgetsByYear, recurringExpenseTemplates, kind]);

  return (id) => map.get(id) ?? EMPTY;
}

/** 이름을 바꾼 뒤 안내 문구 뒷부분 (연동된 기록 수) */
export function renamedNote(kind: "수입" | "지출", total: number): string {
  return total > 0
    ? ` ${kind} 기록 ${total.toLocaleString("ko-KR")}건과 모든 연도 예산에 새 이름으로 나옵니다.`
    : "";
}
