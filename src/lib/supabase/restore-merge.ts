import type { ChurchStoreData } from "@/lib/mock-store";
import {
  SYNC_TABLES,
  type CloudPullResult,
  type CloudRow,
} from "./cloud-sync";

/**
 * 클라우드 모드 백업 복원 — "서버 최신 입력 보존" 안전 병합 계산기
 *
 *  복원 실행 직전 서버 최신 데이터(updated_at 포함)를 다시 읽어와 백업과 행(row) 단위로 비교합니다.
 *   - 서버에만 있는 행 (백업 이후 새로 입력)          → 안전 병합: 유지 / 전체 덮어쓰기: 삭제
 *   - 양쪽 다 있고 내용이 다른 행
 *       · 서버 updated_at > 백업 시각 (백업 이후 수정) → 안전 병합: 서버 값 유지 / 덮어쓰기: 백업 값
 *       · 그 외 (백업 시각을 모르면 항상 서버 우선)      → 백업 값으로 되돌림
 *   - 백업에만 있는 행 (누락·삭제된 과거 데이터)       → 복원(추가)
 *  ※ 결재 완료(확인 잠금)된 월의 헌금·지출과 잠금 목록 자체는 두 방식 모두 서버 상태 그대로 유지합니다.
 */

export type RestoreMode = "merge" | "overwrite";

export interface RestoreCategoryDiff {
  key: string;
  label: string;
  /** 백업 이후 서버에 새로 추가된 건 (전체 덮어쓰기 시 삭제됨) */
  serverOnly: number;
  /** 백업 이후 서버에서 더 최신으로 수정된 건 (전체 덮어쓰기 시 되돌려짐) */
  serverNewer: number;
  /** 백업에만 있는 누락 건 (복원 시 추가됨) */
  backupOnly: number;
  /** 서버 값이 백업보다 오래되어 백업 값으로 되돌아가는 건 */
  backupReverted: number;
}

export interface CloudRestorePlan {
  sourceLabel: string;
  /** 백업 시점 (모르면 null → 충돌 시 항상 서버 우선) */
  backupTime: string | null;
  categories: RestoreCategoryDiff[];
  totals: Omit<RestoreCategoryDiff, "key" | "label">;
  mergedData: ChurchStoreData;
  overwriteData: ChurchStoreData;
  /** 전체 덮어쓰기 시 삭제되는 서버 최신 행 수 */
  overwriteDeleteCount: number;
  /** 전체 덮어쓰기 시 백업 값으로 되돌려지는 서버 최신 수정 행 수 */
  overwriteRevertCount: number;
  lockedMonths: string[];
  server: CloudPullResult;
  serverSummary: Record<string, number>;
  backupSummary: Record<string, number>;
}

const CATEGORY_OF_TABLE: Record<string, { key: string; label: string }> = {
  offerings: { key: "offerings", label: "헌금·수입" },
  expenses: { key: "expenses", label: "지출" },
  members: { key: "members", label: "교적(성도)" },
  pastoral_notes: { key: "members", label: "교적(성도)" },
  member_identities: { key: "members", label: "교적(성도)" },
  // 외부 헌금자·영수증 발급본 주민등록번호 → 기타(영수증·외부 헌금자와 함께)
  sunday_attendance: { key: "attendance", label: "주일 출석" },
  afternoon_sessions: { key: "attendance", label: "주일 출석" },
  visitations: { key: "visitations", label: "심방" },
};
const OTHER = { key: "other", label: "기타(휴지통·설정·목장 등)" };
const CATEGORY_ORDER = [
  "offerings",
  "expenses",
  "members",
  "attendance",
  "visitations",
  "other",
];

function sig(row: CloudRow): string {
  return JSON.stringify(row);
}

function monthOf(date: unknown): string {
  return typeof date === "string" ? date.slice(0, 7) : "";
}

/** 잠긴 달의 헌금·지출과 잠금 목록은 서버 상태로 고정 */
export function protectLockedMonths(
  backup: ChurchStoreData,
  server: ChurchStoreData
): ChurchStoreData {
  const locked = new Set((server.financeMonthLocks ?? []).map((l) => l.id));
  const pick = <T extends { id: string; date: string }>(
    fromBackup: T[],
    fromServer: T[]
  ): T[] => {
    const serverLocked = fromServer.filter((r) => locked.has(monthOf(r.date)));
    const lockedIds = new Set(serverLocked.map((r) => r.id));
    return [
      ...fromBackup.filter(
        (r) => !locked.has(monthOf(r.date)) && !lockedIds.has(r.id)
      ),
      ...serverLocked,
    ];
  };
  return {
    ...backup,
    offerings: pick(backup.offerings, server.offerings),
    expenses: pick(backup.expenses, server.expenses),
    financeMonthLocks: server.financeMonthLocks ?? [],
  };
}

/** 같은 id 가 본 목록과 휴지통에 동시에 있으면 한쪽만 남김 */
function dedupeTrash(
  d: ChurchStoreData,
  winner: (kind: "offering" | "expense", id: string) => "main" | "trash"
): ChurchStoreData {
  const fix = <R extends { id: string }, T extends { record: { id: string } }>(
    kind: "offering" | "expense",
    main: R[],
    trash: T[]
  ): [R[], T[]] => {
    const mainIds = new Set(main.map((r) => r.id));
    const both = new Set(
      trash.filter((t) => mainIds.has(t.record.id)).map((t) => t.record.id)
    );
    if (both.size === 0) return [main, trash];
    return [
      main.filter((r) => !both.has(r.id) || winner(kind, r.id) === "main"),
      trash.filter(
        (t) => !both.has(t.record.id) || winner(kind, t.record.id) === "trash"
      ),
    ];
  };
  const [offerings, deletedOfferings] = fix("offering", d.offerings, d.deletedOfferings);
  const [expenses, deletedExpenses] = fix("expense", d.expenses, d.deletedExpenses);
  return { ...d, offerings, deletedOfferings, expenses, deletedExpenses };
}

