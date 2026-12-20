"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowRight, Lock, UserCheck, X } from "lucide-react";
import { formatKRW, useChurchStore } from "@/lib/mock-store";
import { findLockedMonths, formatMonthLabel } from "@/modules/finance/month-lock";
import type { ExternalDonor } from "../types";
import { getExternalDonorOfferings } from "../external-donor";
import { MemberSearchPicker, describeMemberBrief } from "./MemberSearchPicker";

interface MergeExternalDonorModalProps {
  donor: ExternalDonor;
  onClose: () => void;
  onDone: (message: string) => void;
}

const FILL_FIELDS = [
  { key: "phone", label: "연락처" },
  { key: "email", label: "이메일" },
  { key: "address", label: "주소" },
  { key: "residentId", label: "주민등록번호" },
] as const;

/**
 * 외부 헌금자 → 우리 교회 성도로 합치기
 *  1) 이 분의 누적 헌금 건수·총액·기간 미리 안내 (확인 잠금된 달이 있으면 건수 안내 + 진행 차단)
 *  2) 합칠 성도 검색·선택 → 성도 정보 빈 칸 보충 예정 항목 미리보기 (이미 값이 있으면 그대로)
 *  3) 확인 체크 후 합치기 → 스토어 mergeExternalDonorIntoMember (헌금 이관·주소록 삭제·감사 로그)
 */
