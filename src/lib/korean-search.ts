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
