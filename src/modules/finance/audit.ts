import type { OfferingRecord } from "@/modules/offerings/types";
import type { ExpenseRecord } from "@/modules/expenses/types";
import type { BankAccount } from "@/modules/settings/types";

/**
 * 재정 변경 감사 로그 (finance_audit_logs)
 *
 *  - 수입(헌금·기타수입)·지출의 추가 / 인라인 수정 / 삭제(휴지통 이동) / 휴지통 복구 / 영구 삭제 /
 *    일괄 입력, 월별 확인 잠금·해제, 통장 기초잔액 변경을 자동 기록합니다.
 *  - 로컬 모드: 이 브라우저 localStorage(`church-admin-finance-audit-v1`)에 추가 전용으로 보관
 *  - 클라우드 모드: Supabase `finance_audit_logs` 에 INSERT (UPDATE/DELETE 는 RLS·트리거로 원천 차단,
 *    작업자 id·이메일·권한·서버 기록 시각은 DB 트리거가 직접 찍어 위조 불가)
 *  - 감사 로그는 ChurchStoreData(백업·복원 대상)와 분리 보관 → 백업 복원으로 이력이 지워지지 않습니다.
 */

/** receipt: 기부금 영수증 직접수정·수기 발급/삭제 (주민등록번호 원문은 절대 기록하지 않음) */
export type FinanceAuditArea =
  | "income"
  | "expense"
  | "month_lock"
  | "account"
  | "receipt";

export type FinanceAuditAction =
  | "create"
  | "bulk_create"
  | "update"
  | "delete"
  | "restore"
  | "permanent_delete"
  | "lock"
  | "unlock"
  | "issue"
  | "cancel";

export interface FinanceAuditChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface FinanceAuditLog {
  id: string;
  /** 작업 시각 (작업한 기기 기준 ISO) */
  at: string;
  /** 서버 기록 시각 (클라우드 모드, DB now()) */
  serverAt?: string;
  actorId?: string;
  actorName: string;
  actorEmail?: string;
  actorRole: string;
  area: FinanceAuditArea;
  action: FinanceAuditAction;
  /** 대상 레코드 id (일괄 입력은 생략) */
  targetId?: string;
  /** 대상 날짜 (YYYY-MM-DD) 또는 월 (YYYY-MM) */
  targetDate?: string;
  /** 대상 요약 (예: "11/24 주정헌금 · 김민수 · 50,000원") */
  summary: string;
  changes: FinanceAuditChange[];
  /** 일괄 입력 건수 등 부가 정보 */
  note?: string;
  /** 아직 서버에 전송되지 않은 기록 (클라우드 모드 화면 표시용) */
  pending?: boolean;
}

export const AUDIT_AREA_LABELS: Record<FinanceAuditArea, string> = {
  income: "수입",
  expense: "지출",
  month_lock: "월잠금",
  account: "통장",
  receipt: "영수증",
};

export const AUDIT_ACTION_LABELS: Record<FinanceAuditAction, string> = {
  create: "추가",
  bulk_create: "일괄 추가",
  update: "수정",
  delete: "삭제(휴지통)",
  restore: "휴지통 복구",
  permanent_delete: "영구 삭제",
  lock: "확인 잠금",
  unlock: "잠금 해제",
  issue: "발급",
  cancel: "발급 취소·삭제",
};

export const AUDIT_ROLE_LABELS: Record<string, string> = {
  pastor: "담임목사",
  viewer: "열람 전용",
  finance: "재정 담당자",
  leader: "목장 리더",
  pending: "승인 대기",
};

/** 감사 로그 작업자 권한 표시 — 겸직은 `viewer+finance` → `열람 전용 + 재정 담당자` */
export function formatAuditRole(role: string): string {
  if (!role) return "";
  return role
    .split("+")
    .map((r) => AUDIT_ROLE_LABELS[r] ?? r)
    .join(" + ");
}

