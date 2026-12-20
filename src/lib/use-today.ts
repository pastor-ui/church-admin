"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { defaultChurchSunday, kstTodayISO } from "./church-week";

const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;

/** 한국 시간 자정마다, 그리고 화면을 다시 켜거나 돌아올 때 날짜가 바뀌었는지 확인 */
function subscribeToday(onChange: () => void): () => void {
  let timer: number | undefined;
  const check = () => {
    window.clearTimeout(timer);
    const untilMidnight = DAY_MS - ((Date.now() + KST_OFFSET_MS) % DAY_MS);
    timer = window.setTimeout(check, untilMidnight + 50);
    onChange();
  };
  check();
  // 휴대폰이 잠들면 타이머가 멈추므로 돌아올 때 한 번 더 확인
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
  };
}

/** 오늘 날짜 (한국 시간) — 켜 둔 화면도 자정이 지나면 저절로 바뀜 */
export function useTodayISO(): string {
  return useSyncExternalStore(subscribeToday, kstTodayISO, kstTodayISO);
}

/**
 * 주일 선택 상태: 기본은 이번 주일(주일 00:00 ~ 토요일 23:59)을 따라가고,
 * 다른 날짜를 직접 고르면 그 날짜에 머묾
 */
export function useSundaySelection() {
  const thisSunday = defaultChurchSunday(useTodayISO());
  const [picked, setPicked] = useState<string | null>(null);
  const setDate = useCallback(
    (date: string) => setPicked(date === thisSunday ? null : date),
    [thisSunday]
  );
  return { thisSunday, date: picked ?? thisSunday, setDate };
}
