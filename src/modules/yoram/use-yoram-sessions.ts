"use client";

import { useCallback, useEffect, useState } from "react";
import { useChurchStore } from "@/lib/mock-store";
import type { YoramMemberSession } from "./types";
import {
  cutYoramMemberSessions,
  loadYoramSessions,
  YORAM_DATA_CHANGED_EVENT,
} from "./yoram-api";

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : "";
}

/** 요람 인증 목록을 불러오고, 한 성도의 인증을 모두 끊음 (담임목사 화면 전용) */
export function useYoramSessions() {
  const { dataMode } = useChurchStore();
  const [sessions, setSessions] = useState<YoramMemberSession[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setSessions(await loadYoramSessions(dataMode));
      setLoadError(null);
    } catch (e) {
      setLoadError(`인증 목록을 불러오지 못했습니다. ${messageOf(e)}`.trim());
    }
  }, [dataMode]);

  useEffect(() => {
    void reload();
    // 성도 정보 창에서 끊으면 뒤의 목록도 함께 바뀌도록
    const onChanged = () => void reload();
    window.addEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(YORAM_DATA_CHANGED_EVENT, onChanged);
  }, [reload]);

  /** 끝난 뒤 화면에 보일 문장을 돌려줌 */
  const cut = useCallback(
    async (memberId: string): Promise<{ ok: boolean; text: string }> => {
      try {
        const count = await cutYoramMemberSessions(dataMode, memberId);
        setSessions((prev) =>
          prev ? prev.filter((s) => s.member_id !== memberId) : prev
        );
        return {
          ok: true,
          text:
            count > 0
              ? `요람 인증 ${count}건을 끊었습니다.`
              : "지금 남아 있는 인증이 없습니다.",
        };
      } catch (e) {
        return {
          ok: false,
          text: `인증을 끊지 못했습니다. ${messageOf(e)}`.trim(),
        };
      }
    },
    [dataMode]
  );

  return { sessions, loadError, reload, cut };
}
