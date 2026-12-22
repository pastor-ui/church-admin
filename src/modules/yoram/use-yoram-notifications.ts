"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useChurchStore } from "@/lib/mock-store";
import {
  YORAM_DATA_CHANGED_EVENT,
  loadYoramNotifications,
  markYoramPrayerRead,
  reviewYoramProfileRequest,
} from "./yoram-api";
import type { YoramPrayerRequest, YoramProfileRequest } from "./types";

interface SharedRealtimeEntry {
  client: SupabaseClient;
  channel: RealtimeChannel;
  listeners: Set<() => void>;
}

/**
 * 스코프별(pastor / leader:<groupId>) 모듈 레벨 공유 Realtime 채널 풀
 *  - AppShell · 메인 홈 · 설정 탭 등 여러 컴포넌트가 동시에 훅을 마운트해도 채널 1개만 공유
 *  - 채널 생성 시마다 고유 이름(`Date.now()` + 난수)을 부여해 기존 채널과 절대 충돌하지 않음
 *  - 구독·해제 전체를 try/catch 로 보호해 실시간 알림 오류가 관리자 화면을 멈추지 않도록 방어
 */
const sharedRealtimePool = new Map<string, SharedRealtimeEntry>();

function subscribeSharedYoramRealtime(
  client: SupabaseClient,
  scopeKey: string,
  includeProfileRequests: boolean,
  onEvent: () => void
): () => void {
  let entry = sharedRealtimePool.get(scopeKey);

  if (!entry) {
    try {
      const safeTag = scopeKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 24);
      const uniqueName = `yoram-notif-${safeTag}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const listeners = new Set<() => void>();
      const notifyAll = () => {
        listeners.forEach((fn) => {
          try {
            fn();
          } catch {
            // 개별 리스너 오류가 다른 구독자를 막지 않음
          }
        });
      };

      const channel = client
        .channel(uniqueName)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "yoram_prayer_requests" },
          notifyAll
        );

      if (includeProfileRequests) {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table: "yoram_profile_requests" },
          notifyAll
        );
      }

      channel.subscribe();
      entry = { client, channel, listeners };
      sharedRealtimePool.set(scopeKey, entry);
    } catch (err) {
      console.warn("[yoram] Realtime 구독을 시작하지 못했습니다:", err);
      return () => {};
    }
  }

  entry.listeners.add(onEvent);

  return () => {
    const current = sharedRealtimePool.get(scopeKey);
    if (!current) return;
    current.listeners.delete(onEvent);
    if (current.listeners.size === 0) {
      sharedRealtimePool.delete(scopeKey);
      try {
        void current.client.removeChannel(current.channel);
      } catch {
        // 해제 중 일시 오류는 무시
      }
    }
  };
}

/**
 * 담임목사 · 소그룹 리더용 요람 실시간 기도요청 · 정보 수정요청 알림 훅
 *  - 클라우드 모드: Supabase Realtime 공유 구독 + yoram_addon.sql 미적용 시 조용히 0건 반환
 *  - 로컬 체험 모드: localStorage + 커스텀 이벤트로 즉시 동기화
 */
export function useYoramNotifications() {
  const { dataMode, access } = useChurchStore();
  const isAdmin = access.isAdmin && !access.isPreviewing;
  const isLeader = access.roles.includes("leader");
  const leaderGroupId = access.leaderGroupId;

  // 권한 미리보기 시에도 리더 체험은 동작하도록 허용 (로컬 모드/클라우드 미리보기)
  const canFetchPastor = isAdmin;
  const canFetchLeader =
    isLeader && Boolean(leaderGroupId) && (dataMode === "local" || !access.isPreviewing);

  const [ready, setReady] = useState(true);
  const [loading, setLoading] = useState(false);
  const [prayers, setPrayers] = useState<YoramPrayerRequest[]>([]);
  const [profileRequests, setProfileRequests] = useState<YoramProfileRequest[]>([]);

  const reload = useCallback(async () => {
    if (!canFetchPastor && !canFetchLeader) {
      setPrayers([]);
      setProfileRequests([]);
      return;
    }
    setLoading(true);
    try {
      const res = await loadYoramNotifications(dataMode, {
        isAdmin: canFetchPastor,
        isLeader: canFetchLeader,
        leaderGroupId,
      });
      setReady(res.ready);
      setPrayers(res.prayers);
      setProfileRequests(res.profileRequests);
    } catch (err) {
      console.warn("[yoram] 알림 목록을 불러오지 못했습니다:", err);
    } finally {
      setLoading(false);
    }
  }, [dataMode, canFetchPastor, canFetchLeader, leaderGroupId]);

  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    void reload();
  }, [reload]);

  // 같은 탭 내 다른 컴포넌트(모달·배너·사이드바) 변경 즉시 반영
  useEffect(() => {
    const onChanged = () => void reloadRef.current();
    window.addEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
  }, []);

  // 클라우드 실시간 구독 (모듈 레벨 공유 + 고유 채널명 + try/catch 방어)
  useEffect(() => {
    if (dataMode !== "cloud" || !ready || (!canFetchPastor && !canFetchLeader)) {
      return;
    }
    const client = getSupabaseClient();
    if (!client) return;

    const scopeKey = canFetchPastor
      ? "pastor"
      : `leader-${leaderGroupId ?? "none"}`;

    return subscribeSharedYoramRealtime(
      client,
      scopeKey,
      canFetchPastor,
      () => void reloadRef.current()
    );
  }, [dataMode, ready, canFetchPastor, canFetchLeader, leaderGroupId]);

  const unreadPastorPrayers = useMemo(
    () => (canFetchPastor ? prayers.filter((p) => !p.is_read_by_pastor) : []),
    [canFetchPastor, prayers]
  );

  // 리더용: target === 'pastor_and_leader' + 본인 담당 목장만 엄격 필터링 (pastor_only 절대 차단)
  const leaderPrayers = useMemo(
    () =>
      canFetchLeader && leaderGroupId
        ? prayers.filter(
            (p) =>
              p.target === "pastor_and_leader" && p.group_id === leaderGroupId
          )
        : [],
    [canFetchLeader, leaderGroupId, prayers]
  );

  const unreadLeaderPrayers = useMemo(
    () => leaderPrayers.filter((p) => !p.is_read_by_leader),
    [leaderPrayers]
  );

  const pendingProfileRequests = useMemo(
    () =>
      canFetchPastor
        ? profileRequests.filter((r) => r.status === "pending")
        : [],
    [canFetchPastor, profileRequests]
  );

  const handleMarkPrayerRead = useCallback(
    async (id: string, reader: "pastor" | "leader") => {
      await markYoramPrayerRead(dataMode, id, reader);
      setPrayers((prev) =>
        prev.map((p) =>
          p.id === id
            ? reader === "pastor"
              ? { ...p, is_read_by_pastor: true }
              : { ...p, is_read_by_leader: true }
            : p
        )
      );
    },
    [dataMode]
  );

  const handleReviewProfileRequest = useCallback(
    async (id: string, status: "approved" | "rejected") => {
      await reviewYoramProfileRequest(dataMode, id, status);
      const reviewedAt = new Date().toISOString();
      setProfileRequests((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status, reviewed_at: reviewedAt } : r
        )
      );
    },
    [dataMode]
  );

  return {
    ready,
    loading,
    prayers,
    unreadPastorPrayers,
    leaderPrayers,
    unreadLeaderPrayers,
    profileRequests,
    pendingProfileRequests,
    totalPastorPending:
      unreadPastorPrayers.length + pendingProfileRequests.length,
    reload,
    markPrayerRead: handleMarkPrayerRead,
    reviewProfileRequest: handleReviewProfileRequest,
  };
}
