/**
 * 숫자 문자열 및 한글 단축 금액('5만', '3.5만', '5천', '1만5천', '1.2억')을 정수로 파싱
 */
export function parseKoreanAmount(raw: string): number {
  const cleaned = raw.replace(/[,\s원]/g, "").trim();
  if (!cleaned) return 0;

  // 순수 숫자
  if (/^\d+$/.test(cleaned)) {
    return Number(cleaned);
  }

  let total = 0;
  let rest = cleaned;

  const eokMatch = rest.match(/^(\d+(?:\.\d+)?)억(.*)$/);
  if (eokMatch) {
    total += Math.round(parseFloat(eokMatch[1]) * 100000000);
    rest = eokMatch[2];
  }

  const manMatch = rest.match(/^(\d+(?:\.\d+)?)만(.*)$/);
  if (manMatch) {
    total += Math.round(parseFloat(manMatch[1]) * 10000);
    rest = manMatch[2];
  }

  const cheonMatch = rest.match(/^(\d+(?:\.\d+)?)천(.*)$/);
  if (cheonMatch) {
    total += Math.round(parseFloat(cheonMatch[1]) * 1000);
    rest = cheonMatch[2];
  }

  const baekMatch = rest.match(/^(\d+(?:\.\d+)?)백(.*)$/);
  if (baekMatch) {
    total += Math.round(parseFloat(baekMatch[1]) * 100);
    rest = baekMatch[2];
  }

  if (rest && /^\d+$/.test(rest)) {
    total += Number(rest);
  }

  if (total > 0) return total;

  // Fallback: 숫자만 추출
  const digits = cleaned.replace(/[^0-9]/g, "");
  return digits ? Number(digits) : 0;
}

/**
 * 금액을 읽기 쉬운 한글 보조 단위로 변환 (예: 48000000 -> "4,800만 원", 35000 -> "3만 5천 원")
 */
export function formatKoreanAmountHint(amount: number): string {
  const val = Math.round(amount);
  if (!val || val <= 0) return "";

  const eok = Math.floor(val / 100000000);
  const remAfterEok = val % 100000000;
  const man = Math.floor(remAfterEok / 10000);
  const remAfterMan = remAfterEok % 10000;
  const cheon = Math.floor(remAfterMan / 1000);
  const remAfterCheon = remAfterMan % 1000;

  const parts: string[] = [];
  if (eok > 0) parts.push(`${eok.toLocaleString("ko-KR")}억`);
  if (man > 0) parts.push(`${man.toLocaleString("ko-KR")}만`);
  if (cheon > 0) parts.push(`${cheon}천`);
  if (remAfterCheon > 0) parts.push(`${remAfterCheon}`);

  return `${parts.join(" ")} 원`;
}
