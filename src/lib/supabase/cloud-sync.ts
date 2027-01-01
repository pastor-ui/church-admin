import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChurchStoreData } from "@/lib/mock-store";
import { isVisitorRow, normalizeAttendanceVisitors, toVisitorRow } from "@/modules/attendance/visitors";
import type { UserRole } from "@/modules/auth/types";
import type { Member } from "@/modules/members/types";
import type { ExternalDonor } from "@/modules/offerings/types";
import type { DonationReceiptIssuance } from "@/modules/receipts/types";

/**
 * Supabase 동기화 엔진 (클라우드 모드 전용)
 *
 * 설계 요약
 *  - 앱 상태(ChurchStoreData)는 그대로 유지하고, 컬렉션마다 1개 테이블(id + data jsonb)로 저장합니다.
 *    → 기존 UI/스토어 로직을 한 줄도 바꾸지 않고 클라우드 저장소를 붙일 수 있습니다.
 *  - 변경분(diff)만 upsert/delete 하며, 접근 제어는 서버 RLS(supabase/install.sql)가 최종 결정합니다.
 *  - 이 파일은 mock-store 와의 순환 참조를 피하기 위해 타입만 import 하고,
 *    정규화 함수(normalizeStoreData)는 호출 측에서 주입받습니다.
 */

export type CloudRow = { id: string } & Record<string, unknown>;
type RowSignatureMap = Map<string, string>;
/** 테이블명 → (행 id → 직렬화 서명) */
export type SyncedState = Record<string, RowSignatureMap>;

type Draft = Record<string, unknown>;

interface TableDef {
  table: string;
  read: UserRole[];
  write: UserRole[];
  extract: (d: ChurchStoreData) => CloudRow[];
  apply: (draft: Draft, rows: CloudRow[]) => void;
  /**
   * 나중에 추가된 테이블(예: member_identities) — 서버에 아직 SQL 패치가 실행되지 않아
   * 테이블이 없으면 읽기는 빈 목록으로 처리해 앱 로딩을 막지 않음
   */
  optional?: boolean;
  /** 이 id 의 행만 받음 (같은 테이블에 따로 불러오는 큰 행이 있을 때) */
  onlyIds?: readonly string[];
}

/** 겸직: 권한 합집합 중 하나라도 허용되면 읽기/쓰기 (서버 RLS 도 같은 합집합 기준) */
function canReadTable(def: TableDef, roles: readonly UserRole[]): boolean {
  return def.read.some((r) => roles.includes(r));
}

function canWriteTable(def: TableDef, roles: readonly UserRole[]): boolean {
  return def.write.some((r) => roles.includes(r));
}

const ALL_READERS: UserRole[] = ["pastor", "viewer"];
const FINANCE_READERS: UserRole[] = ["pastor", "viewer", "finance"];
const FINANCE_WRITERS: UserRole[] = ["pastor", "finance"];

function jsonCollection<T extends { id: string }>(
  table: string,
  key: keyof ChurchStoreData,
  read: UserRole[],
  write: UserRole[],
  extras?: (item: T) => Record<string, unknown>
): TableDef {
  return {
    table,
    read,
    write,
    extract: (d) =>
      (d[key] as unknown as T[]).map((item) => ({
        id: item.id,
        data: item,
        ...(extras ? extras(item) : {}),
      })),
    apply: (draft, rows) => {
      draft[key as string] = rows.map((r) => r.data);
    },
  };
}

/** 삭제 보관함(휴지통)은 id 가 record.id 에 있음 */
function trashCollection(
  table: string,
  key: "deletedOfferings" | "deletedExpenses"
): TableDef {
  return {
    table,
    read: FINANCE_READERS,
    write: FINANCE_WRITERS,
    extract: (d) =>
      (d[key] as { record: { id: string } }[]).map((item) => ({
        id: item.record.id,
        data: item,
      })),
    apply: (draft, rows) => {
      draft[key] = rows.map((r) => r.data);
    },
  };
}

// members 테이블(열람 전용도 읽음)에 넣지 않고 별도 테이블로 분리하는 민감 필드
const MEMBER_PRIVATE_KEYS = [
  "pastoralNote",
  "pastoralNoteUpdatedAt",
  "residentId",
] as const;

