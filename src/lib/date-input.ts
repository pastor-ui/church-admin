/**
 * 날짜 입력칸 공통 규칙 — 숫자만 이어서 쳐도(19780120) 1978-01-20 으로 바꿉니다.
 *  - 저장 형식은 항상 YYYY-MM-DD
 */

/** 실제로 있는 날짜인지 (양력 2월 30일 · 13월 등은 false, 음력은 어느 달이든 30일까지) */
export function isCompleteDate(value: string, lunar = false): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1800 || mo < 1 || mo > 12 || d < 1) return false;
  return d <= (lunar ? 30 : new Date(y, mo, 0).getDate());
}

/** 입력 중인 글자를 날짜 모양으로 정리 (숫자 최대 8자리, 하이픈 자동) */
export function formatDateTyping(raw: string): string {
  // `1978-1-20` · `1978. 1. 20` 처럼 월을 한 자리로 적고 다음 칸으로 넘어간 경우 → 01월
  const oneDigitMonth = /^\s*(\d{4})\D+([1-9])\D+(\d{0,2})\D*$/.exec(raw);
  if (oneDigitMonth) {
    return `${oneDigitMonth[1]}-0${oneDigitMonth[2]}-${oneDigitMonth[3]}`;
  }
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)]
    .filter(Boolean)
    .join("-");
}

/** 칸을 떠날 때 마무리: 끝의 하이픈을 떼고, 일을 한 자리만 적었으면 0을 채움 (1978-01-5 → 1978-01-05) */
export function finishDateTyping(value: string): string {
  const trimmed = value.trim().replace(/-+$/, "");
  return trimmed.replace(/^(\d{4}-\d{2})-([1-9])$/, "$1-0$2");
}