export function summarizeForRestore(d: ChurchStoreData): Record<string, number> {
  return {
    offerings: d.offerings.length,
    expenses: d.expenses.length,
    members: d.members.length,
    attendance: d.sundayMorningAttendance.length,
    visitations: d.visitations.length,
  };
}

export function buildCloudRestorePlan(params: {
  sourceLabel: string;
  backupTime: string | null;
  backup: ChurchStoreData;
  server: CloudPullResult;
  normalize: (raw: unknown) => ChurchStoreData;
}): CloudRestorePlan {
  const { server, normalize } = params;
  const backupTime = params.backupTime && !Number.isNaN(Date.parse(params.backupTime))
    ? new Date(params.backupTime).toISOString()
    : null;
  const backup = protectLockedMonths(params.backup, server.data);

  const cats = new Map<string, RestoreCategoryDiff>();
  const catFor = (table: string) => {
    const c = CATEGORY_OF_TABLE[table] ?? OTHER;
    let entry = cats.get(c.key);
    if (!entry) {
      entry = {
        key: c.key,
        label: c.label,
        serverOnly: 0,
        serverNewer: 0,
        backupOnly: 0,
        backupReverted: 0,
      };
      cats.set(c.key, entry);
    }
    return entry;
  };

  const isServerNewer = (table: string, id: string): boolean => {
    if (!backupTime) return true; // 백업 시각을 모르면 항상 서버 최신 우선
    const at = server.updatedAt[table]?.[id];
    if (!at) return true;
    return Date.parse(at) > Date.parse(backupTime);
  };

  // 병합 결과 행의 출처 (휴지통 중복 정리용)
  const sourceOf = new Map<string, "server" | "backup">();
  const mergedDraft: Record<string, unknown> = {
    ...(server.data as unknown as Record<string, unknown>),
  };
  let overwriteDeleteCount = 0;
  let overwriteRevertCount = 0;

  for (const def of SYNC_TABLES) {
    const cat = catFor(def.table);
    const serverRows = new Map(def.extract(server.data).map((r) => [r.id, r] as const));
    const backupRows = new Map(def.extract(backup).map((r) => [r.id, r] as const));
    const merged = new Map<string, CloudRow>();

    serverRows.forEach((row, id) => {
      merged.set(id, row);
      sourceOf.set(`${def.table}|${id}`, "server");
      if (!backupRows.has(id)) {
        cat.serverOnly += 1;
        overwriteDeleteCount += 1;
      }
    });
    backupRows.forEach((row, id) => {
      const s = serverRows.get(id);
      if (!s) {
        merged.set(id, row);
        sourceOf.set(`${def.table}|${id}`, "backup");
        cat.backupOnly += 1;
        return;
      }
      if (sig(s) === sig(row)) return;
      if (isServerNewer(def.table, id)) {
        cat.serverNewer += 1;
        overwriteRevertCount += 1;
      } else {
        merged.set(id, row);
        sourceOf.set(`${def.table}|${id}`, "backup");
        cat.backupReverted += 1;
      }
    });
    def.apply(mergedDraft, Array.from(merged.values()));
  }

  // 본 목록·휴지통에 같은 건이 겹치면 서버에서 온 쪽을 우선 (백업 이후 삭제·복구 이력 보존)
  let mergedData = normalize(mergedDraft);
  mergedData = dedupeTrash(mergedData, (kind, id) => {
    const [mainT, trashT] =
      kind === "offering"
        ? ["offerings", "deleted_offerings"]
        : ["expenses", "deleted_expenses"];
    const trashFromServer = sourceOf.get(`${trashT}|${id}`) === "server";
    const mainFromServer = sourceOf.get(`${mainT}|${id}`) === "server";
    return trashFromServer && !mainFromServer ? "trash" : "main";
  });
  mergedData = { ...mergedData, financeMonthLocks: server.data.financeMonthLocks };

  // 전체 덮어쓰기: 백업 그대로 (잠긴 달·잠금 목록만 서버 유지), 휴지통 중복은 본 목록 우선
  const overwriteData = dedupeTrash(normalize(backup), () => "main");

  const categories = CATEGORY_ORDER.map((k) => cats.get(k)).filter(
    (c): c is RestoreCategoryDiff => Boolean(c)
  );
  const totals = categories.reduce(
    (acc, c) => ({
      serverOnly: acc.serverOnly + c.serverOnly,
      serverNewer: acc.serverNewer + c.serverNewer,
      backupOnly: acc.backupOnly + c.backupOnly,
      backupReverted: acc.backupReverted + c.backupReverted,
    }),
    { serverOnly: 0, serverNewer: 0, backupOnly: 0, backupReverted: 0 }
  );

  return {
    sourceLabel: params.sourceLabel,
    backupTime,
    categories,
    totals,
    mergedData,
    overwriteData: { ...overwriteData, financeMonthLocks: server.data.financeMonthLocks },
    overwriteDeleteCount,
    overwriteRevertCount,
    lockedMonths: (server.data.financeMonthLocks ?? []).map((l) => l.id),
    server,
    serverSummary: summarizeForRestore(server.data),
    backupSummary: summarizeForRestore(params.backup),
  };
}