export const SYNC_TABLES: TableDef[] = [
  jsonCollection(
    "cell_groups",
    "cellGroups",
    ["pastor", "viewer", "finance", "leader"],
    ["pastor"]
  ),
  jsonCollection("group_snapshots", "groupSnapshots", ALL_READERS, ["pastor"]),
  jsonCollection("ministry_teams", "ministryTeams", ALL_READERS, ["pastor"]),
  // 성도: 목회 노트는 별도 테이블(pastoral_notes)로 분리 저장 → 열람 전용 공개 스위치·리더 보호
  {
    table: "members",
    read: ALL_READERS,
    write: ["pastor"],
    extract: (d) =>
      d.members.map((m) => {
        const rest: Record<string, unknown> = { ...m };
        MEMBER_PRIVATE_KEYS.forEach((k) => delete rest[k]);
        return {
          id: m.id,
          name: m.name,
          cell_group_id: m.cellGroupId || null,
          status: m.status,
          data: rest,
        };
      }),
    apply: (draft, rows) => {
      draft.members = rows.map((r) => ({
        pastoralNote: "",
        pastoralNoteUpdatedAt: "",
        ...(r.data as object),
      }));
    },
  },
  {
    table: "pastoral_notes",
    read: ALL_READERS,
    write: ["pastor"],
    extract: (d) =>
      d.members
        .filter((m) => (m.pastoralNote ?? "").trim() !== "")
        .map((m) => ({
          id: m.id,
          note: m.pastoralNote,
          note_date: m.pastoralNoteUpdatedAt || null,
        })),
    apply: (draft, rows) => {
      const noteById = new Map(rows.map((r) => [r.id, r]));
      const members = (draft.members as Member[] | undefined) ?? [];
      draft.members = members.map((m) => {
        const n = noteById.get(m.id);
        return n
          ? {
              ...m,
              pastoralNote: String(n.note ?? ""),
              pastoralNoteUpdatedAt: String(n.note_date ?? ""),
            }
          : m;
      });
    },
  },
  // 주민등록번호(기부금 영수증 식별번호): 담임목사만 직접 읽기·쓰기 (재정 담당자는 finance_member_directory RPC로 수신)
  {
    table: "member_identities",
    read: ["pastor"],
    write: ["pastor"],
    optional: true,
    extract: (d) =>
      d.members
        .filter((m) => (m.residentId ?? "").trim() !== "")
        .map((m) => ({ id: m.id, resident_id: m.residentId })),
    apply: (draft, rows) => {
      const byId = new Map(rows.map((r) => [r.id, r]));
      const members = (draft.members as Member[] | undefined) ?? [];
      draft.members = members.map((m) => {
        const row = byId.get(m.id);
        return row && typeof row.resident_id === "string"
          ? { ...m, residentId: row.resident_id }
          : m;
      });
    },
  },
  jsonCollection("visitations", "visitations", ALL_READERS, ["pastor"]),
  jsonCollection("programs", "programs", ALL_READERS, ["pastor"]),
  // 주일 오전 출석: (날짜, 성도) 1행 — 목장 리더는 본인 목장 성도 행만 읽기/쓰기
  {
    table: "sunday_attendance",
    read: ["pastor", "viewer", "leader"],
    write: ["pastor", "leader"],
    extract: (d) =>
      d.sundayMorningAttendance.flatMap((rec) =>
        Array.from(new Set(rec.memberIds)).map((memberId) => ({
          id: `${rec.date}|${memberId}`,
          att_date: rec.date,
          member_id: memberId,
        }))
      ),
    apply: (draft, rows) => {
      const byDate = new Map<string, string[]>();
      rows.forEach((r) => {
        const date = String(r.att_date);
        const list = byDate.get(date) ?? [];
        list.push(String(r.member_id));
        byDate.set(date, list);
      });
      draft.sundayMorningAttendance = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, memberIds]) => ({ date, memberIds }));
    },
  },
  // 오후예배·양육 과정 출석 + 방문자 출석(kind "visitor") — 권한이 같아 한 테이블에 저장
  {
    table: "afternoon_sessions",
    read: ALL_READERS,
    write: ["pastor"],
    extract: (d) =>
      [...d.afternoonSessions, ...d.attendanceVisitors.map(toVisitorRow)].map((r) => ({
        id: r.id,
        data: r,
      })),
    apply: (draft, rows) => {
      const data = rows.map((r) => r.data);
      draft.afternoonSessions = data.filter((r) => !isVisitorRow(r));
      draft.attendanceVisitors = normalizeAttendanceVisitors(data);
    },
  },
  // 목장 리더 보고 + 출석 완료 기록(kind "lock") — 둘 다 목장(group_id)별 권한이라 한 테이블에 저장
  {
    table: "leader_reports",
    read: ["pastor", "viewer", "leader"],
    write: ["pastor", "leader"],
    extract: (d) =>
      [...d.leaderReports, ...d.attendanceLocks].map((r) => ({
        id: r.id,
        data: r,
        group_id: r.groupId,
      })),
    apply: (draft, rows) => {
      const isLock = (r: CloudRow) => (r.data as { kind?: string } | null)?.kind === "lock";
      draft.leaderReports = rows.filter((r) => !isLock(r)).map((r) => r.data);
      draft.attendanceLocks = rows.filter(isLock).map((r) => r.data);
    },
  },
  // 외부 헌금자: 열람 전용도 읽는 테이블이므로 주민등록번호는 빼고 저장 (→ donor_identities)
  {
    table: "external_donors",
    read: FINANCE_READERS,
    write: FINANCE_WRITERS,
    extract: (d) =>
      d.externalDonors.map((item) => {
        const rest: Record<string, unknown> = { ...item };
        delete rest.residentId;
        return { id: item.id, data: rest };
      }),
    apply: (draft, rows) => {
      draft.externalDonors = rows.map((r) => r.data);
    },
  },
  // 월별 확인 잠금(결재 완료): 담임목사만 쓰기 — 헌금·지출보다 먼저 전송(해제 → 수정 순서 보장)
  jsonCollection("finance_month_locks", "financeMonthLocks", FINANCE_READERS, ["pastor"]),
  jsonCollection("offerings", "offerings", FINANCE_READERS, FINANCE_WRITERS),
  trashCollection("deleted_offerings", "deletedOfferings"),
  jsonCollection("expenses", "expenses", FINANCE_READERS, FINANCE_WRITERS),
  trashCollection("deleted_expenses", "deletedExpenses"),
  jsonCollection(
    "recurring_expense_templates",
    "recurringExpenseTemplates",
    FINANCE_READERS,
    FINANCE_WRITERS
  ),
  // 영수증 발급대장: 직접수정·수기 발급본의 주민등록번호는 빼고 저장 (→ donor_identities)
  {
    table: "receipt_issuances",
    read: FINANCE_READERS,
    write: FINANCE_WRITERS,
    extract: (d) =>
      d.receiptIssuances.map((item) => {
        if (!item.finalContent) return { id: item.id, data: item };
        const finalContent: Record<string, unknown> = { ...item.finalContent };
        delete finalContent.residentId;
        return { id: item.id, data: { ...item, finalContent } };
      }),
    apply: (draft, rows) => {
      draft.receiptIssuances = rows.map((r) => r.data);
    },
  },
  // 외부 헌금자·영수증 발급본 주민등록번호: 담임목사·재정 담당자만 읽기·쓰기 (열람 전용·목장 리더 차단)
  // id = "external:<외부 헌금자 id>" | "receipt:<발급 기록 id>"
  {
    table: "donor_identities",
    read: FINANCE_WRITERS,
    write: FINANCE_WRITERS,
    optional: true,
    extract: (d) => [
      ...d.externalDonors
        .filter((x) => (x.residentId ?? "").trim() !== "")
        .map((x) => ({ id: `external:${x.id}`, resident_id: x.residentId })),
      ...d.receiptIssuances
        .filter((r) => (r.finalContent?.residentId ?? "").trim() !== "")
        .map((r) => ({
          id: `receipt:${r.id}`,
          resident_id: r.finalContent?.residentId,
        })),
    ],
    apply: (draft, rows) => {
      const byId = new Map(
        rows
          .filter((r) => typeof r.resident_id === "string")
          .map((r) => [r.id, String(r.resident_id)] as const)
      );
      const donors = (draft.externalDonors as ExternalDonor[] | undefined) ?? [];
      draft.externalDonors = donors.map((x) => {
        const rid = byId.get(`external:${x.id}`);
        return rid ? { ...x, residentId: rid } : x;
      });
      const issuances =
        (draft.receiptIssuances as DonationReceiptIssuance[] | undefined) ?? [];
      draft.receiptIssuances = issuances.map((r) => {
        const rid = byId.get(`receipt:${r.id}`);
        return rid && r.finalContent
          ? { ...r, finalContent: { ...r.finalContent, residentId: rid } }
          : r;
      });
    },
  },
  // 교회 설정 · 검산 기록 (단일 행 × 2). 증빙 서류 그림(receiptDoc:…)은 영수증 창에서만 따로 받음
  {
    table: "church_meta",
    read: FINANCE_READERS,
    write: FINANCE_WRITERS,
    onlyIds: ["settings", "verifiedOfferingDates"],
    extract: (d) => [
      { id: "settings", data: d.settings },
      { id: "verifiedOfferingDates", data: d.verifiedOfferingDates },
    ],
    apply: (draft, rows) => {
      rows.forEach((r) => {
        if (r.id === "settings") draft.settings = r.data;
        if (r.id === "verifiedOfferingDates")
          draft.verifiedOfferingDates = r.data;
      });
    },
  },
];

