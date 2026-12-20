"use client";

import { useMemo } from "react";
import { useChurchStore } from "@/lib/mock-store";
import {
  createLabelText,
  isProgramAttendanceSeparate,
  isSecondaryServiceEnabled,
  type LabelText,
} from "./church-labels";

/** 화면 문구용 호칭 치환 함수 — `tx("목장별 출석")` → 설정이 구역이면 "구역별 출석" */
export function useLabelText(): LabelText {
  const { settings } = useChurchStore();
  const { groupLabels, secondaryServiceName } = settings;
  return useMemo(
    () => createLabelText({ groupLabels, secondaryServiceName }),
    [groupLabels, secondaryServiceName]
  );
}

/** 보조 예배(오후예배) 사용 여부 · 양육 과정 분리 운영 여부 */
export function useServiceOptions(): { secondaryOn: boolean; separate: boolean } {
  const { settings } = useChurchStore();
  return {
    secondaryOn: isSecondaryServiceEnabled(settings),
    separate: isProgramAttendanceSeparate(settings),
  };
}