function won(n: number | undefined): string {
  return `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
}

function shortDate(date: string | undefined): string {
  if (!date) return "";
  const [, m, d] = date.split("-");
  return m && d ? `${Number(m)}/${Number(d)}` : date;
}

function text(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "boolean") return v ? "예" : "아니오";
  return String(v);
}

export function summarizeOffering(o: OfferingRecord): string {
  const who = o.bulletinName || o.donorName || "무명";
  return `${shortDate(o.date)} ${o.categoryName} · ${who} · ${won(o.amount)}`;
}

export function summarizeExpense(e: ExpenseRecord): string {
  return `${shortDate(e.date)} ${e.groupName}>${e.categoryName} · ${
    e.memo || "-"
  } · ${won(e.amount)}`;
}

type FieldDef<T> = {
  field: keyof T;
  label: string;
  format?: (v: unknown, accounts?: BankAccount[]) => string;
};

const accountName = (v: unknown, accounts?: BankAccount[]) =>
  accounts?.find((a) => a.id === v)?.name ?? text(v);

const OFFERING_FIELDS: FieldDef<OfferingRecord>[] = [
  { field: "date", label: "일자" },
  { field: "amount", label: "금액", format: (v) => won(v as number) },
  { field: "categoryName", label: "항목" },
  { field: "donorName", label: "헌금자" },
  { field: "bulletinName", label: "주보 표기명" },
  { field: "donorType", label: "헌금자 구분" },
  { field: "method", label: "구분(성전/계좌)" },
  { field: "accountId", label: "통장", format: accountName },
  { field: "memo", label: "내용(메모)" },
];

const EXPENSE_FIELDS: FieldDef<ExpenseRecord>[] = [
  { field: "date", label: "일자" },
  { field: "amount", label: "금액", format: (v) => won(v as number) },
  { field: "groupName", label: "대분류" },
  { field: "categoryName", label: "항목" },
  { field: "memo", label: "내용" },
  { field: "taxType", label: "구분(과세)" },
  { field: "accountId", label: "통장", format: accountName },
  { field: "receiptFileName", label: "증빙 파일" },
];

function diffFields<T>(
  defs: FieldDef<T>[],
  before: T,
  after: T,
  accounts?: BankAccount[]
): FinanceAuditChange[] {
  const out: FinanceAuditChange[] = [];
  defs.forEach((def) => {
    const b = before[def.field] as unknown;
    const a = after[def.field] as unknown;
    const bs = def.format ? def.format(b, accounts) : text(b);
    const as = def.format ? def.format(a, accounts) : text(a);
    if (text(b) === text(a)) return;
    out.push({ field: String(def.field), label: def.label, before: bs, after: as });
  });
  return out;
}

export function diffOffering(
  before: OfferingRecord,
  after: OfferingRecord,
  accounts?: BankAccount[]
): FinanceAuditChange[] {
  return diffFields(OFFERING_FIELDS, before, after, accounts);
}

export function diffExpense(
  before: ExpenseRecord,
  after: ExpenseRecord,
  accounts?: BankAccount[]
): FinanceAuditChange[] {
  return diffFields(EXPENSE_FIELDS, before, after, accounts);
}

/** 추가/삭제 기록용: 레코드 전체 값을 "변경 전 → 변경 후" 한쪽에만 채움 */
export function snapshotOffering(
  o: OfferingRecord,
  side: "before" | "after",
  accounts?: BankAccount[]
): FinanceAuditChange[] {
  return OFFERING_FIELDS.filter((d) => text(o[d.field]) !== "").map((d) => {
    const v = d.format ? d.format(o[d.field], accounts) : text(o[d.field]);
    return {
      field: String(d.field),
      label: d.label,
      before: side === "before" ? v : "",
      after: side === "after" ? v : "",
    };
  });
}

export function snapshotExpense(
  e: ExpenseRecord,
  side: "before" | "after",
  accounts?: BankAccount[]
): FinanceAuditChange[] {
  return EXPENSE_FIELDS.filter((d) => text(e[d.field]) !== "").map((d) => {
    const v = d.format ? d.format(e[d.field], accounts) : text(e[d.field]);
    return {
      field: String(d.field),
      label: d.label,
      before: side === "before" ? v : "",
      after: side === "after" ? v : "",
    };
  });
}

export function newAuditId(): string {
  return `fal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------
// 로컬 모드 보관소 (추가 전용)
// ---------------------------------------------------------------------
export const LOCAL_AUDIT_STORAGE_KEY = "church-admin-finance-audit-v1";
const LOCAL_AUDIT_MAX = 20000;

export function loadLocalAuditLogs(): FinanceAuditLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_AUDIT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as FinanceAuditLog[]) : [];
  } catch {
    return [];
  }
}

export function appendLocalAuditLogs(entries: FinanceAuditLog[]): void {
  if (typeof window === "undefined" || entries.length === 0) return;
  const list = [...entries, ...loadLocalAuditLogs()].slice(0, LOCAL_AUDIT_MAX);
  try {
    window.localStorage.setItem(LOCAL_AUDIT_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 용량 초과 시 오래된 기록부터 절반 정리 후 재시도
    try {
      window.localStorage.setItem(
        LOCAL_AUDIT_STORAGE_KEY,
        JSON.stringify(list.slice(0, Math.floor(list.length / 2)))
      );
    } catch {
      // ignore
    }
  }
}

// ---------------------------------------------------------------------
// 클라우드 행 변환 (public.finance_audit_logs)
// ---------------------------------------------------------------------
export interface FinanceAuditRow {
  id: string;
  area: FinanceAuditArea;
  action: FinanceAuditAction;
  target_month: string | null;
  data: FinanceAuditLog;
  // 아래 값은 DB 트리거가 서버 기준으로 덮어씀 (클라이언트 값은 참고용)
  actor_name?: string;
  actor_email?: string | null;
  actor_role?: string;
  actor_id?: string | null;
  logged_at?: string;
}

export function toAuditRow(log: FinanceAuditLog): FinanceAuditRow {
  const month = (log.targetDate ?? "").slice(0, 7);
  return {
    id: log.id,
    area: log.area,
    action: log.action,
    target_month: /^\d{4}-\d{2}$/.test(month) ? month : null,
    data: { ...log, pending: undefined },
    actor_name: log.actorName,
  };
}

export function fromAuditRow(row: Record<string, unknown>): FinanceAuditLog {
  const data = (row.data ?? {}) as Partial<FinanceAuditLog>;
  return {
    id: String(row.id ?? data.id ?? ""),
    at: String(data.at ?? row.logged_at ?? ""),
    serverAt: row.logged_at ? String(row.logged_at) : undefined,
    actorId: row.actor_id ? String(row.actor_id) : data.actorId,
    // 서버가 찍은 작업자 정보 우선
    actorName: String(row.actor_name || data.actorName || ""),
    actorEmail: row.actor_email ? String(row.actor_email) : data.actorEmail,
    actorRole: String(row.actor_role || data.actorRole || ""),
    area: (row.area as FinanceAuditArea) ?? data.area ?? "income",
    action: (row.action as FinanceAuditAction) ?? data.action ?? "update",
    targetId: data.targetId,
    targetDate: data.targetDate,
    summary: String(data.summary ?? ""),
    changes: Array.isArray(data.changes) ? data.changes : [],
    note: data.note,
  };
}
