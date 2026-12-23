import React from "react";
import { formatYoramDateTime, type YoramMemberSession } from "../types";

/** 인증은 1년 넘게 이어질 수 있어, 올해가 아니면 연도까지 표시 */
function formatSessionTime(iso: string): string {
  const year = new Date(iso).getFullYear();
  const text = formatYoramDateTime(iso);
  return year === new Date().getFullYear() ? text : `${year}.${text}`;
}

/** 요람 인증 한 건의 인증한 때와 마지막으로 쓴 때 (좁은 화면에서는 두 줄) */
export function YoramSessionTimes({ session }: { session: YoramMemberSession }) {
  return (
    <p className="flex flex-wrap gap-x-3 text-xs text-slate-500 tabular-nums">
      <span className="whitespace-nowrap">
        인증 {formatSessionTime(session.created_at)}
      </span>
      <span className="whitespace-nowrap">
        마지막 사용 {formatSessionTime(session.last_used_at)}
      </span>
    </p>
  );
}
