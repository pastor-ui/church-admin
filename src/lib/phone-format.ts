/**
 * 한국 전화번호 자동 하이픈 — 숫자만 입력해도 형식에 맞게 `-` 를 넣습니다.
 *  - 휴대폰(010·011 …): 11자리 010-1234-5678, 10자리 010-123-4567
 *  - 서울(02): 9자리 02-123-4567, 10자리 02-1234-5678
 *  - 기타 지역번호·인터넷전화(031·070 …): 10자리 031-123-4567, 11자리 070-1234-5678
 *  - 대표번호(1588·1544 … 8자리): 1588-1234
 * 숫자가 아닌 문자는 무시합니다. 입력 중(자릿수 부족)에도 자연스럽게 점진 표시합니다.
 */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function maxDigitsFor(d: string): number {
  if (d.startsWith("02")) return 10;
  if (/^1[5-9]/.test(d)) return 8;
  return 11;
}

export function formatKoreanPhone(value: string): string {
  let d = phoneDigits(value);
  if (!d) return "";
  d = d.slice(0, maxDigitsFor(d));

  // 서울 02
  if (d.startsWith("02")) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `02-${d.slice(2)}`;
    if (d.length <= 9) return `02-${d.slice(2, 5)}-${d.slice(5)}`;
    return `02-${d.slice(2, 6)}-${d.slice(6)}`;
  }

  // 대표번호 1588-1234 (0으로 시작하지 않는 15xx~19xx)
  if (/^1[5-9]/.test(d)) {
    if (d.length <= 4) return d;
    return `${d.slice(0, 4)}-${d.slice(4)}`;
  }

  // 휴대폰·지역번호·인터넷전화 (앞 3자리)
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

/**
 * 입력 변화(prev → next)를 받아 다음 표시값을 계산합니다.
 * 하이픈 바로 뒤에서 백스페이스를 누르면(숫자는 그대로, 하이픈만 지워짐)
 * 하이픈 앞의 숫자 1개를 함께 지워 막힘 없이 지워지게 합니다.
 */
export function nextPhoneValue(prev: string, next: string): string {
  const prevD = phoneDigits(prev);
  let nextD = phoneDigits(next);
  if (next.length < prev.length && nextD === prevD && nextD.length > 0) {
    let i = 0;
    while (i < next.length && prev[i] === next[i]) i += 1;
    const digitsBefore = phoneDigits(prev.slice(0, i)).length;
    if (digitsBefore > 0) {
      nextD = nextD.slice(0, digitsBefore - 1) + nextD.slice(digitsBefore);
    }
  }
  return formatKoreanPhone(nextD);
}

/**
 * 화면 표시용 전화번호 정리 — 저장된 번호에 하이픈이 빠지거나 어긋나 있어도
 * (예: `0101234-5678`, `01012345678`) 자릿수가 맞으면 `010-1234-5678` 형식으로 보여 줍니다.
 * 자릿수가 맞지 않는 번호(해외·내선 등)는 저장된 값을 그대로 돌려줍니다.
 */
export function formatPhoneDisplay(value?: string | null): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("+")) return raw;
  const d = phoneDigits(raw);
  const ok =
    (d.startsWith("02") && (d.length === 9 || d.length === 10)) ||
    (/^1[5-9]/.test(d) && d.length === 8) ||
    (d.startsWith("0") && !d.startsWith("02") && (d.length === 10 || d.length === 11));
  return ok ? formatKoreanPhone(d) : raw;
}
