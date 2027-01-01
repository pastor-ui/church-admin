"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChurchStoreData } from "@/lib/mock-store";
import type { UserRole } from "@/modules/auth/types";
import type { FinanceAuditRow } from "@/modules/finance/audit";
import { getSupabaseClient } from "./client";
import { releaseAutoBackupSpace } from "@/lib/auto-backup";
import {
  applyPendingDiffToData,
  buildSyncedState,
  computePendingDiff,
  countPendingDiff,
  isSameSyncedState,
  isSyncTable,
  RECEIPT_DOC_ROW_PREFIX,
  pullCloudData,
  pullCloudTables,
  pushChanges,
  subscribeCloudChanges,
  uploadAllToCloud,
  type CloudPullResult,
  type PendingDiff,
  type SyncedState,
  type UploadProgress,
  type UploadSummary,
} from "./cloud-sync";
import { readSnapshot, writeSnapshot } from "./snapshot-cache";

export type CloudSyncStatus =
  | "idle" // 로컬 모드 또는 미로그인
  | "connecting" // 최초 불러오는 중
  | "synced" // 클라우드와 일치
  | "syncing" // 변경분 전송/수신 중
  | "error";

/** 전역 저장 상태 (상단 경고 바 · 창 닫기 경고 기준) */
export type CloudSaveState = "idle" | "saving" | "error";

/** 저장 실패 원인 */
export type CloudSaveErrorKind = "network" | "auth" | "lock" | "server";

export interface CloudRecoveryInfo {
  /** 이전 접속에서 서버에 저장되지 못하고 이 기기에 임시 보관된 시각 */
  savedAt: string;
  /** 보관된 변경 행 수 */
  count: number;
  lastError?: string;
}

export interface CloudSyncState {
  enabled: boolean;
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  error: string | null;
  saveState: CloudSaveState;
  errorKind: CloudSaveErrorKind | null;
  /** 아직 서버에 반영되지 않은 변경 수 (데이터 행 + 감사 로그 + 복구 대기분) */
  pendingCount: number;
  /** 새로고침·재접속 전에 남아 있던 미전송 대기열 (재저장/버리기 선택 대기) */
  recovery: CloudRecoveryInfo | null;
  /** 캐시(IndexedDB)로 먼저 화면을 띄우고 서버 최신 데이터를 받는 중 */
  backgroundSync: boolean;
}

export interface UseCloudSyncParams {
  enabled: boolean;
  /** 서버가 인정하는 실제 권한 합집합 (기본 권한 + 겸직, 미리보기 권한이 아님) */
  roles: readonly UserRole[];
  /** 로그인 사용자 id — 미전송 대기열을 계정별로 분리 보관 */
  userId: string | null;
  /**
   * 스냅샷 캐시 키 (사용자 id + 기본 권한 + 겸직 + 담당 목장) — null 이면 캐시 사용 안 함
   * (snapshot-cache.ts buildSnapshotKey)
   */
  cacheKey: string | null;
  data: ChurchStoreData;
  normalize: (raw: unknown) => ChurchStoreData;
  applyRemote: (data: ChurchStoreData) => void;
}

export interface UseCloudSyncResult {
  state: CloudSyncState;
  /** 클라우드에서 최초 1회 이상 불러온 상태 (화면 표시 가능) */
  hydrated: boolean;
  pullNow: () => Promise<void>;
  /** 지금 다시 저장 */
  retry: () => void;
  uploadLocalData: (
    local: ChurchStoreData,
    onProgress?: (p: UploadProgress) => void
  ) => Promise<UploadSummary>;
  /** 복원 직전 서버 최신 데이터(행별 updated_at 포함) 재조회 */
  fetchServerSnapshot: () => Promise<CloudPullResult>;
  /** 방금 읽은 서버 상태를 동기화 기준점으로 채택 (복원 diff 기준) */
  adoptServerSnapshot: (snap: CloudPullResult) => void;
  /** 재정 감사 로그 서버 전송 대기열에 추가 */
  enqueueAudit: (row: FinanceAuditRow) => void;
  /** 전송 대기 중인 감사 로그 (변경 이력 화면 표시용) */
  getPendingAudits: () => FinanceAuditRow[];
  /** 이전 접속의 미전송 대기열을 현재 데이터에 다시 적용해 저장 */
  applyRecovery: () => void;
  /** 이전 접속의 미전송 대기열 버리기 */
  discardRecovery: () => void;
  /** 미전송 변경분을 모두 버리고 서버 데이터로 다시 불러오기 */
  discardPendingAndReload: () => Promise<void>;
}

