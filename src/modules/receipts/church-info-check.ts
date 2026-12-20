import type { ChurchSettings } from "@/modules/settings/types";

/** 앱을 처음 설치하면 들어 있는 견본 값 — 실제 정보로 바꾸기 전에는 빈 것으로 봄 */
const SAMPLE_REPRESENTATIVE = "담임목사";

/**
 * 기부금 영수증에 꼭 찍혀야 하는데 비어 있는 교회 정보 이름 목록 (모두 있으면 빈 배열)
 *  - 직인은 필수가 아님: 없으면 `(인)` 칸을 비워 출력하고 직접 날인 (SealMissingNotice 로 따로 안내)
 */
export function getMissingReceiptChurchInfo(
  settings: Pick<
    ChurchSettings,
    "registrationNumber" | "representativeName" | "address"
  >
): string[] {
  const empty = (value: string | undefined, sample = "") => {
    const v = (value ?? "").trim();
    return !v || v === sample;
  };
  const missing: string[] = [];
  if (empty(settings.registrationNumber)) missing.push("고유번호");
  if (empty(settings.representativeName, SAMPLE_REPRESENTATIVE)) missing.push("대표자");
  if (empty(settings.address)) missing.push("소재지");
  return missing;
}