/** church_meta 안에서 영수증 증빙 서류 그림 한 쪽을 담은 행 (modules/receipts/receipt-docs.ts) */
export const RECEIPT_DOC_ROW_PREFIX = "receiptDoc:";

const PAGE_SIZE = 1000;
const UPSERT_CHUNK = 100;

function signature(row: CloudRow): string {
  return JSON.stringify(row);
}

function buildSignatureMap(rows: CloudRow[]): RowSignatureMap {
  const map: RowSignatureMap = new Map();
  rows.forEach((r) => map.set(r.id, signature(r)));
  return map;
}

/** 현재 데이터 전체의 서명 스냅샷 (동기화 기준점) */
export function buildSyncedState(data: ChurchStoreData): SyncedState {
  const out: SyncedState = {};
  SYNC_TABLES.forEach((def) => {
    out[def.table] = buildSignatureMap(def.extract(data));
  });
  return out;
}

export function isSameSyncedState(a: SyncedState, b: SyncedState): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const ma = a[key];
    const mb = b[key];
    if (!ma || !mb || ma.size !== mb.size) return false;
    for (const [id, sig] of ma) {
      if (mb.get(id) !== sig) return false;
    }
  }
  return true;
}

/** 로컬 변경이 아직 클라우드에 반영되지 않았는지 */
export function hasPendingChanges(
  synced: SyncedState,
  data: ChurchStoreData,
  roles: readonly UserRole[]
): boolean {
  return SYNC_TABLES.some((def) => {
    if (!canWriteTable(def, roles)) return false;
    const prev = synced[def.table] ?? new Map();
    const rows = def.extract(data);
    if (rows.length !== prev.size) return true;
    return rows.some((r) => prev.get(r.id) !== signature(r));
  });
}

