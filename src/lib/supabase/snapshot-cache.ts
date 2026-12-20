/**
 * 클라우드 데이터 스냅샷 캐시 (IndexedDB) — 4-2.35
 *
 *  - 새로고침·재접속 시 마지막으로 서버와 일치했던 데이터를 먼저 화면에 띄우고,
 *    최신 데이터는 백그라운드에서 받아 교체합니다.
 *  - 보안·정합성: 캐시 키 = 사용자 id + 기본 권한 + 겸직 권한 + 담당 목장.
 *    권한 조합이 바뀌면 다른 키가 되어 예전 권한 범위의 데이터를 절대 다시 쓰지 않으며,
 *    같은 사용자의 예전 키는 새로 저장할 때 지웁니다.
 *  - 로그아웃·승인 대기(pending)·세션 만료 시에는 전부 삭제합니다(AuthProvider).
 *  - 서버에 아직 저장되지 않은 변경은 캐시에 넣지 않습니다(미저장 안전 대기열이 따로 담당).
 */

const DB_NAME = "church-admin-cloud-cache";
const STORE = "snapshots";
const DB_VERSION = 1;
/** 데이터 구조가 크게 바뀌면 올려서 예전 캐시를 무효화 */
const CACHE_FORMAT = 1;
/** 너무 오래된 캐시는 쓰지 않음 (30일) */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface SnapshotScope {
  userId: string;
  role: string;
  extraRoles: readonly string[];
  leaderGroupId: string | null;
}

interface SnapshotRecord {
  key: string;
  userId: string;
  savedAt: number;
  data: unknown;
}

export function buildSnapshotKey(scope: SnapshotScope): string {
  const extras = Array.from(new Set(scope.extraRoles)).sort().join(",");
  return [
    `v${CACHE_FORMAT}`,
    scope.userId,
    scope.role,
    extras || "-",
    scope.leaderGroupId || "-",
  ].join("|");
}

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "key" });
          store.createIndex("userId", "userId", { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        // 다른 탭이 DB 버전을 올리면 연결을 닫아 막지 않음
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** 캐시된 데이터 읽기 (없거나 오래됐거나 실패하면 null) */
export async function readSnapshot(key: string): Promise<unknown | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE, "readonly");
    const rec = (await requestToPromise(tx.objectStore(STORE).get(key))) as
      | SnapshotRecord
      | undefined;
    if (!rec || typeof rec.savedAt !== "number") return null;
    if (Date.now() - rec.savedAt > MAX_AGE_MS) return null;
    return rec.data ?? null;
  } catch {
    return null;
  }
}

/** 서버와 일치하는 데이터를 저장 (같은 사용자의 다른 권한 조합 캐시는 삭제) */
export async function writeSnapshot(
  key: string,
  userId: string,
  data: unknown
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const keys = (await requestToPromise(
      store.index("userId").getAllKeys(userId)
    )) as IDBValidKey[];
    keys.forEach((k) => {
      if (k !== key) store.delete(k);
    });
    const rec: SnapshotRecord = { key, userId, savedAt: Date.now(), data };
    store.put(rec);
    await txDone(tx);
  } catch {
    // 용량 초과·사생활 보호 모드 등: 캐시 없이 기존처럼 동작
  }
}

/** 모든 캐시 삭제 (로그아웃·승인 대기·세션 만료) */
export async function clearAllSnapshots(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    await txDone(tx);
  } catch {
    // ignore
  }
}
