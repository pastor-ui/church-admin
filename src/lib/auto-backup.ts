import type { Member } from "@/modules/members/types";
import { kstTodayISO } from "@/lib/church-week";

export const AUTO_BACKUP_STORAGE_KEY = "church-admin-auto-backups-v1";

export type AutoBackupKind = "daily" | "manual" | "pre_restore";

export interface AutoBackupSummary {
  activeMemberCount: number;
  totalMemberCount: number;
  offeringCount: number;
  expenseCount: number;
}

export interface AutoBackupEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  savedAt: string; // ISO string
  kind: AutoBackupKind;
  label?: string;
  summary: AutoBackupSummary;
  jsonPayload: string;
}

export interface BackupStorePayloadShape {
  members?: Member[];
  offerings?: unknown[];
  expenses?: unknown[];
}

export function extractBackupSummary(
  data: BackupStorePayloadShape
): AutoBackupSummary {
  const members = Array.isArray(data.members) ? data.members : [];
  const activeMemberCount = members.filter(
    (m) => m.status === "출석" || m.status === "새가족"
  ).length;
  return {
    activeMemberCount,
    totalMemberCount: members.length,
    offeringCount: Array.isArray(data.offerings) ? data.offerings.length : 0,
    expenseCount: Array.isArray(data.expenses) ? data.expenses.length : 0,
  };
}

function getTodayDateKey(): string {
  return kstTodayISO();
}

function diffDaysBetween(fromDateKey: string, toDateKey: string): number {
  const [fy, fm, fd] = fromDateKey.split("-").map(Number);
  const [ty, tm, td] = toDateKey.split("-").map(Number);
  if (!fy || !ty) return 0;
  const from = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const to = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

export function loadAutoBackups(): AutoBackupEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AUTO_BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AutoBackupEntry =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.dateKey === "string" &&
            typeof item.savedAt === "string" &&
            typeof item.jsonPayload === "string" &&
            item.summary
        )
    );
  } catch {
    return [];
  }
}

/**
 * 용량 최적화를 위해 오늘(0일)·1일 전·2~4일 전·1주 전(7일)·2주 전(14일)·3주 전 기준점만 스마트 보존
 */
function pruneAutoBackups(
  entries: AutoBackupEntry[],
  todayKey: string,
  maxDailySlots = 7
): AutoBackupEntry[] {
  const preRestores = entries
    .filter((e) => e.kind === "pre_restore")
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, 1);

  const manuals = entries
    .filter((e) => e.kind === "manual")
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, 2);

  const dailies = entries
    .filter((e) => e.kind === "daily")
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  // Deduplicate by dateKey (keep latest per dateKey)
  const byDate = new Map<string, AutoBackupEntry>();
  for (const d of dailies) {
    if (!byDate.has(d.dateKey)) {
      byDate.set(d.dateKey, d);
    }
  }
  const uniqueDailies = Array.from(byDate.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );

  if (uniqueDailies.length <= maxDailySlots) {
    return [...preRestores, ...manuals, ...uniqueDailies];
  }

  // Always preserve anchor milestones closest to 0, 1, 2, 4, 7, 14, 21 days ago
  const targetOffsets = [0, 1, 2, 4, 7, 14, 21];
  const chosenIds = new Set<string>();
  const chosen: AutoBackupEntry[] = [];

  for (const offset of targetOffsets) {
    if (chosen.length >= maxDailySlots) break;
    let best: AutoBackupEntry | null = null;
    let bestDist = Infinity;
    for (const cand of uniqueDailies) {
      if (chosenIds.has(cand.id)) continue;
      const age = Math.max(0, diffDaysBetween(cand.dateKey, todayKey));
      const dist = Math.abs(age - offset);
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    }
    if (best) {
      chosenIds.add(best.id);
      chosen.push(best);
    }
  }

  chosen.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  return [...preRestores, ...manuals, ...chosen];
}

/**
 * 브라우저 localStorage 한도(대부분 약 5MB = UTF-16 기준 약 250만 자)를 넘는 단일 백업은 시도하지 않음.
 * (클라우드 모드에서는 서버가 원본이므로, 큰 데이터의 브라우저 시점 백업은 건너뛰고 화면·저장이 멈추지 않게 함)
 */
