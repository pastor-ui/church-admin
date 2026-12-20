/**
 * 지도 검색용 주소 정제 — 화면 표시·복사는 원본 주소를 그대로 쓰고,
 * 네이버지도·카카오맵 링크에만 끝부분의 동·호수·층 같은 세부 정보를 떼어 냅니다.
 *  예) "… 동소문로 1 102-1605호" → "… 동소문로 1"
 *      "… 아파트 101동 502호" → "… 아파트"
 *      "… 302호", "… 지하 1층", "(○○동)" 등도 제거
 *  번지·건물번호("동소문로 1-2")는 그대로 둡니다.
 */
const TAIL_PATTERNS: RegExp[] = [
  /\s*\([^()]*\)$/, // (○○동, ○○아파트)
  /[,\s]+(지하|지상)\s*\d+\s*층$/, // 지하 1층
  /[,\s]+\d+\s*층$/, // 3층
  /[,\s]+[A-Za-z]?\d+\s*-\s*\d+\s*호$/, // 102-1605호
  /[,\s]+[A-Za-z가-힣]?\d+[A-Za-z]?\s*동\s*[A-Za-z]?\d+\s*호$/, // 101동 502호
  /[,\s]+[A-Za-z]?\d+[A-Za-z]?\s*동$/, // 101동 (숫자 동만)
  /[,\s]+(지하|B)?\s*[A-Za-z]?\d+\s*호$/, // 302호, B102호
  /,\s*$/,
];

export function getMapSearchAddress(address: string): string {
  let s = address.trim();
  for (let i = 0; i < 6; i += 1) {
    const before = s;
    for (const re of TAIL_PATTERNS) {
      const next = s.replace(re, "").trim();
      // 너무 많이 지워지면(시·구만 남는 등) 원래 값 유지
      if (next.length >= 6) s = next;
    }
    if (s === before) break;
  }
  return s || address.trim();
}
