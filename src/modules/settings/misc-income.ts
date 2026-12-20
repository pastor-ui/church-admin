/**
 * 기타 수입(헌금 외 수입) 항목 통합 — `이자수입` + `기타수입` → `이자·기타수입`
 *
 *  - 설정에 통합 표시(miscIncomeMerge)가 없을 때 1회만 항목·연도별 예산을 하나로 합칩니다.
 *  - 합쳐져 사라진 항목 ID는 aliases 로 남겨, 예전 ID로 저장된 거래(확인 잠금된 달 포함)도
 *    불러올 때마다 통합 항목으로 읽습니다. (결정적·멱등 → 서버의 거래 행을 한꺼번에 다시 쓰지 않음)
 *  - 금액·날짜·통장은 건드리지 않으므로 수입 총계와 주통장 잔액은 변하지 않습니다.
 *
 * 이 파일은 타입만 import 합니다 (mock-store ↔ 설정 모듈 순환 참조 방지).
 */
import type { ChurchSettings, MiscIncomeMerge, OfferingCategoryItem } from "./types";

export const MISC_INCOME_MERGE_VERSION = 1;
export const MERGED_MISC_INCOME_ID = "off-interest";
export const MERGED_MISC_INCOME_NAME = "이자·기타수입";

const LEGACY_OTHER_INCOME_ID = "off-other-income";
const LEGACY_IDS = new Set([MERGED_MISC_INCOME_ID, LEGACY_OTHER_INCOME_ID]);

const compact = (s: unknown) =>
  typeof s === "string" ? s.replace(/\s+/g, "") : "";

const LEGACY_NAMES = new Set(
  ["이자수입", "기타수입", "기타수입(통장이자 등)", MERGED_MISC_INCOME_NAME].map(compact)
);

/** 새로 설치한 저장소의 통합 표시 (처음부터 통합 항목으로 시작) */
export const INITIAL_MISC_INCOME_MERGE: MiscIncomeMerge = {
  version: MISC_INCOME_MERGE_VERSION,
  targetId: MERGED_MISC_INCOME_ID,
  aliases: { [LEGACY_OTHER_INCOME_ID]: MERGED_MISC_INCOME_ID },
};

type MergeInput = Pick<
  ChurchSettings,
  "offeringCategories" | "budgetsByYear" | "previousYearOfferingBudgets"
>;

function readMerge(raw: unknown): MiscIncomeMerge | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Partial<MiscIncomeMerge>;
  if (typeof m.version !== "number" || m.version < MISC_INCOME_MERGE_VERSION) return null;
  if (typeof m.targetId !== "string" || !m.targetId) return null;
  return {
    version: m.version,
    targetId: m.targetId,
    aliases: m.aliases && typeof m.aliases === "object" ? { ...m.aliases } : {},
    ...(typeof m.savedAt === "string" ? { savedAt: m.savedAt } : {}),
  };
}

/** 사라질 항목의 금액을 통합 항목에 더하고 그 키를 지움 */
function mergeAmounts(
  map: Record<string, number>,
  targetId: string,
  loserIds: string[]
): Record<string, number> {
  const present = loserIds.filter((id) => id in map);
  if (present.length === 0) return map;
  const next = { ...map };
  let sum = next[targetId] ?? 0;
  for (const id of present) {
    sum += next[id] ?? 0;
    delete next[id];
  }
  next[targetId] = sum;
  return next;
}

/** 설정(항목 목록·연도별 예산) 1회 통합 — 이미 통합된 설정은 그대로 돌려줌 */
export function mergeMiscIncomeSettings(
  input: MergeInput,
  rawMerge: unknown
): MergeInput & { miscIncomeMerge: MiscIncomeMerge } {
  const done = readMerge(rawMerge);
  if (done) return { ...input, miscIncomeMerge: done };

  const sources = input.offeringCategories.filter(
    (c) =>
      c.kind === "non_donation" &&
      (LEGACY_IDS.has(c.id) || LEGACY_NAMES.has(compact(c.name)))
  );
  const target = sources.find((c) => c.id === MERGED_MISC_INCOME_ID) ?? sources[0];
  const targetId = target?.id ?? MERGED_MISC_INCOME_ID;
  const loserIds = sources.filter((c) => c.id !== targetId).map((c) => c.id);

  const merged: OfferingCategoryItem = {
    ...(target ?? { id: targetId }),
    id: targetId,
    name: MERGED_MISC_INCOME_NAME,
    kind: "non_donation",
    includeInReceipt: false,
    inputMode: "non_offering",
    annualBudget: sources.reduce((s, c) => s + (c.annualBudget ?? 0), 0),
  };
  delete merged.isHidden; // 기본 활성 구성: 이자·기타수입, 회비수입

  // 묶음에서 가장 앞에 있던 자리에 통합 항목을 둠
  const sourceIds = new Set(sources.map((c) => c.id));
  const offeringCategories: OfferingCategoryItem[] = [];
  let placed = false;
  for (const c of input.offeringCategories) {
    if (!sourceIds.has(c.id)) {
      offeringCategories.push(c);
      continue;
    }
    if (!placed) offeringCategories.push(merged);
    placed = true;
  }
  if (!placed) {
    const firstMisc = offeringCategories.findIndex((c) => c.kind === "non_donation");
    if (firstMisc >= 0) offeringCategories.splice(firstMisc, 0, merged);
    else offeringCategories.push(merged);
  }

  // 지금은 지워진 예전 ID(off-other-income 등)로 남은 예산도 함께 합침
  const budgetLosers = Array.from(new Set([...loserIds, ...LEGACY_IDS])).filter(
    (id) => id !== targetId
  );
  const budgetsByYear = input.budgetsByYear
    ? Object.fromEntries(
        Object.entries(input.budgetsByYear).map(([year, snap]) => [
          year,
          { ...snap, offering: mergeAmounts(snap.offering, targetId, budgetLosers) },
        ])
      )
    : input.budgetsByYear;

  return {
    offeringCategories,
    budgetsByYear,
    previousYearOfferingBudgets: input.previousYearOfferingBudgets
      ? mergeAmounts(input.previousYearOfferingBudgets, targetId, budgetLosers)
      : input.previousYearOfferingBudgets,
    miscIncomeMerge: {
      version: MISC_INCOME_MERGE_VERSION,
      targetId,
      aliases: Object.fromEntries(budgetLosers.map((id) => [id, targetId])),
    },
  };
}

/**
 * 거래 1건의 항목을 통합 항목으로 읽는 함수 만들기 (이미 통합 항목이면 이름만 현재 이름으로)
 *  - 예전 ID → 통합 항목 ID
 *  - 항목 목록에 없는 ID인데 이름이 예전 이름(이자수입·기타수입)이면 통합 항목으로 연결
 */
export function createMiscIncomeResolver(
  categories: OfferingCategoryItem[],
  merge: MiscIncomeMerge
): <T extends { categoryId: string; categoryName: string }>(rec: T) => T {
  const ids = new Set(categories.map((c) => c.id));
  const targetName = categories.find((c) => c.id === merge.targetId)?.name;
  return (rec) => {
    if (!rec) return rec;
    let categoryId = rec.categoryId;
    if (!ids.has(categoryId)) {
      const alias = merge.aliases[categoryId];
      if (alias) categoryId = alias;
      else if (LEGACY_NAMES.has(compact(rec.categoryName))) categoryId = merge.targetId;
    }
    if (categoryId !== merge.targetId || !targetName) return rec;
    if (categoryId === rec.categoryId && rec.categoryName === targetName) return rec;
    return { ...rec, categoryId, categoryName: targetName };
  };
}
