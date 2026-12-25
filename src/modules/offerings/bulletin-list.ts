import { addDaysISO, latestSundayOnOrBefore } from "@/lib/church-week";
import { formatDotDate, getOfferingCategoryKind } from "@/lib/mock-store";
import type { OfferingCategoryItem } from "@/modules/settings/types";
import { isLumpSumOfferingRecord } from "./donor-label";
import type { OfferingRecord } from "./types";

/**
 * 주보 헌금자 명단의 기간 — 주일 S의 주보에는 지난 주일(S-7)부터 토요일(S-1)까지 헌금한 분을 싣습니다.
 *  - 2026-12-20(주일) · 2026-12-25(금) 어느 날짜를 골라도 12.20~12.26 → 12.27 주보
 *  - 결산·보고서에 쓰는 주간(church-week.ts, 교회 설정에서 고름)과 관계없이 늘 이 기간입니다.
 */
export interface BulletinPeriod {
  /** 지난 주일 (S-7) */
  startISO: string;
  /** 토요일 (S-1) */
  endISO: string;
  /** 명단이 실리는 주보의 주일 (S) */
  bulletinISO: string;
}

export function getBulletinPeriod(anyISO: string): BulletinPeriod {
  const startISO = latestSundayOnOrBefore(anyISO);
  return {
    startISO,
    endISO: addDaysISO(startISO, 6),
    bulletinISO: addDaysISO(startISO, 7),
  };
}

export interface BulletinList {
  period: BulletinPeriod;
  /** 주보에 붙여 넣는 글 */
  text: string;
  /** 명단에 들어간 헌금의 날짜별 건수 (날짜순) */
  days: { date: string; count: number }[];
}

/** 헌금자 이름 — 공동명의 표기 우선 */
const printedName = (r: OfferingRecord) => (r.bulletinName?.trim() || r.donorName).trim();

/**
 * 고른 날짜가 속한 주보 기간의 헌금자 명단 (금액·기타 수입 제외, 삭제된 구 헌금 항목과 성물 품목 포함)
 * 기간 안에 헌금이 없으면 null
 */
export function buildBulletinList(
  offerings: OfferingRecord[],
  categories: OfferingCategoryItem[],
  anyISO: string
): BulletinList | null {
  const period = getBulletinPeriod(anyISO);
  const known = new Map(categories.map((c) => [c.id, c]));
  const kindOf = (r: OfferingRecord) =>
    getOfferingCategoryKind(
      known.get(r.categoryId) ?? { id: r.categoryId, name: legacyName(r) }
    );

  // 날짜순, 같은 날은 최근 입력순
  const records = offerings
    .filter(
      (r) =>
        r.date >= period.startISO &&
        r.date <= period.endISO &&
        kindOf(r) !== "non_donation"
    )
    .sort((a, b) => a.date.localeCompare(b.date) || b.createdAt.localeCompare(a.createdAt));
  if (records.length === 0) return null;

  // 항목은 설정 순서, 설정에서 삭제된 구 항목은 원래 이름으로 뒤에
  const cats = new Map(categories.map((c) => [c.id, c.name]));
  for (const r of records) {
    if (!cats.has(r.categoryId)) cats.set(r.categoryId, legacyName(r));
  }

  const hasWeekday = records.some((r) => r.date !== period.startISO);
  const lines = [
    hasWeekday
      ? `[${formatPeriod(period)} 헌금하신 분들]`
      : `[${formatDotDate(period.startISO)} 주일 헌금하신 분들]`,
  ];
  for (const [id, name] of cats) {
    const catRecs = records.filter((r) => r.categoryId === id);
    if (catRecs.length === 0) continue;
    const names =
      kindOf(catRecs[0]) === "sacred_item"
        ? sacredItemNames(catRecs)
        : donorNames(catRecs, categories);
    if (names.length > 0) lines.push(`• ${name}: ${names.join(", ")}`);
  }

  const counts = new Map<string, number>();
  for (const r of records) counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
  return {
    period,
    text: lines.join("\n"),
    days: Array.from(counts, ([date, count]) => ({ date, count })),
  };
}

function legacyName(r: OfferingRecord): string {
  return r.categoryName?.trim() || "(구) 기타헌금";
}

/** `2026.12.20~12.26` (해가 바뀌면 `2026.12.27~2027.01.02`) */
function formatPeriod({ startISO, endISO }: BulletinPeriod): string {
  const sameYear = startISO.slice(0, 4) === endISO.slice(0, 4);
  return `${formatDotDate(startISO)}~${formatDotDate(sameYear ? endISO.slice(5) : endISO)}`;
}

function sacredItemNames(records: OfferingRecord[]): string[] {
  return records.map((r) => {
    const baseName = r.donorType === "anonymous" ? "무명" : printedName(r);
    const itemNote = r.memo?.trim();
    return itemNote ? `${baseName} (${itemNote})` : baseName;
  });
}

/** 같은 이름은 한 번만, 공동명의에 들어 있는 분은 따로 적지 않음, 무명은 인원으로 */
function donorNames(records: OfferingRecord[], categories: OfferingCategoryItem[]): string[] {
  const rawNames = records.filter((r) => r.donorType !== "anonymous").map(printedName);
  const jointTokens = new Set(
    rawNames.filter((n) => n.includes("·")).flatMap((n) => n.split("·").map((tok) => tok.trim()))
  );
  const names = Array.from(new Set(rawNames)).filter(
    (n) => n.includes("·") || !jointTokens.has(n)
  );
  // 상단 총액(주정헌금·교회학교)은 무명 합산 1건이므로 이름이 있는 경우만 표기
  const anonCount = isLumpSumOfferingRecord(records[0], categories)
    ? 0
    : records.filter((r) => r.donorType === "anonymous").length;
  return anonCount > 0 ? [...names, `무명(${anonCount}명)`] : names;
}
