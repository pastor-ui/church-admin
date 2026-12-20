import type { ExternalDonor, OfferingRecord } from "./types";

/**
 * 외부 헌금자 ↔ 헌금 기록 매칭 규칙
 *
 * 기부금 영수증 집계(DonationReceiptTab)와 같은 기준으로 한 사람의 기록을 찾습니다.
 *  1) externalDonorId 가 주소록에 있는 외부 헌금자 id 이면 그 사람
 *  2) externalDonorId 가 없거나 주소록에 없는 id 이면 이름(현재 이름 우선, 그다음 바꾸기 전 이름)으로 매칭
 * 성도(member)·무명(anonymous) 기록은 포함하지 않습니다.
 */
export function externalDonorNames(donor: Pick<ExternalDonor, "name" | "previousNames">): string[] {
  const out = new Set<string>();
  const add = (n?: string) => {
    const t = (n ?? "").trim();
    if (t) out.add(t);
  };
  add(donor.name);
  (donor.previousNames ?? []).forEach(add);
  return Array.from(out);
}

/** 이름(현재·이전) → 외부 헌금자 id 색인. 같은 이름이 여럿이면 주소록 순서상 먼저 나온 사람 (영수증 집계의 find 와 동일) */
function buildNameIndex(externalDonors: Pick<ExternalDonor, "id" | "name" | "previousNames">[]) {
  const byName = new Map<string, string>();
  externalDonors.forEach((d) => {
    const cur = d.name.trim();
    if (cur && !byName.has(cur)) byName.set(cur, d.id);
  });
  // 바꾸기 전 이름은 현재 이름보다 낮은 우선순위
  externalDonors.forEach((d) => {
    externalDonorNames(d).forEach((n) => {
      if (!byName.has(n)) byName.set(n, d.id);
    });
  });
  return byName;
}

/** 외부 헌금 기록 1건이 속한 외부 헌금자 id (없으면 undefined) */
function resolveOwner(
  o: OfferingRecord,
  ids: ReadonlySet<string>,
  byName: Map<string, string>
): string | undefined {
  if (o.donorType !== "external") return undefined;
  if (o.externalDonorId && ids.has(o.externalDonorId)) return o.externalDonorId;
  return byName.get(o.donorName.trim());
}

/** 외부 헌금자 1명에 속한 헌금 기록 전체 (날짜순) */
export function getExternalDonorOfferings(
  offerings: OfferingRecord[],
  donorId: string,
  externalDonors: Pick<ExternalDonor, "id" | "name" | "previousNames">[]
): OfferingRecord[] {
  const ids = new Set(externalDonors.map((d) => d.id));
  const byName = buildNameIndex(externalDonors);
  return offerings
    .filter((o) => resolveOwner(o, ids, byName) === donorId)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 외부 헌금자별 [올해 건수·금액, 전체 건수·금액] 집계 (주소록 화면용) */
export interface ExternalDonorStat {
  yearCount: number;
  yearSum: number;
  totalCount: number;
  totalSum: number;
}

export function buildExternalDonorStats(
  offerings: OfferingRecord[],
  externalDonors: ExternalDonor[],
  year: number
): Record<string, ExternalDonorStat> {
  const ids = new Set(externalDonors.map((d) => d.id));
  const byName = buildNameIndex(externalDonors);
  const prefix = `${year}-`;
  const out: Record<string, ExternalDonorStat> = {};
  externalDonors.forEach((d) => {
    out[d.id] = { yearCount: 0, yearSum: 0, totalCount: 0, totalSum: 0 };
  });
  for (const o of offerings) {
    const owner = resolveOwner(o, ids, byName);
    if (!owner || !out[owner]) continue;
    const st = out[owner];
    st.totalCount += 1;
    st.totalSum += o.amount || 0;
    if (o.date.startsWith(prefix)) {
      st.yearCount += 1;
      st.yearSum += o.amount || 0;
    }
  }
  return out;
}

/** 'OOO의 자녀' 연결 배지 문구 */
export function externalDonorLinkLabel(memberName: string, relation?: string): string {
  return `${memberName}의 ${relation || "가족"}`;
}

/** 외부 헌금자 관계(외부 헌금자 기준) → 가계도 '안 다니는 가족' 관계(성도 기준) 기본값 */
export function relationToFamilyTree(
  relation: string | undefined
): "아들" | "부친" | "배우자" | "형제/자매" | "기타" {
  switch (relation) {
    case "자녀":
      return "아들";
    case "부모":
      return "부친";
    case "배우자":
      return "배우자";
    case "형제·자매":
      return "형제/자매";
    default:
      return "기타";
  }
}

export const THIS_YEAR_DELETE_BLOCK_MESSAGE =
  "올해 헌금 기록이 있어 삭제할 수 없습니다. 연말 영수증 발급 후 정리해 주세요.";
