"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { useChurchStore } from "@/lib/mock-store";
import {
  YORAM_DATA_CHANGED_EVENT,
  loadYoramNotifications,
  markYoramPrayerRead,
  reviewYoramProfileRequest,
} from "./yoram-api";
import type { YoramPrayerRequest, YoramProfileRequest } from "./types";

/**
 * 담임목사 · 소그룹 리더용 요람 실시간 기도요청 · 정보 수정요청 알림 훅
 *  - 클라우드 모드: Supabase Realtime 구독 + yoram_addon.sql 미적용 시 조용히 0건 반환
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
    } finally {
      setLoading(false);
    }
  }, [dataMode, canFetchPastor, canFetchLeader, leaderGroupId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // 같은 탭 내 다른 컴포넌트(모달·배너·사이드바) 변경 즉시 반영
  useEffect(() => {
    const onChanged = () => void reload();
    window.addEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
  }, [reload]);

  // 클라우드 실시간 구독 (yoram_addon.sql 미실행 시 오류 없이 조용히 무시)
  useEffect(() => {
    if (dataMode !== "cloud" || !ready || (!canFetchPastor && !canFetchLeader)) {
      return;
    }
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`yoram-notif-${canFetchPastor ? "pastor" : leaderGroupId ?? "none"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "yoram_prayer_requests" },
        () => void reload()
      );

    if (canFetchPastor) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "yoram_profile_requests" },
        () => void reload()
      );
    }

    channel.subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [dataMode, ready, canFetchPastor, canFetchLeader, leaderGroupId, reload]);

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
