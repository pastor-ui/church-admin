/**
 * 주민등록번호(기부금 영수증 식별번호) 보관·표시 유틸
 *  - 저장 형식: `XXXXXX-XXXXXXX` (숫자 13자리, 하이픈 자동)
 *  - 화면 표시: 항상 `maskResidentId()` → `XXXXXX-X******`
 *  - 원문은 기부금 영수증 법정 서식 인쇄(PDF)와 홈택스 일괄발급 CSV에서만 사용
 */

export function residentIdDigits(raw: string | undefined | null): string {
  return (raw ?? "").replace(/\D/g, "").slice(0, 13);
}

/** 저장용 정규화: 숫자 13자리면 `XXXXXX-XXXXXXX`, 그 외(빈값·자릿수 오류)는 undefined */
export function normalizeResidentId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const d = residentIdDigits(raw);
  if (d.length !== 13) return undefined;
  return `${d.slice(0, 6)}-${d.slice(6)}`;
}

export function isValidResidentIdInput(raw: string): boolean {
  return residentIdDigits(raw).length === 13;
}

/** 입력 중 자동 하이픈 (`800101` → `800101-`, `8001011` → `800101-1`) */
export function formatResidentIdInput(raw: string): string {
  const d = residentIdDigits(raw);
  if (d.length <= 6) return d;
  return `${d.slice(0, 6)}-${d.slice(6)}`;
}

/** 화면 표시용 마스킹: `XXXXXX-X******` (저장값이 없으면 빈 문자열) */
export function maskResidentId(raw: string | undefined | null): string {
  const d = residentIdDigits(raw);
  if (d.length === 0) return "";
  if (d.length <= 6) return `${d}${"*".repeat(Math.max(0, 6 - d.length))}-*******`;
  return `${d.slice(0, 6)}-${d.slice(6, 7)}******`;
}