export function MergeExternalDonorModal({ donor, onClose, onDone }: MergeExternalDonorModalProps) {
  const {
    members,
    cellGroups,
    offerings,
    externalDonors,
    financeMonthLocks,
    access,
    mergeExternalDonorIntoMember,
  } = useChurchStore();
  const [memberId, setMemberId] = useState<string | undefined>(() => {
    const same = members.filter((m) => m.name.trim() === donor.name.trim());
    return same.length === 1 ? same[0].id : undefined;
  });
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const records = useMemo(
    () => getExternalDonorOfferings(offerings, donor.id, externalDonors),
    [offerings, donor.id, externalDonors]
  );
  const total = records.reduce((acc, o) => acc + (o.amount || 0), 0);
  const thisYear = new Date().getFullYear();
  const yearRecords = records.filter((o) => o.date.startsWith(`${thisYear}-`));
  const lockedMonths = findLockedMonths(
    financeMonthLocks,
    records.map((o) => o.date)
  );
  const lockedSet = new Set(lockedMonths);
  const lockedCount = records.filter((o) => lockedSet.has(o.date.slice(0, 7))).length;
  const member = members.find((m) => m.id === memberId);
  // 성도 정보 보충은 교적 수정 권한(담임목사)일 때만 — 재정 담당자는 헌금 이관만
  const canFillMember = access.isAdmin;

  const fillPreview = member
    ? FILL_FIELDS.map((f) => {
        const donorHas = Boolean((donor[f.key] ?? "").trim());
        const memberHas = Boolean((member[f.key] ?? "").trim());
        return {
          ...f,
          state: !donorHas
            ? ("none" as const)
            : memberHas
            ? ("keep" as const)
            : canFillMember
            ? ("fill" as const)
            : ("skip" as const),
        };
      }).filter((f) => f.state !== "none")
    : [];

  const canSubmit = Boolean(member) && confirmed && lockedMonths.length === 0;

  const handleSubmit = () => {
    if (!member || !canSubmit) return;
    const res = mergeExternalDonorIntoMember(donor.id, member.id);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    onDone(res.message);
  };

  // 바깥 주소록 모달(backdrop-blur)이 fixed 기준 박스를 만들어 위치가 어긋나므로 body 로 포털
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 lg:left-64 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-300 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">성도로 합치기</h3>
              <p className="text-[12px] text-slate-500">
                외부 헌금자 &lsquo;{donor.name}&rsquo;님의 헌금 기록을 우리 교회 성도 명의로 옮깁니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* 1) 누적 헌금 미리 안내 */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1">
            <p className="text-[12px] font-bold text-slate-500">옮길 헌금 기록 (과거 + 올해 전체)</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums">
              {records.length}건 · {formatKRW(total)}
            </p>
            <p className="text-[12px] text-slate-500 tabular-nums">
              {records.length > 0
                ? `${records[0].date} ~ ${records[records.length - 1].date} · ${thisYear}년 ${yearRecords.length}건`
                : "아직 헌금 기록이 없습니다 (연락처만 보충하고 주소록을 정리합니다)"}
            </p>
          </div>

          {lockedMonths.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 leading-relaxed flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                확인 잠금(결재 완료)된{" "}
                <strong>{lockedMonths.map(formatMonthLabel).join(", ")}</strong>에 이 분의 헌금 기록{" "}
                <strong>{lockedCount}건</strong>이 있어 지금은 합칠 수 없습니다. 담임목사가 재정 관리
                상단의 월 잠금에서 해당 달을 해제한 뒤 다시 진행해 주세요. (합친 뒤 다시 잠그면 됩니다)
              </span>
            </div>
          )}

          {/* 2) 합칠 성도 선택 */}
          <div className="space-y-1.5">
            <p className="text-[12px] font-bold text-slate-600">합칠 우리 교회 성도</p>
            {member ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-teal-300 bg-teal-50/60 px-3 py-2.5">
                <span className="min-w-0 flex items-center gap-2 text-sm">
                  <span className="font-bold text-slate-500 truncate">{donor.name}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span className="font-extrabold text-slate-900 truncate">{member.name}</span>
                  <span className="text-[12px] text-slate-500 truncate">
                    {describeMemberBrief(member, cellGroups)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMemberId(undefined);
                    setConfirmed(false);
                  }}
                  className="shrink-0 text-[12px] font-bold text-teal-800 hover:underline"
                >
                  다시 선택
                </button>
              </div>
            ) : (
              <MemberSearchPicker
                members={members}
                cellGroups={cellGroups}
                value={memberId}
                onChange={(id) => {
                  setMemberId(id);
                  setConfirmed(false);
                  setError(null);
                }}
                suggestName={donor.name}
                inline
                autoFocus
              />
            )}
          </div>

          {/* 성도 정보 보충 미리보기 */}
          {member && fillPreview.length > 0 && (
            <div className="rounded-xl border border-slate-200 px-4 py-3 space-y-1.5">
              <p className="text-[12px] font-bold text-slate-600">
                외부 주소록 연락처 → 성도 정보 (빈 칸만 보충)
              </p>
              <ul className="space-y-1 text-xs">
                {fillPreview.map((f) => (
                  <li key={f.key} className="flex items-center justify-between gap-2">
                    <span className="text-slate-700">{f.label}</span>
                    <span
                      className={`font-bold ${
                        f.state === "fill"
                          ? "text-teal-700"
                          : f.state === "skip"
                          ? "text-amber-700"
                          : "text-slate-400"
                      }`}
                    >
                      {f.state === "fill"
                        ? "성도 정보에 보충"
                        : f.state === "skip"
                        ? "권한 없음 · 건너뜀"
                        : "성도 값 유지 (덮어쓰지 않음)"}
                    </span>
                  </li>
                ))}
              </ul>
              {!canFillMember && (
                <p className="text-[11.5px] text-amber-700 leading-relaxed">
                  성도 정보 보충은 교적 수정 권한(담임목사)에서만 됩니다. 헌금 기록 이관과 주소록 정리는
                  그대로 진행됩니다.
                </p>
              )}
            </div>
          )}

          {member && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[12px] text-amber-900 leading-relaxed flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                합치면 &lsquo;{donor.name}&rsquo;님의 외부 헌금 {records.length}건이 모두 &lsquo;
                {member.name}&rsquo; 성도 명의(올해 기부금 영수증 포함)로 바뀌고, 외부 헌금자
                주소록에서는 삭제됩니다. 이미 발급한 영수증 대장 기록은 그대로 보관되며, 변경 내역은
                재정 변경 이력에 남습니다.
              </span>
            </div>
          )}

          {member && (
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                disabled={lockedMonths.length > 0}
                className="mt-0.5"
              />
              같은 사람임을 확인했습니다. &lsquo;{donor.name}&rsquo; → &lsquo;{member.name}&rsquo;로
              합칩니다.
            </label>
          )}

          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed"
          >
            <UserCheck className="w-3.5 h-3.5" />
            성도로 합치기
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