// ---------------------------------------------------------------------
// localStorage 미전송 안전 대기열
// ---------------------------------------------------------------------
const QUEUE_KEY_PREFIX = "church-admin-cloud-unsynced-v1:";

interface UnsyncedQueue {
  version: 1;
  userId: string;
  savedAt: string;
  tables: PendingDiff;
  audits: FinanceAuditRow[];
  lastError?: string;
}

function queueKey(userId: string) {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

function readQueue(userId: string | null): UnsyncedQueue | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(queueKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UnsyncedQueue;
    if (!parsed || parsed.version !== 1 || typeof parsed.tables !== "object") {
      return null;
    }
    return {
      ...parsed,
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
    };
  } catch {
    return null;
  }
}

function writeQueue(userId: string | null, queue: UnsyncedQueue | null) {
  if (!userId || typeof window === "undefined") return;
  try {
    if (
      !queue ||
      (countPendingDiff(queue.tables) === 0 && queue.audits.length === 0)
    ) {
      window.localStorage.removeItem(queueKey(userId));
    } else {
      const serialized = JSON.stringify(queue);
      try {
        window.localStorage.setItem(queueKey(userId), serialized);
      } catch {
        // 용량 초과: 일자별 자동 백업을 비워 공간 확보 후 1회 재시도 (미동기화 변경이 더 중요)
        if (releaseAutoBackupSpace()) {
          window.localStorage.setItem(queueKey(userId), serialized);
        } else {
          throw new Error("quota");
        }
      }
    }
  } catch {
    // 용량 초과 등: 메모리 상태는 유지되고 창 닫기 경고로 보호
  }
}

/** 두 대기열 병합 (b 가 최신) */
function mergeDiff(a: PendingDiff, b: PendingDiff): PendingDiff {
  const out: PendingDiff = {};
  const tables = new Set([...Object.keys(a), ...Object.keys(b)]);
  tables.forEach((t) => {
    const ups = new Map<string, PendingDiff[string]["upserts"][number]>();
    const dels = new Set<string>();
    [a[t], b[t]].forEach((part) => {
      if (!part) return;
      part.deletes.forEach((id) => {
        ups.delete(id);
        dels.add(id);
      });
      part.upserts.forEach((r) => {
        dels.delete(r.id);
        ups.set(r.id, r);
      });
    });
    if (ups.size || dels.size) {
      out[t] = { upserts: Array.from(ups.values()), deletes: Array.from(dels) };
    }
  });
  return out;
}

async function classifyError(
  client: SupabaseClient,
  message: string
): Promise<CloudSaveErrorKind> {
  if (/결재 완료|확인 잠금/.test(message)) return "lock";
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "network";
  }
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout/i.test(message)) {
    return "network";
  }
  try {
    const { data } = await client.auth.getSession();
    const s = data.session;
    if (!s || (s.expires_at && s.expires_at * 1000 < Date.now())) return "auth";
  } catch {
    return "auth";
  }
  if (/jwt|token is expired|invalid token|not authenticated|401/i.test(message)) {
    return "auth";
  }
  return "server";
}

