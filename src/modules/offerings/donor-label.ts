import { getOfferingCategoryKind } from "@/lib/mock-store";
import { inferOfferingInputMode } from "@/modules/settings/account-structure";
import type { OfferingCategoryItem } from "@/modules/settings/types";
import type { OfferingRecord } from "./types";

/**
 * 상단 총액(lump_sum) 항목 — 주정헌금·교회학교
 * 이름 없이 합산 입력하는 항목이라 헌금자 칸에 `무명`을 표시하지 않음
 */
export function isLumpSumOfferingRecord(
  o: Pick<OfferingRecord, "categoryId" | "categoryName">,
  categories: OfferingCategoryItem[]
): boolean {
  const cat =
    categories.find((c) => c.id === o.categoryId) ??
    ({ id: o.categoryId, name: o.categoryName ?? "" } as OfferingCategoryItem);
  return inferOfferingInputMode(cat, getOfferingCategoryKind(cat)) === "lump_sum";
}

/**
 * 헌금자 표시 이름 — 공동명의 표기 우선, 이름이 없으면 `무명`
 * 단, 상단 총액 항목의 무명 합산 행은 빈 문자열("") → 화면에서는 빈칸(또는 연한 `-`)으로 처리
 */
export function getOfferingDonorLabel(
  o: Pick<
    OfferingRecord,
    "categoryId" | "categoryName" | "donorType" | "donorName" | "bulletinName"
  >,
  categories: OfferingCategoryItem[]
): string {
  const name = (o.bulletinName?.trim() || o.donorName?.trim() || "").trim();
  const isAnonymousLabel = o.donorType === "anonymous" && (!name || name === "무명");
  if (isAnonymousLabel && isLumpSumOfferingRecord(o, categories)) return "";
  return name || "무명";
}
