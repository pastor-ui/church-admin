/**
 * 지출 소항목(memo) 정리 규칙
 *
 *  - 소항목은 선택 입력: `목회비 > 목사님 사례`처럼 중분류만으로 충분한 지출은 소항목을 비워 저장
 *  - 중분류 이름과 사실상 같은 소항목(공백·괄호·`님`·`담임`·끝 `비/금/료` 차이)은 저장 시 빈 문자열로 정리
 *  - 표·보고서는 소항목이 비어 있으면(또는 예전에 중분류 이름을 그대로 적어 둔 행이면) 중분류 이름을 한 번만 표시
 */

const STRIP_RE =
  /[\s()[\]{}<>（）［］【】「」『』〈〉《》·・,，.。\-_/\\~!?'"`:;|+*#&]+/g;

/** 비교용 정규화: 소문자 + 공백·괄호·구두점 제거 */
export function normalizeExpenseText(text: string | undefined | null): string {
  return (text ?? "").toLowerCase().replace(STRIP_RE, "");
}

/** 이름 비교용 핵심형: 정규화 + `님` 제거 (목사님 사례 ↔ 목사 사례, 전도사님 사례 ↔ 전도사 사례) */
export function coreExpenseText(text: string | undefined | null): string {
  return normalizeExpenseText(text).replace(/님/g, "");
}

function nameVariants(core: string): Set<string> {
  const out = new Set<string>();
  if (!core) return out;
  const bases = [core];
  if (core.startsWith("담임") && core.length > 3) bases.push(core.slice(2));
  for (const b of bases) {
    out.add(b);
    if (b.length > 2 && /(비|금|료)$/.test(b)) out.add(b.slice(0, -1));
  }
  return out;
}

/**
 * 소항목이 비어 있거나 중분류 이름과 사실상 같은지
 * (예: 중분류 `목사님 사례` ↔ `목사님 사례`·`담임목사 사례`·`목사 사례비`, `전도사 사례` ↔ `전도사님 사례`)
 */
export function isRedundantExpenseMemo(
  memo: string | undefined | null,
  categoryName: string | undefined | null
): boolean {
  const a = coreExpenseText(memo);
  if (!a) return true;
  const b = coreExpenseText(categoryName);
  if (!b) return false;
  if (a === b) return true;
  const va = nameVariants(a);
  for (const v of nameVariants(b)) if (va.has(v)) return true;
  return false;
}

/** 저장용 소항목: 비었거나 중분류명과 같으면 "" — 그 외에는 앞뒤 공백만 정리 */
export function sanitizeExpenseMemo(
  memo: string | undefined | null,
  categoryName: string | undefined | null
): string {
  return isRedundantExpenseMemo(memo, categoryName) ? "" : (memo ?? "").trim();
}

/** 표시용 소항목 (중분류와 겹치면 "") */
export function getExpenseSubItem(e: {
  memo?: string | null;
  categoryName?: string | null;
}): string {
  return sanitizeExpenseMemo(e.memo, e.categoryName);
}

/** 한 줄 표시용 이름: 소항목이 있으면 소항목, 없으면 중분류 이름 한 번 */
export function getExpenseLabel(e: {
  memo?: string | null;
  categoryName?: string | null;
}): string {
  return getExpenseSubItem(e) || (e.categoryName ?? "").trim();
}
