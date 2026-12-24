"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  PencilLine,
  Phone,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { useEscapeKey } from "@/lib/use-escape-key";
import { MemberAvatar } from "@/modules/members";
import { formatYoramDateTime, type YoramProfileRequest } from "../types";
import { formatMemberRole } from "@/modules/members/roles";

interface YoramProfileRequestModalProps {
  open: boolean;
  onClose: () => void;
  requests: YoramProfileRequest[];
  onReview: (
    id: string,
    status: "approved" | "rejected"
  ) => Promise<void>;
  onApprovedToast?: (msg: string) => void;
}

/**
 * 담임목사용 요람 정보 수정요청 비교 · 승인 모달
 *  - 기존 전화번호·사진 vs 요청된 전화번호·사진을 나란히 비교
 *  - [승인하여 교적 반영] 시 members 테이블에 즉시 반영 + 완료 처리
 */
export function YoramProfileRequestModal({
  open,
  onClose,
  requests,
  onReview,
  onApprovedToast,
}: YoramProfileRequestModalProps) {
  const { members, updateMember } = useChurchStore();
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEscapeKey(onClose, open);

  useEffect(() => {
    if (open) {
      setTab("pending");
      setError(null);
    }
  }, [open]);

  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const pendingList = useMemo(
    () => requests.filter((r) => r.status === "pending"),
    [requests]
  );
  const historyList = useMemo(
    () => requests.filter((r) => r.status !== "pending"),
    [requests]
  );
  const displayed = tab === "pending" ? pendingList : historyList;

  if (!open) return null;

  const handleApprove = async (req: YoramProfileRequest) => {
    if (busyId) return;
    setBusyId(req.id);
    setError(null);
    try {
      const target = memberById.get(req.member_id);
      if (!target) {
        throw new Error(
          "교적에서 해당 성도를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다."
        );
      }

      const patch: { phone?: string; photoDataUrl?: string } = {};
      if (req.requested_phone && req.requested_phone.trim()) {
        patch.phone = formatPhoneDisplay(req.requested_phone.trim());
      }
      if (req.requested_photo_url && req.requested_photo_url.trim()) {
        patch.photoDataUrl = req.requested_photo_url.trim();
      }

      if (Object.keys(patch).length > 0) {
        updateMember(target.id, patch);
      }
      await onReview(req.id, "approved");
      onApprovedToast?.(
        `${target.name} 성도님의 변경 요청을 교적에 반영했습니다.`
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "승인 처리에 실패했습니다."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: YoramProfileRequest) => {
    if (busyId) return;
    setBusyId(req.id);
    setError(null);
    try {
      await onReview(req.id, "rejected");
      onApprovedToast?.(
        `${req.member_name || "성도"}님의 수정 요청을 반려했습니다.`
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "반려 처리에 실패했습니다."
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
        aria-labelledby="yoram-profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88vh] bg-white rounded-t-3xl sm:rounded-3xl border border-slate-300 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <PencilLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="yoram-profile-modal-title"
                className="text-base font-bold text-slate-900"
              >
                요람 정보 수정요청
              </h2>
              <p className="text-xs text-slate-500">
                기존 교적과 비교한 뒤 승인하면 교적에 즉시 반영됩니다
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
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2 shrink-0">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70">
            <button
              type="button"
              onClick={() => setTab("pending")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tab === "pending"
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              승인 대기 ({pendingList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tab === "history"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              처리 내역 ({historyList.length})
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {displayed.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
              <p className="text-sm font-semibold text-slate-600">
                {tab === "pending"
                  ? "승인 대기 중인 수정요청이 없습니다."
                  : "처리된 내역이 아직 없습니다."}
              </p>
            </div>
          ) : (
            displayed.map((req) => {
              const member = memberById.get(req.member_id);
              const isBusy = busyId === req.id;
              const currentPhone = member?.phone
                ? formatPhoneDisplay(member.phone)
                : "미등록";
              const nextPhone = req.requested_phone
                ? formatPhoneDisplay(req.requested_phone)
                : null;

              return (
                <article
                  key={req.id}
                  className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
                >
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-slate-900">
                        {member?.name ?? req.member_name}
                      </span>
                      {member?.role && (
                        <span className="text-xs text-slate-500">
                          {formatMemberRole(member)}
                        </span>
                      )}
                      {req.status === "approved" && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                          승인 반영됨
                        </span>
                      )}
                      {req.status === "rejected" && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-600">
                          반려됨
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatYoramDateTime(req.created_at)} 요청
                    </span>
                  </div>

                  <div className="p-4 space-y-3.5">
                    {/* 기존 vs 요청 나란히 비교 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 기존 교적 */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                        <p className="text-[11px] font-bold text-slate-500">
                          현재 교적 정보
                        </p>
                        <div className="flex items-center gap-3">
                          {member ? (
                            <MemberAvatar member={member} size="md" />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-slate-200 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-500">전화번호</p>
                            <p className="text-sm font-bold text-slate-800 tabular-nums break-all">
                              {currentPhone}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* 요청된 정보 */}
                      <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-2.5">
                        <p className="text-[11px] font-bold text-teal-800 flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" />
                          요청된 변경 정보
                        </p>
                        <div className="flex items-center gap-3">
                          {req.requested_photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={req.requested_photo_url}
                              alt="요청 프로필 사진"
                              className="w-12 h-15 rounded-xl object-cover border border-teal-300 shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl border border-dashed border-slate-300 bg-white/80 flex items-center justify-center text-[10px] text-slate-400 shrink-0 text-center leading-tight px-1">
                              사진 유지
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[11px] text-teal-800/80 flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              변경 전화번호
                            </p>
                            <p className="text-sm font-extrabold text-teal-950 tabular-nums break-all">
                              {nextPhone ?? "변경 없음"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {req.note && (
                      <p className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 break-keep">
                        <strong className="text-slate-900 mr-1.5">성도 메모:</strong>
                        {req.note}
                      </p>
                    )}

                    {req.status === "pending" && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(req)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 whitespace-nowrap disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5 text-slate-500" />
                          반려
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || !member}
                          onClick={() => void handleApprove(req)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold whitespace-nowrap shadow-xs transition-colors disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          승인하여 교적 반영
                        </button>
                      </div>
                    )}

                    {req.status !== "pending" && req.reviewed_at && (
                      <p className="text-right text-[11px] text-slate-400 tabular-nums flex items-center justify-end gap-1">
                        <Check className="w-3 h-3" />
                        {formatYoramDateTime(req.reviewed_at)} 처리
                      </p>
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
