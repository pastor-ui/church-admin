"use client";

import { useCallback, useEffect, useState } from "react";
import { useChurchStore } from "@/lib/mock-store";
import { loadYoramPassword, saveYoramPassword } from "./yoram-api";

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : "";
}

/** 요람에 처음 인증할 때 묻는 교회 암호를 불러오고 바꿈 (담임목사 화면 전용) */
export function useYoramPassword() {
  const { dataMode } = useChurchStore();
  /** null: 아직 불러오는 중, 빈 글자: 암호를 정하지 않음 */
  const [password, setPassword] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadYoramPassword(dataMode).then(
      (saved) => {
        if (!active) return;
        setPassword(saved);
        setLoadError(null);
      },
      (e) => {
        if (active)
          setLoadError(`교회 암호를 불러오지 못했습니다. ${messageOf(e)}`.trim());
      }
    );
    return () => {
      active = false;
    };
  }, [dataMode]);

  /** 빈 글자를 저장하면 암호를 없앰. 끝난 뒤 화면에 보일 문장을 돌려줌 */
  const save = useCallback(
    async (next: string): Promise<{ ok: boolean; text: string }> => {
      try {
        const saved = await saveYoramPassword(dataMode, next);
        setPassword(saved);
        return {
          ok: true,
          text: saved
            ? "저장했습니다. 이제 요람에 처음 인증할 때 이 암호를 묻습니다."
            : "암호를 없앴습니다. 이제 요람에 인증할 때 암호를 묻지 않습니다.",
        };
      } catch (e) {
        return { ok: false, text: `저장하지 못했습니다. ${messageOf(e)}`.trim() };
      }
    },
    [dataMode]
  );

  return { password, loadError, save };
}