export const AUTO_BACKUP_MAX_PAYLOAD_CHARS = 2_400_000;
const OVERSIZE_RETRY_MS = 30 * 60 * 1000;
let oversizeRetryAt = 0;

/** 직전 시도가 용량 초과였으면 30분 동안 매일 자동 백업 직렬화를 건너뜀 (연속 저장 시 버벅임 방지) */
export function canAttemptDailyAutoBackup(): boolean {
  return Date.now() >= oversizeRetryAt;
}

function trySetBackups(list: AutoBackupEntry[]): boolean {
  try {
    window.localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/**
 * 저장 성공 여부 반환. 한도 초과 시 단계적으로 줄여서 재시도:
 * 일자 7칸 → 4칸 → 오늘 1칸 → (임시백업·수동) → 새 항목만.
 * 실패한 setItem 은 기존 저장값을 바꾸지 않으므로, 끝까지 실패해도 기존 백업은 그대로 남는다.
 */
function persistAutoBackups(entries: AutoBackupEntry[], todayKey: string): boolean {
  if (typeof window === "undefined") return false;
  const newest = entries[0];
  if (newest && newest.jsonPayload.length > AUTO_BACKUP_MAX_PAYLOAD_CHARS) {
    return false;
  }
  if (trySetBackups(pruneAutoBackups(entries, todayKey, 7))) return true;
  if (trySetBackups(pruneAutoBackups(entries, todayKey, 4))) return true;
  if (trySetBackups(pruneAutoBackups(entries, todayKey, 1))) return true;
  const essentials = entries.filter(
    (e) => e.kind === "pre_restore" || e.kind === "manual" || e === newest
  );
  if (trySetBackups(pruneAutoBackups(essentials, todayKey, 1))) return true;
  if (newest && trySetBackups([newest])) return true;
  return false;
}

/**
 * 다른 필수 저장(오프라인 대기열 등)이 공간 부족으로 실패했을 때 일자별 자동 백업을 비워 공간 확보.
 * 복원 직전 임시백업·수동 기준점은 유지. 공간이 줄었으면 true.
 */
export function releaseAutoBackupSpace(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const entries = loadAutoBackups();
    const keep = entries.filter((e) => e.kind !== "daily");
    if (keep.length === entries.length) return false; // 비울 일자 백업 없음
    if (keep.length === 0) {
      window.localStorage.removeItem(AUTO_BACKUP_STORAGE_KEY);
    } else if (!trySetBackups(keep)) {
      window.localStorage.removeItem(AUTO_BACKUP_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 일자별 자동 스냅샷 갱신 (YYYY-MM-DD 기준 하루 1슬롯 최신본 유지, 이전 날짜 스냅샷은 동결 보존)
 */
export function recordDailyAutoBackup(
  data: BackupStorePayloadShape,
  jsonPayload: string
): void {
  if (typeof window === "undefined") return;
  if (jsonPayload.length > AUTO_BACKUP_MAX_PAYLOAD_CHARS) {
    oversizeRetryAt = Date.now() + OVERSIZE_RETRY_MS;
    return;
  }
  const todayKey = getTodayDateKey();
  const existing = loadAutoBackups();
  const summary = extractBackupSummary(data);

  const todayEntry: AutoBackupEntry = {
    id: `daily-${todayKey}`,
    dateKey: todayKey,
    savedAt: new Date().toISOString(),
    kind: "daily",
    label: `${todayKey} 자동 백업`,
    summary,
    jsonPayload,
  };

  const withoutToday = existing.filter(
    (e) => !(e.kind === "daily" && e.dateKey === todayKey)
  );
  persistAutoBackups([todayEntry, ...withoutToday], todayKey);
}

/**
 * 사용자가 '현재 상태 스냅샷 저장'을 눌렀을 때 즉시 기준점 생성
 */
export function recordManualSnapshot(
  data: BackupStorePayloadShape,
  jsonPayload: string,
  customLabel?: string
): AutoBackupEntry {
  const todayKey = getTodayDateKey();
  const nowIso = new Date().toISOString();
  const entry: AutoBackupEntry = {
    id: `manual-${Date.now()}`,
    dateKey: todayKey,
    savedAt: nowIso,
    kind: "manual",
    label: customLabel || "수동 저장 기준점",
    summary: extractBackupSummary(data),
    jsonPayload,
  };
  const existing = loadAutoBackups();
  persistAutoBackups([entry, ...existing], todayKey);
  return entry;
}

/**
 * 복원 실행 직전 현재 데이터를 '복원 직전 자동 임시백업' 슬롯에 안전 보관
 */
export function recordPreRestoreBackup(
  data: BackupStorePayloadShape,
  jsonPayload: string,
  label = "복원 직전 자동 임시백업"
): AutoBackupEntry | null {
  const todayKey = getTodayDateKey();
  const nowIso = new Date().toISOString();
  const entry: AutoBackupEntry = {
    id: `pre-restore-${Date.now()}`,
    dateKey: todayKey,
    savedAt: nowIso,
    kind: "pre_restore",
    label,
    summary: extractBackupSummary(data),
    jsonPayload,
  };
  const existing = loadAutoBackups().filter((e) => e.kind !== "pre_restore");
  persistAutoBackups([entry, ...existing], todayKey);
  // 저장 공간 부족으로 실제 보관되지 못했으면 null (호출 측이 파일 내려받기로 대체)
  return loadAutoBackups().some((e) => e.id === entry.id) ? entry : null;
}

export interface MilestoneBackupSlot {
  key: "1d" | "7d" | "14d";
  title: string;
  subtitle: string;
  targetDays: number;
  matched: AutoBackupEntry | null;
  nearestFallback: AutoBackupEntry | null;
  actualDaysAgo: number | null;
}

/**
 * 설정 > 백업·자료 탭 상단에 표시할 3대 핵심 시점(1일 전 · 1주 전 · 2주 전) 매칭
 */
export function resolveMilestoneBackups(
  entries: AutoBackupEntry[]
): MilestoneBackupSlot[] {
  const todayKey = getTodayDateKey();
  const candidates = entries
    .filter((e) => e.kind === "daily" || e.kind === "manual")
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const pastDailies = entries
    .filter((e) => e.kind === "daily" && e.dateKey < todayKey)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const findInWindow = (
    minDays: number,
    maxDays: number,
    idealDays: number
  ): { entry: AutoBackupEntry; daysAgo: number } | null => {
    let best: AutoBackupEntry | null = null;
    let bestDist = Infinity;
    let bestAge = 0;
    for (const c of pastDailies) {
      const age = diffDaysBetween(c.dateKey, todayKey);
      if (age < minDays || age > maxDays) continue;
      const dist = Math.abs(age - idealDays);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
        bestAge = age;
      }
    }
    return best ? { entry: best, daysAgo: bestAge } : null;
  };

  const oldestAvailable =
    pastDailies[pastDailies.length - 1] ?? candidates[candidates.length - 1] ?? null;
  const oldestDaysAgo = oldestAvailable
    ? Math.max(0, diffDaysBetween(oldestAvailable.dateKey, todayKey))
    : null;

  const slot1d = findInWindow(1, 3, 1);
  const slot7d = findInWindow(4, 11, 7);
  const slot14d = findInWindow(12, 30, 14);

  return [
    {
      key: "1d",
      title: "1일 전",
      subtitle: "어제 기준 백업본",
      targetDays: 1,
      matched: slot1d?.entry ?? null,
      nearestFallback: slot1d ? null : oldestAvailable,
      actualDaysAgo: slot1d ? slot1d.daysAgo : oldestDaysAgo,
    },
    {
      key: "7d",
      title: "1주 전",
      subtitle: "약 7일 전 기준 백업본",
      targetDays: 7,
      matched: slot7d?.entry ?? null,
      nearestFallback: slot7d ? null : oldestAvailable,
      actualDaysAgo: slot7d ? slot7d.daysAgo : oldestDaysAgo,
    },
    {
      key: "14d",
      title: "2주 전",
      subtitle: "약 14일 전 기준 백업본",
      targetDays: 14,
      matched: slot14d?.entry ?? null,
      nearestFallback: slot14d ? null : oldestAvailable,
      actualDaysAgo: slot14d ? slot14d.daysAgo : oldestDaysAgo,
    },
  ];
}

export function formatBackupTimestamp(iso: string): string {
  if (!iso) return "-";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${y}.${m}.${d} ${hh}:${mm}`;
}