/** 테이블이 아직 없는 경우(SQL 패치 미실행)의 오류인지 */
function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

/** 시간 초과·일시적 네트워크 오류 시 줄여서 다시 시도할 페이지 크기 */
const FALLBACK_PAGE_SIZE = 400;
/** 같은 커서 위치에서 자동 재시도 횟수 */
const PAGE_RETRY_LIMIT = 2;

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

/** statement timeout(57014)·네트워크 끊김 등 잠시 뒤 다시 시도하면 될 수 있는 오류인지 */
function isRetryableError(error: PostgrestLikeError): boolean {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return (
    code === "57014" ||
    code === "PGRST000" ||
    code === "PGRST001" ||
    code === "PGRST003" ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("connection") ||
    msg.includes("upstream") ||
    msg.includes("503") ||
    msg.includes("504")
  );
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** 커서 한 페이지: id 오름차순 + (두 번째 페이지부터) id > lastId + limit — 기본키 인덱스만 사용 */
async function fetchCursorPage(
  client: SupabaseClient,
  table: string,
  lastId: string | null,
  size: number,
  onlyIds?: readonly string[]
): Promise<{ rows: CloudRow[] | null; error: PostgrestLikeError | null }> {
  try {
    let query = client.from(table).select("*").order("id", { ascending: true });
    if (lastId !== null) query = query.gt("id", lastId);
    if (onlyIds) query = query.in("id", [...onlyIds]);
    const res = await query.limit(size);
    if (res.error) return { rows: null, error: res.error };
    return { rows: (res.data ?? []) as CloudRow[], error: null };
  } catch (err) {
    // fetch 자체가 throw 한 경우(오프라인 등)도 재시도 대상으로 취급
    return {
      rows: null,
      error: { message: err instanceof Error ? err.message : String(err ?? "network error") },
    };
  }
}

/**
 * 테이블 전체 행 조회 (4-2.37 커서 페이지네이션)
 *  - count(exact)·OFFSET(range) 없이 기본키(id) 인덱스 순서대로 1,000건씩 순차 조회
 *    (첫 페이지: order id + limit, 다음 페이지: id > 직전 마지막 id)
 *  - 반환 건수가 페이지 크기보다 적으면 끝 → 행 누락·중복 없음
 *  - statement timeout(57014)·일시적 네트워크 오류는 같은 커서 위치에서
 *    페이지 크기를 400건으로 낮춰 최대 2회 자동 재시도(그 테이블 남은 구간도 400건 유지)
 */
async function fetchAllRows(
  client: SupabaseClient,
  table: string,
  optional = false,
  onlyIds?: readonly string[]
): Promise<CloudRow[]> {
  const out: CloudRow[] = [];
  let lastId: string | null = null;
  let size = PAGE_SIZE;
  for (;;) {
    let attempt = 0;
    let page: CloudRow[] | null = null;
    for (;;) {
      const res = await fetchCursorPage(client, table, lastId, size, onlyIds);
      if (!res.error) {
        page = res.rows ?? [];
        break;
      }
      if (lastId === null && optional && isMissingTableError(res.error)) return [];
      if (attempt < PAGE_RETRY_LIMIT && isRetryableError(res.error)) {
        attempt += 1;
        size = Math.min(size, FALLBACK_PAGE_SIZE);
        await sleep(600 * attempt);
        continue;
      }
      throw new Error(`${table}: ${res.error.message ?? "조회 실패"}`);
    }
    out.push(...page);
    if (page.length < size) break;
    const nextId = page[page.length - 1]?.id;
    // id 가 없거나 커서가 앞으로 가지 않으면(이론상 불가) 무한 반복 방지
    if (typeof nextId !== "string" || nextId === lastId) break;
    lastId = nextId;
  }
  return out;
}

/** 초기 전체 수신 시 동시에 조회하는 테이블 수 (무료 플랜 DB CPU 보호) */
const TABLE_CONCURRENCY = 4;
/** 대용량 테이블 — 동시에 최대 2개만 조회해 가벼운 설정·교적·목장 테이블이 뒤로 밀리지 않게 함 */
const HEAVY_TABLES = new Set([
  "offerings",
  "expenses",
  "deleted_offerings",
  "deleted_expenses",
]);
const HEAVY_CONCURRENCY = 2;

/**
 * 테이블 여러 개를 동시 실행 수 제한으로 조회
 *  - 레인 4개 중 대용량 테이블은 최대 2개 레인만 사용, 나머지 레인은 가벼운 테이블을 먼저 처리
 *  - 가벼운 테이블이 모두 끝나면 남은 대용량 테이블이 빈 레인을 이어서 사용
 */
async function fetchTablesLimited(
  client: SupabaseClient,
  defs: readonly TableDef[]
): Promise<Map<TableDef, CloudRow[]>> {
  const heavy = defs.filter((d) => HEAVY_TABLES.has(d.table));
  const light = defs.filter((d) => !HEAVY_TABLES.has(d.table));
  const results = new Map<TableDef, CloudRow[]>();
  let heavyRunning = 0;
  let failed: unknown = null;

  const next = (): { def: TableDef; isHeavy: boolean } | null => {
    if (heavy.length > 0 && heavyRunning < HEAVY_CONCURRENCY) {
      return { def: heavy.shift() as TableDef, isHeavy: true };
    }
    if (light.length > 0) return { def: light.shift() as TableDef, isHeavy: false };
    if (heavy.length > 0) return { def: heavy.shift() as TableDef, isHeavy: true };
    return null;
  };

  const worker = async () => {
    for (;;) {
      if (failed) return;
      const job = next();
      if (!job) return;
      if (job.isHeavy) heavyRunning += 1;
      try {
        results.set(
          job.def,
          await fetchAllRows(client, job.def.table, job.def.optional, job.def.onlyIds)
        );
      } catch (err) {
        if (!failed) failed = err;
        return;
      } finally {
        if (job.isHeavy) heavyRunning -= 1;
      }
    }
  };

  const lanes = Math.min(TABLE_CONCURRENCY, defs.length);
  await Promise.all(Array.from({ length: lanes }, () => worker()));
  if (failed) throw failed;
  return results;
}

interface RpcMemberRow {
  [key: string]: unknown;
}

/** 테이블명 → (행 id → 서버 updated_at ISO) */
export type UpdatedAtIndex = Record<string, Record<string, string>>;

export interface CloudPullResult {
  data: ChurchStoreData;
  synced: SyncedState;
  /** 서버 행별 마지막 수정 시각 (복원 전 비교용) */
  updatedAt: UpdatedAtIndex;
}

export async function pullCloudData(
  client: SupabaseClient,
  roles: readonly UserRole[],
  normalize: (raw: unknown) => ChurchStoreData
): Promise<CloudPullResult> {
  const draft: Draft = {
    cellGroups: [],
    groupSnapshots: [],
    ministryTeams: [],
    members: [],
    visitations: [],
    programs: [],
    sundayMorningAttendance: [],
    afternoonSessions: [],
    attendanceVisitors: [],
    leaderReports: [],
    attendanceLocks: [],
    externalDonors: [],
    offerings: [],
    deletedOfferings: [],
    expenses: [],
    deletedExpenses: [],
    recurringExpenseTemplates: [],
    receiptIssuances: [],
    verifiedOfferingDates: {},
    financeMonthLocks: [],
  };

  const readable = SYNC_TABLES.filter((def) => canReadTable(def, roles));
  const results = await fetchTablesLimited(client, readable);
  // SYNC_TABLES 순서(members → pastoral_notes)를 보장
  const updatedAt: UpdatedAtIndex = {};
  readable.forEach((def) => {
    const rows = results.get(def) ?? [];
    const idx: Record<string, string> = {};
    rows.forEach((r) => {
      if (typeof r.updated_at === "string") idx[r.id] = r.updated_at;
    });
    updatedAt[def.table] = idx;
    def.apply(
      draft,
      rows.map((r) => {
        const rest: CloudRow = { ...r };
        delete rest.updated_at;
        return rest;
      })
    );
  });

  // 재정 담당자 / 목장 리더: 성도 원본 테이블 접근 불가 → 서버 함수(보안 정의자)로 최소 정보만 수신
  // 겸직이면 합집합: 열람 전용 겸직은 성도 테이블을 그대로 읽고, 필요한 칸만 RPC 로 보강
  const has = (r: UserRole) => roles.includes(r);
  const membersFromTable = has("pastor") || has("viewer");
  const toMemberRows = (rows: RpcMemberRow[]) =>
    rows.map((m) => ({ pastoralNote: "", pastoralNoteUpdatedAt: "", ...m }));

  if (!has("pastor") && has("finance")) {
    const { data, error } = await client.rpc("finance_member_directory");
    if (error) throw new Error(`finance_member_directory: ${error.message}`);
    const rows = (data ?? []) as RpcMemberRow[];
    if (membersFromTable) {
      // 열람 전용 + 재정: 기부금 영수증용 주민등록번호만 덧붙임 (화면에는 항상 마스킹)
      const ridById = new Map(
        rows
          .filter((r) => typeof r.residentId === "string" && r.residentId !== "")
          .map((r) => [String(r.id), String(r.residentId)] as const)
      );
      const members = (draft.members as Member[] | undefined) ?? [];
      draft.members = members.map((m) => {
        const rid = ridById.get(m.id);
        return rid ? { ...m, residentId: rid } : m;
      });
    } else {
      draft.members = toMemberRows(rows);
    }
  }
  if (!has("pastor") && has("leader") && !membersFromTable) {
    const { data, error } = await client.rpc("leader_roster");
    if (error) throw new Error(`leader_roster: ${error.message}`);
    const roster = (data ?? []) as RpcMemberRow[];
    if (has("finance")) {
      // 재정 + 목장 리더: 재정 최소 정보에 담당 목장 목원의 연락처·생일만 덧붙임
      const rosterById = new Map(roster.map((r) => [String(r.id), r] as const));
      const members = (draft.members as RpcMemberRow[] | undefined) ?? [];
      const merged = members.map((m) => {
        const r = rosterById.get(String(m.id));
        if (!r) return m;
        rosterById.delete(String(m.id));
        return {
          ...m,
          phone: r.phone ?? m.phone,
          birthDate: r.birthDate,
          birthCalendar: r.birthCalendar,
          previousGroupId: r.previousGroupId,
        };
      });
      draft.members = [...merged, ...toMemberRows(Array.from(rosterById.values()))];
    } else {
      draft.members = toMemberRows(roster);
    }
  }
  if (!membersFromTable && !has("finance") && has("leader")) {
    const info = await client.rpc("church_public_info");
    if (info.error) throw new Error(`church_public_info: ${info.error.message}`);
    draft.settings = { ...(info.data as object | null) };
  }

  const data = normalize(draft);
  return { data, synced: buildSyncedState(data), updatedAt };
}

/** 서로 덧붙여 저장되는 테이블 묶음 (하나만 바뀌어도 묶음 전체를 같은 순서로 다시 적용) */
const TABLE_GROUPS: string[][] = [
  ["members", "pastoral_notes", "member_identities"],
  ["external_donors", "receipt_issuances", "donor_identities"],
];
/** 담임목사가 아니면 성도 정보가 서버 함수(RPC)로 합쳐지므로 부분 갱신 대신 전체 수신 */
const MEMBER_TABLES = new Set(TABLE_GROUPS[0]);

export function isSyncTable(table: string): boolean {
  return SYNC_TABLES.some((def) => def.table === table);
}

/**
 * 실시간 알림 부분 갱신
 *  - 변경 알림이 온 테이블만 서버에서 다시 받아 현재 데이터(base)에 합칩니다.
 *  - base 는 미전송 변경이 없는(서버 기준점과 같은) 상태여야 합니다(호출 측 확인).
 *  - 성도 관련 테이블을 담임목사가 아닌 권한이 받는 경우 등 부분 갱신이 안전하지 않으면 null
 *    → 호출 측이 전체 수신(pullCloudData)으로 대체
 */
export async function pullCloudTables(
  client: SupabaseClient,
  roles: readonly UserRole[],
  normalize: (raw: unknown) => ChurchStoreData,
  base: ChurchStoreData,
  tables: readonly string[]
): Promise<CloudPullResult | null> {
  const readable = SYNC_TABLES.filter((def) => canReadTable(def, roles));
  const wanted = new Set(tables);
  // 새가족팀 삭제 여부는 설정에, 목장 목록은 cell_groups 에 있어 설정이 바뀌면 목장도 함께 다시 받음
  if (wanted.has("church_meta")) wanted.add("cell_groups");
  const targets = readable.filter((def) => wanted.has(def.table));
  if (targets.length === 0) {
    return { data: base, synced: buildSyncedState(base), updatedAt: {} };
  }
  if (
    !roles.includes("pastor") &&
    targets.some((def) => MEMBER_TABLES.has(def.table))
  ) {
    return null;
  }

  const fetched = new Map<string, CloudRow[]>();
  const results = await fetchTablesLimited(client, targets);
  const updatedAt: UpdatedAtIndex = {};
  results.forEach((rows, def) => {
    const idx: Record<string, string> = {};
    fetched.set(
      def.table,
      rows.map((r) => {
        if (typeof r.updated_at === "string") idx[r.id] = r.updated_at;
        const rest: CloudRow = { ...r };
        delete rest.updated_at;
        return rest;
      })
    );
    updatedAt[def.table] = idx;
  });

  // 다시 적용할 테이블 = 대상 + 대상이 속한 묶음의 나머지 (SYNC_TABLES 순서 유지)
  const reapply = new Set(targets.map((d) => d.table));
  TABLE_GROUPS.forEach((group) => {
    if (group.some((t) => reapply.has(t))) group.forEach((t) => reapply.add(t));
  });
  const draft: Draft = { ...(base as unknown as Draft) };
  readable.forEach((def) => {
    if (!reapply.has(def.table)) return;
    def.apply(draft, fetched.get(def.table) ?? def.extract(base));
  });

  const data = normalize(draft);
  return { data, synced: buildSyncedState(data), updatedAt };
}

export interface PushResult {
  synced: SyncedState;
  changedRows: number;
  errors: string[];
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** 테이블별 미전송 변경분 (upsert 할 행 / delete 할 id) */
export type PendingDiff = Record<string, { upserts: CloudRow[]; deletes: string[] }>;

/** 이전 동기화 기준점 대비 아직 서버에 반영되지 않은 변경분 계산 (쓰기 권한 테이블만) */
export function computePendingDiff(
  synced: SyncedState,
  next: ChurchStoreData,
  roles: readonly UserRole[]
): PendingDiff {
  const out: PendingDiff = {};
  for (const def of SYNC_TABLES) {
    if (!canWriteTable(def, roles)) continue;
    const prevMap = synced[def.table] ?? new Map<string, string>();
    const rows = def.extract(next);
    const nextIds = new Set<string>();
    const upserts: CloudRow[] = [];
    rows.forEach((r) => {
      nextIds.add(r.id);
      if (prevMap.get(r.id) !== signature(r)) upserts.push(r);
    });
    const deletes = Array.from(prevMap.keys()).filter((id) => !nextIds.has(id));
    if (upserts.length > 0 || deletes.length > 0) {
      out[def.table] = { upserts, deletes };
    }
  }
  return out;
}

export function countPendingDiff(diff: PendingDiff): number {
  return Object.values(diff).reduce(
    (sum, t) => sum + t.upserts.length + t.deletes.length,
    0
  );
}

/**
 * 미전송 대기열(PendingDiff)을 서버 기준 데이터 위에 덮어 적용 → 다시 저장할 로컬 데이터 생성
 * (읽기 가능한 테이블만 재구성 — 재정 담당자·목장 리더의 성도 최소 정보(RPC)는 그대로 유지)
 */
export function applyPendingDiffToData(
  base: ChurchStoreData,
  diff: PendingDiff,
  roles: readonly UserRole[],
  normalize: (raw: unknown) => ChurchStoreData
): ChurchStoreData {
  const draft: Draft = { ...(base as unknown as Draft) };
  for (const def of SYNC_TABLES) {
    if (!canReadTable(def, roles)) continue;
    const rows = new Map(def.extract(base).map((r) => [r.id, r] as const));
    const patch = diff[def.table];
    if (patch) {
      patch.deletes.forEach((id) => rows.delete(id));
      patch.upserts.forEach((r) => rows.set(r.id, r));
    }
    def.apply(draft, Array.from(rows.values()));
  }
  return normalize(draft);
}

/** 이전 동기화 기준점 대비 변경된 행만 upsert / delete */
export async function pushChanges(
  client: SupabaseClient,
  roles: readonly UserRole[],
  synced: SyncedState,
  next: ChurchStoreData
): Promise<PushResult> {
  const nextSynced: SyncedState = { ...synced };
  const errors: string[] = [];
  let changedRows = 0;

  for (const def of SYNC_TABLES) {
    if (!canWriteTable(def, roles)) continue;
    const prevMap = synced[def.table] ?? new Map<string, string>();
    const rows = def.extract(next);
    const nextMap = buildSignatureMap(rows);

    const upserts = rows.filter((r) => prevMap.get(r.id) !== nextMap.get(r.id));
    const deletes = Array.from(prevMap.keys()).filter((id) => !nextMap.has(id));
    if (upserts.length === 0 && deletes.length === 0) continue;

    // 성공한 행만 기준점에 반영 → 실패한 행은 미전송 대기열에 남아 재시도됨
    const applied: RowSignatureMap = new Map(prevMap);
    const tableErrors: string[] = [];

    for (const part of chunk(upserts, UPSERT_CHUNK)) {
      const { error } = await client
        .from(def.table)
        .upsert(part, { onConflict: "id" });
      if (!error) {
        part.forEach((r) => applied.set(r.id, nextMap.get(r.id) as string));
        changedRows += part.length;
        continue;
      }
      // 묶음 실패 시 1행씩 재시도 (잠긴 월 1건 때문에 나머지 99건이 막히지 않도록)
      if (part.length === 1) {
        tableErrors.push(error.message);
        continue;
      }
      for (const row of part) {
        const single = await client
          .from(def.table)
          .upsert([row], { onConflict: "id" });
        if (single.error) {
          tableErrors.push(single.error.message);
        } else {
          applied.set(row.id, nextMap.get(row.id) as string);
          changedRows += 1;
        }
      }
    }

    for (const part of chunk(deletes, UPSERT_CHUNK)) {
      const { error } = await client.from(def.table).delete().in("id", part);
      if (!error) {
        part.forEach((id) => applied.delete(id));
        changedRows += part.length;
        continue;
      }
      for (const id of part) {
        const single = await client.from(def.table).delete().eq("id", id);
        if (single.error) {
          tableErrors.push(single.error.message);
        } else {
          applied.delete(id);
          changedRows += 1;
        }
      }
    }

    nextSynced[def.table] = applied;
    if (tableErrors.length > 0) {
      const uniq = Array.from(new Set(tableErrors));
      errors.push(`${def.table}: ${uniq.slice(0, 2).join(" / ")}`);
    }
  }

  return { synced: nextSynced, changedRows, errors };
}

export interface UploadProgress {
  table: string;
  done: number;
  total: number;
}

export interface UploadSummary {
  ok: boolean;
  perTable: { table: string; rows: number }[];
  errors: string[];
}

/** 로컬 데이터 → 클라우드 일괄 업로드 (담임목사 전용, 같은 ID는 덮어쓰기 / 기존 클라우드 데이터는 삭제하지 않음) */
export async function uploadAllToCloud(
  client: SupabaseClient,
  data: ChurchStoreData,
  onProgress?: (p: UploadProgress) => void
): Promise<UploadSummary> {
  const perTable: { table: string; rows: number }[] = [];
  const errors: string[] = [];

  for (const def of SYNC_TABLES) {
    const rows = def.extract(data);
    let done = 0;
    try {
      for (const part of chunk(rows, UPSERT_CHUNK)) {
        const { error } = await client
          .from(def.table)
          .upsert(part, { onConflict: "id" });
        if (error) throw new Error(error.message);
        done += part.length;
        onProgress?.({ table: def.table, done, total: rows.length });
      }
      perTable.push({ table: def.table, rows: rows.length });
    } catch (e) {
      errors.push(`${def.table}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return { ok: errors.length === 0, perTable, errors };
}

export interface CloudChangeEvent {
  table: string;
  /** 바뀐 행 id (삭제 이벤트는 old.id) — 알 수 없으면 null */
  id: string | null;
}

/**
 * 다른 기기·사용자의 변경을 실시간으로 감지 (RLS 범위의 변경만 수신)
 *  - onChange 로 바뀐 테이블과 행 id 를 넘겨 테이블 단위 부분 갱신에 사용
 *  - 연결이 끊겼다가 다시 붙으면 onResync 로 전체 재동기화 (끊긴 동안 놓친 알림 보완)
 */
export function subscribeCloudChanges(
  client: SupabaseClient,
  onChange: (event: CloudChangeEvent) => void,
  onResync?: () => void
): () => void {
  let hadError = false;
  const channel = client
    .channel(`church-sync-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "public" }, (payload) => {
      const p = payload as {
        table?: string;
        new?: Record<string, unknown> | null;
        old?: Record<string, unknown> | null;
      };
      const rawId = p.new?.id ?? p.old?.id;
      onChange({
        table: String(p.table ?? ""),
        id: typeof rawId === "string" ? rawId : null,
      });
    })
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        hadError = true;
      } else if (status === "SUBSCRIBED" && hadError) {
        hadError = false;
        onResync?.();
      }
    });
  return () => {
    void client.removeChannel(channel);
  };
}

export const TABLE_LABELS: Record<string, string> = {
  cell_groups: "목장",
  group_snapshots: "목장 연도 스냅샷",
  ministry_teams: "사역팀",
  members: "성도",
  member_identities: "주민등록번호(기부금 영수증용)",
  donor_identities: "외부 헌금자·영수증 발급본 주민등록번호",
  pastoral_notes: "목회 노트",
  visitations: "심방 기록",
  programs: "양육 과정",
  sunday_attendance: "주일 오전 출석",
  afternoon_sessions: "오후예배·양육·방문자 출석",
  leader_reports: "목장 리더 보고·출석 완료",
  external_donors: "외부 헌금자",
  offerings: "헌금",
  deleted_offerings: "삭제된 헌금(휴지통)",
  expenses: "지출",
  deleted_expenses: "삭제된 지출(휴지통)",
  recurring_expense_templates: "고정 지출 템플릿",
  receipt_issuances: "기부금 영수증 발급 이력",
  church_meta: "교회 설정·검산 기록",
  finance_month_locks: "월별 확인 잠금",
};