export function useCloudSync(params: UseCloudSyncParams): UseCloudSyncResult {
  const { enabled, roles, userId, cacheKey, data, normalize, applyRemote } = params;
  // 배열은 렌더마다 새로 만들어질 수 있으므로 효과 의존성은 문자열 키로 비교
  const roleKey = roles.join("+");

  const [status, setStatus] = useState<CloudSyncStatus>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [saveState, setSaveState] = useState<CloudSaveState>("idle");
  const [errorKind, setErrorKind] = useState<CloudSaveErrorKind | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [recovery, setRecovery] = useState<CloudRecoveryInfo | null>(null);
  const [auditTick, setAuditTick] = useState(0);
  /** 이번 접속에서 서버 최신 데이터를 1회 이상 받았는지 (그 전에는 캐시 화면 → 저장 보류) */
  const [serverReady, setServerReady] = useState(false);

  const syncedRef = useRef<SyncedState | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const busyRef = useRef(false);
  /** 바쁜 동안 들어온 수신 요청 (테이블 목록 또는 전체) */
  const queuedPullRef = useRef<Set<string> | "all" | null>(null);
  const serverReadyRef = useRef(false);
  const cacheKeyRef = useRef(cacheKey);
  cacheKeyRef.current = cacheKey;
  const cacheTimerRef = useRef<number | undefined>(undefined);
  /** 이 탭이 방금 저장한 행 (`테이블|id` → 만료 시각) — 실시간 알림 에코 건너뛰기 */
  const recentWritesRef = useRef<Map<string, number>>(new Map());
  const normalizeRef = useRef(normalize);
  normalizeRef.current = normalize;
  const applyRemoteRef = useRef(applyRemote);
  applyRemoteRef.current = applyRemote;
  const roleRef = useRef<readonly UserRole[]>(roles);
  roleRef.current = roles;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  /** 이전 접속에서 넘어온 미전송분 (사용자가 재저장/버리기 결정 전까지 보존) */
  const recoveryRef = useRef<UnsyncedQueue | null>(null);
  /** 서버 전송 대기 감사 로그 */
  const auditQueueRef = useRef<FinanceAuditRow[]>([]);
  const lastErrorRef = useRef<string | undefined>(undefined);
  const saveStateRef = useRef<CloudSaveState>("idle");
  saveStateRef.current = saveState;
  const pendingCountRef = useRef(0);
  pendingCountRef.current = pendingCount;

  /** 현재 미전송 상태를 localStorage 대기열에 즉시 기록 */
  const persistQueue = useCallback((diff: PendingDiff) => {
    const uid = userIdRef.current;
    const rec = recoveryRef.current;
    const tables = rec ? mergeDiff(rec.tables, diff) : diff;
    const audits = auditQueueRef.current;
    const count = countPendingDiff(tables) + audits.length;
    setPendingCount(count);
    writeQueue(
      uid,
      count === 0
        ? null
        : {
            version: 1,
            userId: uid ?? "",
            savedAt: rec?.savedAt ?? new Date().toISOString(),
            tables,
            audits,
            lastError: lastErrorRef.current,
          }
    );
    return count;
  }, []);

  const currentDiff = useCallback((): PendingDiff => {
    const synced = syncedRef.current;
    if (!synced) return {};
    return computePendingDiff(synced, dataRef.current, roleRef.current);
  }, []);

  const queuePull = useCallback((tables?: readonly string[]) => {
    const cur = queuedPullRef.current;
    if (!tables || tables.length === 0 || cur === "all") {
      queuedPullRef.current = "all";
      return;
    }
    const set = cur ?? new Set<string>();
    tables.forEach((t) => set.add(t));
    queuedPullRef.current = set;
  }, []);

  const doPullRef = useRef<(initial: boolean, tables?: readonly string[]) => Promise<void>>(
    async () => {}
  );
  const flushQueuedPull = useCallback(() => {
    const q = queuedPullRef.current;
    if (!q) return;
    queuedPullRef.current = null;
    window.setTimeout(
      () => void doPullRef.current(false, q === "all" ? undefined : Array.from(q)),
      400
    );
  }, []);

  /** 서버와 일치하는 현재 데이터를 IndexedDB 캐시에 저장 (2초 디바운스, 미전송 변경이 있으면 건너뜀) */
  const scheduleCacheWrite = useCallback(() => {
    if (!cacheKeyRef.current) return;
    window.clearTimeout(cacheTimerRef.current);
    cacheTimerRef.current = window.setTimeout(() => {
      const key = cacheKeyRef.current;
      const uid = userIdRef.current;
      if (!key || !uid || !serverReadyRef.current || !syncedRef.current) return;
      if (busyRef.current || countPendingDiff(currentDiff()) > 0) return;
      void writeSnapshot(key, uid, dataRef.current);
    }, 2000);
  }, [currentDiff]);

  /** 이 탭에서 저장(전송)하는 행 표시 → 되돌아오는 실시간 알림(에코)은 다시 받지 않음 */
  const markOwnWrites = useCallback((diff: PendingDiff, ttlMs: number) => {
    const now = Date.now();
    const map = recentWritesRef.current;
    map.forEach((until, k) => {
      if (until <= now) map.delete(k);
    });
    Object.entries(diff).forEach(([table, part]) => {
      part.upserts.forEach((r) => map.set(`${table}|${r.id}`, now + ttlMs));
      part.deletes.forEach((id) => map.set(`${table}|${id}`, now + ttlMs));
    });
  }, []);

  /**
   * 서버 데이터 수신
   *  - tables 가 있으면 해당 테이블만 부분 수신(실시간 알림), 없으면 전체 수신
   *  - 서버 최신본을 처음 받기 전(캐시 화면)에 입력한 변경은 서버 데이터 위에 다시 얹어 저장
   */
  const doPull = useCallback(
    async (initial: boolean, tables?: readonly string[]) => {
      const client = getSupabaseClient();
      if (!client || !enabled) return;
      if (busyRef.current) {
        queuePull(tables);
        return;
      }
      const hasPending = () =>
        countPendingDiff(currentDiff()) > 0;
      const rebasing = !serverReadyRef.current;
      if (!rebasing && hasPending()) {
        // 내 변경이 아직 전송 전이면 먼저 보내고(푸시 완료 후 재수신)
        queuePull(tables);
        return;
      }

      if (initial) {
        // 새로고침·재접속 전에 남은 미전송 대기열 → 서버 데이터로 덮어쓰지 않고 복구 알림 대상으로 보존
        const saved = readQueue(userIdRef.current);
        if (saved) {
          auditQueueRef.current = saved.audits ?? [];
          if (countPendingDiff(saved.tables) > 0) {
            recoveryRef.current = { ...saved, audits: [] };
            setRecovery({
              savedAt: saved.savedAt,
              count: countPendingDiff(saved.tables),
              lastError: saved.lastError,
            });
          }
        }
      }

      busyRef.current = true;
      setStatus(initial && !syncedRef.current ? "connecting" : "syncing");
      try {
        let res: CloudPullResult | null = null;
        if (!rebasing && tables && tables.length > 0 && syncedRef.current) {
          res = await pullCloudTables(
            client,
            roleRef.current,
            normalizeRef.current,
            dataRef.current,
            tables
          );
        }
        if (!res) {
          res = await pullCloudData(client, roleRef.current, normalizeRef.current);
        }

        let keepDiff: PendingDiff = {};
        if (rebasing) {
          // 캐시 화면에서 입력한 변경(캐시 기준점 대비)만 골라 서버 최신 데이터 위에 다시 적용
          const diff = currentDiff();
          const sameBase =
            syncedRef.current !== null &&
            isSameSyncedState(syncedRef.current, res.synced);
          syncedRef.current = res.synced;
          if (countPendingDiff(diff) > 0) {
            keepDiff = diff;
            if (!sameBase) {
              applyRemoteRef.current(
                applyPendingDiffToData(
                  res.data,
                  diff,
                  roleRef.current,
                  normalizeRef.current
                )
              );
            }
          } else if (!sameBase) {
            applyRemoteRef.current(res.data);
          }
          serverReadyRef.current = true;
          setServerReady(true);
        } else {
          if (hasPending()) {
            queuePull(tables);
            return;
          }
          if (
            !syncedRef.current ||
            !isSameSyncedState(syncedRef.current, res.synced)
          ) {
            syncedRef.current = res.synced;
            applyRemoteRef.current(res.data);
          }
        }
        setHydrated(true);
        setError(null);
        setStatus("synced");
        setLastSyncedAt(new Date().toISOString());
        const left = persistQueue(keepDiff);
        if (initial && auditQueueRef.current.length > 0) {
          setAuditTick((t) => t + 1); // 남은 감사 로그는 바로 전송
        }
        if (left === 0 && saveStateRef.current !== "error") setSaveState("idle");
        scheduleCacheWrite();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      } finally {
        busyRef.current = false;
        flushQueuedPull();
      }
    },
    [enabled, currentDiff, persistQueue, queuePull, flushQueuedPull, scheduleCacheWrite]
  );
  doPullRef.current = doPull;

  // 로그인 직후 최초 수신 / 로그아웃 시 초기화 (localStorage 대기열은 보존)
  //  캐시(IndexedDB)가 있으면 먼저 화면에 띄우고, 서버 최신 데이터는 이어서 백그라운드 수신
  useEffect(() => {
    if (!enabled) {
      syncedRef.current = null;
      recoveryRef.current = null;
      auditQueueRef.current = [];
      lastErrorRef.current = undefined;
      serverReadyRef.current = false;
      queuedPullRef.current = null;
      recentWritesRef.current.clear();
      window.clearTimeout(cacheTimerRef.current);
      setServerReady(false);
      setHydrated(false);
      setStatus("idle");
      setError(null);
      setSaveState("idle");
      setErrorKind(null);
      setPendingCount(0);
      setRecovery(null);
      return;
    }
    let cancelled = false;
    const key = cacheKey;
    void (async () => {
      if (key && !syncedRef.current) {
        const cached = await readSnapshot(key);
        if (!cancelled && cached && !syncedRef.current) {
          try {
            const cachedData = normalizeRef.current(cached);
            syncedRef.current = buildSyncedState(cachedData);
            applyRemoteRef.current(cachedData);
            setHydrated(true);
          } catch {
            // 손상된 캐시는 무시하고 서버에서 받기
          }
        }
      }
      if (!cancelled) void doPull(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, roleKey, userId, cacheKey, doPull]);

  // 로컬 변경분 푸시 (0.7초 디바운스) — 대기열은 변경 즉시 localStorage 에 먼저 기록
  useEffect(() => {
    const client = getSupabaseClient();
    if (!enabled || !hydrated || !client) return;
    if (!syncedRef.current) return;
    const diff = currentDiff();
    const diffCount = countPendingDiff(diff);
    persistQueue(diff);
    if (!serverReady) {
      // 캐시 화면에서 입력한 변경: 서버 최신본 수신 후 그 위에 다시 얹어 저장 (그동안은 대기열에 보관)
      if (diffCount > 0) setSaveState("saving");
      return;
    }
    if (diffCount === 0 && auditQueueRef.current.length === 0) {
      if (saveStateRef.current !== "idle") {
        setSaveState("idle");
        setErrorKind(null);
        setError(null);
        lastErrorRef.current = undefined;
      }
      return;
    }

    setStatus("syncing");
    setSaveState("saving");
    const timer = window.setTimeout(async () => {
      if (busyRef.current) {
        window.setTimeout(() => setRetryTick((t) => t + 1), 600);
        return;
      }
      busyRef.current = true;
      let failure: string | null = null;
      let sending: PendingDiff = {};
      try {
        const base = syncedRef.current ?? buildSyncedState(dataRef.current);
        sending = computePendingDiff(base, dataRef.current, roleRef.current);
        markOwnWrites(sending, 60_000);
        const res = await pushChanges(client, roleRef.current, base, dataRef.current);
        syncedRef.current = res.synced;
        if (res.errors.length > 0) failure = res.errors.join(" / ");

        // 감사 로그 전송 (중복 전송 시 무시 — INSERT 전용 테이블)
        const audits = auditQueueRef.current;
        if (audits.length > 0) {
          const sending = audits.slice(0, 200);
          const { error: auditErr } = await client
            .from("finance_audit_logs")
            .upsert(sending, { onConflict: "id", ignoreDuplicates: true });
          if (auditErr) {
            failure = failure
              ? `${failure} / finance_audit_logs: ${auditErr.message}`
              : `finance_audit_logs: ${auditErr.message}`;
          } else {
            const sentIds = new Set(sending.map((a) => a.id));
            auditQueueRef.current = auditQueueRef.current.filter(
              (a) => !sentIds.has(a.id)
            );
            if (auditQueueRef.current.length > 0) {
              window.setTimeout(() => setAuditTick((t) => t + 1), 50);
            }
          }
        }
      } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
      } finally {
        busyRef.current = false;
        // 서버 알림이 되돌아오는 짧은 시간만 에코로 간주 (그 뒤의 같은 행 변경은 정상 수신)
        markOwnWrites(sending, 6_000);
      }

      lastErrorRef.current = failure ?? undefined;
      const left = persistQueue(currentDiff());
      if (failure) {
        const kind = await classifyError(client, failure);
        setError(failure);
        setErrorKind(kind);
        setStatus("error");
        setSaveState("error");
      } else {
        setError(null);
        setErrorKind(null);
        setStatus("synced");
        setLastSyncedAt(new Date().toISOString());
        // 전송 중 새로 들어온 변경은 data 변경 effect 가 다시 예약
        setSaveState(left === 0 ? "idle" : "saving");
        if (left === 0) scheduleCacheWrite();
      }
      flushQueuedPull();
    }, 700);

    return () => window.clearTimeout(timer);
  }, [
    data,
    enabled,
    hydrated,
    serverReady,
    roleKey,
    retryTick,
    auditTick,
    currentDiff,
    persistQueue,
    markOwnWrites,
    flushQueuedPull,
    scheduleCacheWrite,
  ]);

  // 캐시 화면 상태에서 서버 수신이 실패한 경우(오프라인 등): 15초 간격 + 네트워크 복구 즉시 재시도
  useEffect(() => {
    if (!enabled || serverReady || !hydrated || status !== "error") return;
    const timer = window.setTimeout(() => void doPull(false), 15000);
    const onOnline = () => void doPull(false);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [enabled, serverReady, hydrated, status, doPull]);

  // 저장 실패 시 자동 재시도 (20초) + 네트워크 복구 즉시 재시도
  useEffect(() => {
    if (!enabled || saveState !== "error" || errorKind === "lock") return;
    const timer = window.setTimeout(() => setRetryTick((t) => t + 1), 20000);
    const onOnline = () => setRetryTick((t) => t + 1);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [enabled, saveState, errorKind, retryTick]);

  // 창 닫기·새로고침 경고: 저장 중이거나 미동기화 변경분이 남아 있을 때
  useEffect(() => {
    if (!enabled) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const dirty =
        saveStateRef.current !== "idle" ||
        pendingCountRef.current > 0 ||
        recoveryRef.current !== null;
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [enabled]);

  // 실시간 수신 (다른 기기·사용자의 변경) — 알림이 온 테이블만 1.2초 디바운스로 부분 수신
  //  · 이 탭이 방금 저장한 행의 에코는 건너뜀
  //  · 연결이 끊겼다 다시 붙거나, 1분 이상 숨겨졌던 탭으로 돌아오면 전체 재동기화
  useEffect(() => {
    const client = getSupabaseClient();
    if (!enabled || !serverReady || !client) return;

    let timer: number | undefined;
    const dirty = new Set<string>();
    let full = false;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const tables = full ? undefined : Array.from(dirty);
        full = false;
        dirty.clear();
        if (tables && tables.length === 0) return;
        void doPull(false, tables);
      }, 1200);
    };
    const unsubscribe = subscribeCloudChanges(
      client,
      ({ table, id }) => {
        if (!isSyncTable(table)) return; // 감사 로그·프로필 등은 데이터 수신 대상 아님
        if (id?.startsWith(RECEIPT_DOC_ROW_PREFIX)) return; // 증빙 서류 그림은 영수증 창에서만 받음
        if (id) {
          const until = recentWritesRef.current.get(`${table}|${id}`);
          if (until && until > Date.now()) return;
        }
        dirty.add(table);
        schedule();
      },
      () => {
        full = true;
        schedule();
      }
    );
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt >= 60_000) {
        full = true;
        schedule();
      }
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe();
    };
  }, [enabled, serverReady, doPull]);

  const pullNow = useCallback(async () => {
    await doPull(false);
  }, [doPull]);

  const retry = useCallback(() => {
    setRetryTick((t) => t + 1);
    void doPull(false);
  }, [doPull]);

  const uploadLocalData = useCallback(
    async (
      local: ChurchStoreData,
      onProgress?: (p: UploadProgress) => void
    ): Promise<UploadSummary> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          perTable: [],
          errors: ["Supabase 연결 설정이 없습니다."],
        };
      }
      busyRef.current = true;
      try {
        return await uploadAllToCloud(client, local, onProgress);
      } finally {
        busyRef.current = false;
        void doPull(false);
      }
    },
    [doPull]
  );

  const fetchServerSnapshot = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase 연결 설정이 없습니다.");
    return pullCloudData(client, roleRef.current, normalizeRef.current);
  }, []);

  const adoptServerSnapshot = useCallback((snap: CloudPullResult) => {
    syncedRef.current = snap.synced;
    applyRemoteRef.current(snap.data);
  }, []);

  const enqueueAudit = useCallback(
    (row: FinanceAuditRow) => {
      auditQueueRef.current = [...auditQueueRef.current, row];
      persistQueue(currentDiff());
      setAuditTick((t) => t + 1);
    },
    [currentDiff, persistQueue]
  );

  const getPendingAudits = useCallback(() => auditQueueRef.current, []);

  const applyRecovery = useCallback(() => {
    const rec = recoveryRef.current;
    if (!rec) return;
    const merged = applyPendingDiffToData(
      dataRef.current,
      rec.tables,
      roleRef.current,
      normalizeRef.current
    );
    recoveryRef.current = null;
    setRecovery(null);
    // 기준점(서버 상태)은 그대로 두고 데이터만 바꾸면 → 차이분이 정상 저장 경로로 전송됨
    applyRemoteRef.current(merged);
    setRetryTick((t) => t + 1);
  }, []);

  const discardRecovery = useCallback(() => {
    recoveryRef.current = null;
    setRecovery(null);
    persistQueue(currentDiff());
  }, [currentDiff, persistQueue]);

  const discardPendingAndReload = useCallback(async () => {
    recoveryRef.current = null;
    setRecovery(null);
    syncedRef.current = null; // 기준점 초기화 → 미전송분 무시하고 서버 상태 채택
    lastErrorRef.current = undefined;
    setError(null);
    setErrorKind(null);
    setSaveState("idle");
    await doPull(false);
  }, [doPull]);

  return {
    state: {
      enabled,
      status,
      lastSyncedAt,
      error,
      saveState: enabled ? saveState : "idle",
      errorKind,
      pendingCount,
      recovery,
      backgroundSync: enabled && hydrated && !serverReady,
    },
    hydrated,
    pullNow,
    retry,
    uploadLocalData,
    fetchServerSnapshot,
    adoptServerSnapshot,
    enqueueAudit,
    getPendingAudits,
    applyRecovery,
    discardRecovery,
    discardPendingAndReload,
  };
}
