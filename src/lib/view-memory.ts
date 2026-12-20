"use client";

import { useEffect, useState } from "react";

/**
 * 화면 상태 기억 (앱을 켜 둔 동안만 유지되는 전역 메모리)
 *  - 통계·보고서 화면에서 보던 탭·기간을 다른 메뉴에 다녀와도 그대로 복원합니다.
 *  - 새로고침하거나 앱을 새로 열면 초기값(예: 주간)부터 시작합니다.
 */
const memory = new Map<string, unknown>();

export function useRememberedState<T>(
  key: string,
  initial: T | (() => T)
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (memory.has(key)) return memory.get(key) as T;
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });
  useEffect(() => {
    memory.set(key, value);
  }, [key, value]);
  return [value, setValue];
}
