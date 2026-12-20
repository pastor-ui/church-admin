/**
 * 재정 '월별 확인 잠금(결재 완료)' — 담임목사만 켜고 끌 수 있는 월(YYYY-MM) 단위 잠금
 *
 *  - 실시간 주통장 잔액 합산은 그대로 유지합니다 (잠금은 "수정 차단"만 담당).
 *  - 잠긴 달의 헌금·지출은 추가 · 인라인 수정 · 삭제 · 휴지통 복구 · CSV/고정지출 일괄 입력이 모두 차단됩니다.
 *  - 화면 차단은 스토어(mock-store)가, 서버 차단은 Supabase 트리거(guard_finance_month_lock)가 이중으로 담당합니다.
 *  - 저장 위치: ChurchStoreData.financeMonthLocks ↔ Supabase `finance_month_locks` (id = 'YYYY-MM')
 */

export interface FinanceMonthLock {
  /** = month ('YYYY-MM') */
  id: string;
  month: string;
  lockedAt: string; // ISO
  lockedById?: string;
  lockedByName: string;
  lockedByEmail?: string;
}

export const FINANCE_LOCK_MESSAGE =
  "결재 완료(확인 잠금)된 월의 재정 내역은 수정할 수 없습니다. 수정이 필요하면 담임목사 잠금 해제 후 진행해 주세요.";

/** 잠금 차단 알림 이벤트 (detail: { months: string[] }) — AppShell 토스트가 수신 */
export const FINANCE_LOCKED_EVENT = "church-admin:finance-locked";

const MONTH_RE = /^\d{4}-\d{2}$/;

export function isValidMonthKey(month: string): boolean {
  return MONTH_RE.test(month);
}

/** 'YYYY-MM-DD' → 'YYYY-MM' (형식이 아니면 빈 문자열) */
export function monthOfDate(date: string | undefined | null): string {
  const m = (date ?? "").slice(0, 7);
  return isValidMonthKey(m) ? m : "";
}

export function buildLockedMonthSet(
  locks: FinanceMonthLock[] | undefined
): Set<string> {
  return new Set((locks ?? []).map((l) => l.id));
}

/** 주어진 날짜들 중 잠긴 달 목록 (중복 제거·정렬) */
export function findLockedMonths(
  locks: FinanceMonthLock[] | undefined,
  dates: (string | undefined | null)[]
): string[] {
  const set = buildLockedMonthSet(locks);
  if (set.size === 0) return [];
  const hit = new Set<string>();
  dates.forEach((d) => {
    const m = monthOfDate(d);
    if (m && set.has(m)) hit.add(m);
  });
  return Array.from(hit).sort();
}

export function formatMonthLabel(month: string): string {
  if (!isValidMonthKey(month)) return month;
  const [y, m] = month.split("-");
  return `${y}년 ${Number(m)}월`;
}

let lastLockedNoticeAt = 0;
/** 잠금 차단 토스트 발행 (연속 호출 시 1회로 디바운스) */
export function notifyFinanceLocked(months: string[]) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastLockedNoticeAt < 400) return;
  lastLockedNoticeAt = now;
  window.setTimeout(
    () =>
      window.dispatchEvent(
        new CustomEvent(FINANCE_LOCKED_EVENT, { detail: { months } })
      ),
    0
  );
}

export function normalizeFinanceMonthLocks(raw: unknown): FinanceMonthLock[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, FinanceMonthLock>();
  raw.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const r = item as Partial<FinanceMonthLock>;
    const month = String(r.month ?? r.id ?? "");
    if (!isValidMonthKey(month)) return;
    byId.set(month, {
      id: month,
      month,
      lockedAt: String(r.lockedAt ?? ""),
      lockedById: r.lockedById,
      lockedByName: String(r.lockedByName ?? ""),
      lockedByEmail: r.lockedByEmail,
    });
  });
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}
