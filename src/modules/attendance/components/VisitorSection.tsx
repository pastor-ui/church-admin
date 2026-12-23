"use client";

import React, { useMemo, useState } from "react";
import { Minus, Plus, UserPlus, X } from "lucide-react";
import { isEligibleForAttendance, useChurchStore } from "@/lib/mock-store";
import { UI_TOOLBAR_BTN, UI_TOOLBAR_ICON, UI_TOOLBAR_INPUT } from "@/lib/ui-tokens";
import {
  ANONYMOUS_VISITOR_MAX,
  clampVisitorCount,
  parseVisitorNames,
  visitorsOn,
  type VisitorService,
} from "../visitors";

const STEP_BTN =
  "h-[44px] w-[44px] shrink-0 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:text-slate-300 disabled:pointer-events-none transition-colors";

/**
 * 방문자 기록 — 이름을 적거나, 모르면 인원수만.
 * 교적(성도 명단)에는 넣지 않고 그날 예배의 출석 인원에만 더함
 */
export function VisitorSection({
  date,
  service,
  serviceLabel,
  editable,
  onClose,
}: {
  date: string;
  service: VisitorService;
  /** 화면 낭독용 예배 이름 */
  serviceLabel: string;
  editable: boolean;
  onClose: () => void;
}) {
  const {
    members,
    attendanceVisitors,
    addAttendanceVisitors,
    setAnonymousVisitors,
    removeAttendanceVisitor,
  } = useChurchStore();
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  /** 교적에 같은 이름이 있어 한 번 더 물어보는 이름 */
  const [sameName, setSameName] = useState<string[]>([]);
  /** 입력 중인 무명 인원 (칸을 벗어나거나 Enter를 누를 때 저장) */
  const [countDraft, setCountDraft] = useState<string | null>(null);

  const list = useMemo(
    () => visitorsOn(attendanceVisitors, date, service),
    [attendanceVisitors, date, service]
  );
  const named = list.filter((v) => v.name);
  const anonymous = list.reduce((sum, v) => (v.name ? sum : sum + v.count), 0);
  const total = named.length + anonymous;

  const memberNames = useMemo(
    () =>
      new Set(
        members
          .filter((m) => isEligibleForAttendance(m.status))
          .map((m) => m.name.replace(/\s+/g, ""))
      ),
    [members]
  );

  const submitNames = () => {
    const typed = parseVisitorNames(text);
    if (typed.length === 0) return;
    const already = new Set(named.map((v) => v.name));
    const fresh = typed.filter((n) => !already.has(n));
    const held = fresh.filter((n) => memberNames.has(n.replace(/\s+/g, "")));
    addAttendanceVisitors({ date, service, names: fresh.filter((n) => !held.includes(n)) });
    setSameName(held);
    setNotice(
      fresh.length < typed.length
        ? `${typed.filter((n) => already.has(n)).join(", ")}: 이미 적은 방문자입니다.`
        : null
    );
    setText("");
  };

  const commitCount = () => {
    if (countDraft === null) return;
    setCountDraft(null);
    setAnonymousVisitors({ date, service, count: clampVisitorCount(Number(countDraft)) });
  };

  return (
    <section
      aria-label={`${serviceLabel} 방문자`}
      className="relative bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:px-5 space-y-3"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="방문자 칸 닫기"
        className="absolute right-2.5 top-2.5 lg:top-4 w-[44px] h-[44px] rounded-xl inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        <X className="w-5 h-5" />
      </button>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:pr-10">
        <div className="min-w-0 max-lg:pr-10">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            방문자
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap ${
                total > 0 ? "bg-indigo-100 text-indigo-800" : "bg-slate-100 text-slate-500"
              }`}
            >
              {total}명
            </span>
          </h2>
          <p className="text-[13px] text-slate-500 mt-0.5 break-keep">
            교적에는 넣지 않고 출석 인원에만 더합니다
          </p>
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <form
              className="flex items-center gap-2 max-sm:w-full"
              onSubmit={(e) => {
                e.preventDefault();
                submitNames();
              }}
            >
              <input
                type="text"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setNotice(null);
                }}
                // 추가를 누르지 않고 칸을 닫거나 출석 완료를 눌러도 적은 이름이 남게 저장 (다른 창으로 옮겨 간 것은 제외)
                onBlur={() => {
                  if (document.hasFocus()) submitNames();
                }}
                placeholder="이름 (여러 명은 쉼표로)"
                aria-label="방문자 이름"
                autoComplete="off"
                enterKeyHint="done"
                className={`${UI_TOOLBAR_INPUT} min-w-0 flex-1 sm:w-56 sm:flex-none`}
              />
              <button
                type="submit"
                disabled={!text.trim()}
                className={`${UI_TOOLBAR_BTN} bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:pointer-events-none`}
              >
                <UserPlus className={UI_TOOLBAR_ICON} />
                추가
              </button>
            </form>

            <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
              <span className="text-[14px] font-semibold text-slate-600 whitespace-nowrap">
                이름 모름
              </span>
              <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setAnonymousVisitors({ date, service, count: anonymous - 1 })}
                  disabled={anonymous === 0}
                  aria-label="이름 모르는 방문자 한 명 빼기"
                  className={STEP_BTN}
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  value={countDraft ?? String(anonymous)}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setCountDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  onBlur={commitCount}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  aria-label="이름 모르는 방문자 수"
                  className="h-[44px] w-12 border-x border-slate-200 text-center text-[16px] font-bold tabular-nums text-slate-900 focus:outline-none focus:bg-indigo-50"
                />
                <button
                  type="button"
                  onClick={() => setAnonymousVisitors({ date, service, count: anonymous + 1 })}
                  disabled={anonymous >= ANONYMOUS_VISITOR_MAX}
                  aria-label="이름 모르는 방문자 한 명 더하기"
                  className={STEP_BTN}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {sameName.length > 0 && editable && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5"
        >
          <p className="text-[13px] leading-relaxed text-amber-950 break-keep">
            <strong>{sameName.join(", ")}</strong> 이름의 성도가 교적에 있습니다. 그 성도라면
            방문자로 넣지 말고 이름 카드를 눌러 주세요.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSameName([])}
              className="h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              넣지 않기
            </button>
            <button
              type="button"
              onClick={() => {
                addAttendanceVisitors({ date, service, names: sameName });
                setSameName([]);
              }}
              className="h-[40px] px-3.5 rounded-xl bg-amber-500 text-[13px] font-bold text-amber-950 hover:bg-amber-400"
            >
              다른 사람이니 추가
            </button>
          </div>
        </div>
      )}
      {notice && <p className="text-[13px] font-semibold text-amber-800">{notice}</p>}

      {(named.length > 0 || (!editable && anonymous > 0)) && (
        <ul className="flex flex-wrap gap-2">
          {named.map((v) => (
            <li
              key={v.id}
              className={`h-[36px] inline-flex items-center rounded-full border border-indigo-300 bg-indigo-50 text-sm font-bold text-indigo-950 ${
                editable ? "pl-3.5 pr-1" : "px-3.5"
              }`}
            >
              {v.name}
              {editable && (
                <button
                  type="button"
                  onClick={() => removeAttendanceVisitor(v.id)}
                  aria-label={`${v.name} 방문자 기록 지우기`}
                  className="ml-1 w-7 h-7 rounded-full inline-flex items-center justify-center text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          ))}
          {!editable && anonymous > 0 && (
            <li className="h-[36px] inline-flex items-center px-3.5 rounded-full border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-700 tabular-nums">
              무명 {anonymous}명
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
