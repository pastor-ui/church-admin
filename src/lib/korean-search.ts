const CHOSEONG_LIST = [
  "ㄱ",
  "ㄲ",
  "ㄴ",
  "ㄷ",
  "ㄸ",
  "ㄹ",
  "ㅁ",
  "ㅂ",
  "ㅃ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅉ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
];

export function extractChoseong(text: string): string {
  let result = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const index = Math.floor((code - 0xac00) / 588);
      result += CHOSEONG_LIST[index] ?? text[i];
    } else {
      result += text[i];
    }
  }
  return result;
}

/**
 * 일반 부분 일치 + 한글 초성 검색(예: 'ㄱㅁㅅ' -> '김민수')을 모두 지원
 */
export function matchKoreanSearch(target: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const normalizedTarget = target.toLowerCase();
  if (normalizedTarget.includes(q)) return true;

  const targetChoseong = extractChoseong(target).toLowerCase();
  return targetChoseong.includes(q);
}

/**
 * 한글을 치는 도중의 글자까지 맞춰 보는 앞부분 일치
 *  - '김ㅁ' · '김미' 를 치는 순간에도 '김민수'를 찾음 (마지막 글자만 덜 적힌 것으로 봄)
 */
function matchUnfinishedKorean(target: string, query: string): boolean {
  const q = query.trim();
  const last = q.slice(-1);
  const head = q.slice(0, -1);
  if (!last || !target.startsWith(head)) return false;
  const next = target.charAt(head.length);
  if (!next) return false;
  if (CHOSEONG_LIST.includes(last)) return extractChoseong(next) === last;
  const typed = last.charCodeAt(0) - 0xac00;
  const real = next.charCodeAt(0) - 0xac00;
  if (typed < 0 || typed > 11171 || real < 0 || real > 11171) return false;
  // 받침 없이 적은 글자면 받침이 붙은 글자도 같은 글자로 봄 (미 → 민)
  return typed % 28 === 0 && Math.floor(typed / 28) === Math.floor(real / 28);
}

/** 이름 자동찾기: 일치하는 이름이 있으면 그것만, 없으면 치고 있는 글자로 시작하는 이름을 찾음 */
export function filterByTypedName<T extends { name: string }>(
  items: T[],
  query: string,
  alsoMatch?: (item: T) => boolean
): T[] {
  const exact = items.filter(
    (item) => matchKoreanSearch(item.name, query) || alsoMatch?.(item)
  );
  return exact.length > 0
    ? exact
    : items.filter((item) => matchUnfinishedKorean(item.name, query));
}
