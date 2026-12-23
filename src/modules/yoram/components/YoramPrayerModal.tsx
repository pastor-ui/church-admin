"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  HandHeart,
  Loader2,
  Lock,
  Users,
  X,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { useEscapeKey } from "@/lib/use-escape-key";
import { formatYoramDateTime, type YoramPrayerRequest } from "../types";

interface YoramPrayerModalProps {
  open: boolean;
  onClose: () => void;
  prayers: YoramPrayerRequest[];
  onMarkRead: (id: string) => Promise<void>;
}

/**
 * 담임목사용 실시간 기도요청 확인 모달
 *  - 성도명 · 소속 소그룹 · 대상 구분(담임목사만 / 목사+리더) · 내용 · 일시 확인 및 [확인 완료] 처리
 */
export function YoramPrayerModal({
  open,
  onClose,
  prayers,
  onMarkRead,
}: YoramPrayerModalProps) {
  const { cellGroups } = useChurchStore();
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEscapeKey(onClose, open);

  useEffect(() => {
    if (open) {
      setTab("unread");
      setError(null);
    }
  }, [open]);

  const groupNameById = useMemo(
    () => new Map(cellGroups.map((g) => [g.id, g.name])),
    [cellGroups]
  );

  const unreadList = useMemo(
    () => prayers.filter((p) => !p.is_read_by_pastor),
    [prayers]
  );
  const displayed = tab === "unread" ? unreadList : prayers;

  if (!open) return null;

  const handleConfirm = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    try {
      await onMarkRead(id);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "기도요청 확인 처리에 실패했습니다."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 lg:left-64 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="yoram-prayer-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88vh] bg-white rounded-t-3xl sm:rounded-3xl border border-slate-300 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <HandHeart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="yoram-prayer-modal-title"
                className="text-base font-bold text-slate-900"
              >
                실시간 기도요청
              </h2>
              <p className="text-xs text-slate-500">
                성도들이 모바일 요람에서 보낸 기도제목입니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub tabs */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70">
            <button
              type="button"
              onClick={() => setTab("unread")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tab === "unread"
                  ? "bg-white text-indigo-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              미확인 ({unreadList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tab === "all"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              전체 ({prayers.length})
            </button>
          </div>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            담임목사만 요청은 목장 리더에게 공개되지 않습니다
          </span>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {displayed.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
              <p className="text-sm font-semibold text-slate-600">
                {tab === "unread"
                  ? "미확인 기도요청이 없습니다."
                  : "접수된 기도요청이 없습니다."}
              </p>
            </div>
          ) : (
            displayed.map((item) => {
              const groupName = item.group_id
                ? groupNameById.get(item.group_id) ?? ""
                : "";
              const isPastorOnly = item.target === "pastor_only";
              const isBusy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                    item.is_read_by_pastor
                      ? "border-slate-200 bg-slate-50/50"
                      : "border-indigo-200 bg-indigo-50/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-slate-900">
                        {item.member_name || "성도"}
                      </span>
                      {groupName && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 whitespace-nowrap">
                          {groupName}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${
                          isPastorOnly
                            ? "bg-violet-100 text-violet-800 border border-violet-200"
                            : "bg-teal-100 text-teal-800 border border-teal-200"
                        }`}
                      >
                        {isPastorOnly ? (
                          <>
                            <Lock className="w-3 h-3" />
                            담임목사만
                          </>
                        ) : (
                          <>
                            <Users className="w-3 h-3" />
                            목사+리더
                          </>
                        )}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatYoramDateTime(item.created_at)}
                    </span>
                  </div>

                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-keep">
                    {item.content}
                  </p>

                  <div className="flex items-center justify-end pt-1">
                    {item.is_read_by_pastor ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        확인 완료됨
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirm(item.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shadow-xs transition-colors disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        확인 완료
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
