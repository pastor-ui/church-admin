"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Check, AlertTriangle, Trash2, Users } from "lucide-react";
import {
  formatKRW,
  getOfferingCategoryKind,
  useChurchStore,
} from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import {
  DELETE_REASONS,
  type OfferingMethod,
  type OfferingRecord,
} from "../types";
import { resolveJointMembers } from "../joint-donor";

interface OfferingEditModalProps {
  record: OfferingRecord | null;
  onClose: () => void;
  onUpdated?: () => void;
  onDeleted?: (reason: string) => void;
}

export function OfferingEditModal({
  record,
  onClose,
  onUpdated,
  onDeleted,
}: OfferingEditModalProps) {
  const {
    members,
    externalDonors,
    settings,
    updateOffering,
    softDeleteOffering,
    addExternalDonor,
    guardFinanceDates,
  } = useChurchStore();

  const [date, setDate] = useState("");
  const [donorName, setDonorName] = useState("");
  const [bulletinName, setBulletinName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [method, setMethod] = useState<OfferingMethod>("성전");
  const [amount, setAmount] = useState(0);
  const [memo, setMemo] = useState("");
  const [reportHighlight, setReportHighlight] = useState(false);

  // 2-step safe delete state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (!record) return;
    setDate(record.date);
    setDonorName(record.donorName);
    setBulletinName(record.bulletinName ?? "");
    setCategoryId(record.categoryId);
    setMethod(record.method);
    setAmount(record.amount);
    setMemo(record.memo ?? "");
    setReportHighlight(Boolean(record.reportHighlight));
    setShowDeleteConfirm(false);
    setSelectedReason("");
    setCustomReason("");
  }, [record]);

  const linkedMember = useMemo(
    () =>
      record?.memberId
        ? members.find((m) => m.id === record.memberId) ?? null
        : null,
    [record, members]
  );

  const familyPresets = useMemo(() => {
    if (!linkedMember) return null;
    const spouseLink = linkedMember.familyLinks.find(
      (fl) => fl.relation === "배우자"
    );
    const spouse = spouseLink
      ? members.find((m) => m.id === spouseLink.memberId && m.status !== "소천")
      : null;
    const allLivingFamily = linkedMember.familyLinks
      .map((fl) => members.find((m) => m.id === fl.memberId))
      .filter((m): m is NonNullable<typeof m> => Boolean(m && m.status !== "소천"));

    const coupleLabel = spouse
      ? `${linkedMember.name}·${spouse.name}`
      : null;
    const familyLabel =
      allLivingFamily.length > 0
        ? [linkedMember.name, ...allLivingFamily.map((f) => f.name)].join("·")
        : null;

    return { coupleLabel, familyLabel };
  }, [linkedMember, members]);

  if (!record) return null;

  const finalDeleteReason =
    selectedReason === "직접 입력" ? customReason.trim() : selectedReason;
  const canConfirmDelete = Boolean(finalDeleteReason);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cat = settings.offeringCategories.find((c) => c.id === categoryId);
    const kind = getOfferingCategoryKind(cat);
    const allowZero = kind === "sacred_item";
    if (!allowZero && amount <= 0) return;
    // 결재 완료(확인 잠금)된 달(원래 날짜·바꿀 날짜)이면 외부 헌금자 자동 등록 전에 차단
    if (guardFinanceDates([record.date, date])) return;

    const trimmedDonor = donorName.trim() || record.donorName;
    let nextDonorType = record.donorType;
    let nextMemberId = record.memberId;
    let nextExternalDonorId = record.externalDonorId;
    let nextDonorName = trimmedDonor;
    let nextJointBulletin: string | undefined;

    if (kind === "non_donation") {
      nextDonorType = "anonymous";
      nextMemberId = undefined;
      nextExternalDonorId = undefined;
    } else if (trimmedDonor === "무명") {
      nextDonorType = "anonymous";
      nextMemberId = undefined;
      nextExternalDonorId = undefined;
      nextDonorName = "무명";
    } else if (trimmedDonor !== record.donorName) {
      const matchedMember = members.find(
        (m) => m.name === trimmedDonor && m.status !== "소천"
      );
      const matchedExtWhole = externalDonors.find((d) => d.name === trimmedDonor);
      // `김영희, 홍길동` 등 여러 사람 표기 → 내부 성도 공동명의 (외부 후원자 오인 등록 방지, 4-2.32)
      const joint =
        matchedMember || matchedExtWhole
          ? null
          : resolveJointMembers(trimmedDonor, members);
      if (matchedMember) {
        nextDonorType = "member";
        nextMemberId = matchedMember.id;
        nextExternalDonorId = undefined;
        nextDonorName = matchedMember.name;
      } else if (joint) {
        nextDonorType = "member";
        nextMemberId = joint.primary.id;
        nextExternalDonorId = undefined;
        nextDonorName = joint.primary.name;
        nextJointBulletin =
          joint.bulletinName !== joint.primary.name ? joint.bulletinName : undefined;
      } else {
        const matchedExt = matchedExtWhole;
        if (matchedExt) {
          nextDonorType = "external";
          nextMemberId = undefined;
          nextExternalDonorId = matchedExt.id;
          nextDonorName = matchedExt.name;
        } else {
          const createdExt = addExternalDonor({
            name: trimmedDonor,
            memo: "헌금 수정 시 자동 등록",
          });
          nextDonorType = "external";
          nextMemberId = undefined;
          nextExternalDonorId = createdExt.id;
          nextDonorName = createdExt.name;
        }
      }
    }

    const applied = updateOffering(record.id, {
      date,
      donorType: nextDonorType,
      memberId: nextMemberId,
      externalDonorId: nextExternalDonorId,
      donorName: nextDonorName,
      bulletinName:
        nextDonorType === "anonymous"
          ? undefined
          : nextJointBulletin ?? (bulletinName.trim() || undefined),
      categoryId: cat?.id ?? categoryId,
      categoryName: cat?.name ?? record.categoryName,
      method,
      amount: Math.max(0, amount),
      memo: memo.trim() || undefined,
      reportHighlight,
    });
    if (!applied) return; // 잠긴 달 등으로 차단되면 창을 닫지 않음
    onUpdated?.();
    onClose();
  };

  const handleConfirmDelete = () => {
    if (!canConfirmDelete) return;
    if (guardFinanceDates([record.date])) return;
    softDeleteOffering(record.id, finalDeleteReason);
    onDeleted?.(finalDeleteReason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              헌금 내역 수정
            </h2>
            <p className="text-xs text-slate-500">
              통계·영수증은 대표 헌금자 1인으로 집계되며 주보에는 주보 표기명이
              출력됩니다
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSave}
          className="p-5 space-y-4 overflow-y-auto flex-1"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                헌금 날짜
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                헌금 항목
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
              >
                {settings.offeringCategories
                  .filter((c) => !c.isHidden || c.id === categoryId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.isHidden ? " (숨김)" : ""}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                대표 헌금자 (통계·영수증 귀속 1인)
              </label>
              <input
                type="text"
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                disabled={record.donorType === "anonymous"}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                주보 표기명 (공동명의 · 선택)
              </label>
              <input
                type="text"
                value={bulletinName}
                onChange={(e) => setBulletinName(e.target.value)}
                disabled={record.donorType === "anonymous"}
                placeholder={donorName || "비워두면 대표 헌금자 표시"}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
              />
              {familyPresets && (familyPresets.coupleLabel || familyPresets.familyLabel) && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {familyPresets.coupleLabel && (
                    <button
                      type="button"
                      onClick={() => setBulletinName(familyPresets.coupleLabel!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 border border-teal-200 text-[13px] font-semibold text-teal-800"
                    >
                      <Users className="w-3 h-3" />+ 부부 ({familyPresets.coupleLabel})
                    </button>
                  )}
                  {familyPresets.familyLabel &&
                    familyPresets.familyLabel !== familyPresets.coupleLabel && (
                      <button
                        type="button"
                        onClick={() =>
                          setBulletinName(familyPresets.familyLabel!)
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[13px] font-semibold text-sky-800"
                      >
                        <Users className="w-3 h-3" />+ 가족
                      </button>
                    )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                입금 방식
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["성전", "계좌"] as OfferingMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                      method === m
                        ? "bg-teal-50 border-teal-400 text-teal-900"
                        : "bg-white border-slate-300 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                금액
              </label>
              <KoreanAmountInput
                value={amount}
                onChange={setAmount}
                placeholder="예: 5만, 100,000"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              비고 (메모)
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="감사 제목 또는 메모"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={reportHighlight}
              onChange={(e) => setReportHighlight(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            결산 보고서 특이사항으로 표시
          </label>

          {/* 2단계 안전 삭제 확인 영역 */}
          {showDeleteConfirm && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-950 space-y-1">
                  <p className="font-bold">
                    아래 헌금 내역을 정말 삭제하시겠습니까? (휴지통으로 이동)
                  </p>
                  <p className="font-semibold text-rose-800 bg-white/90 px-2.5 py-1.5 rounded-lg border border-rose-200">
                    {record.bulletinName
                      ? `${record.donorName} (${record.bulletinName})`
                      : record.donorName}{" "}
                    · {record.categoryName} · {formatKRW(record.amount)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-bold text-rose-900">
                  삭제 사유를 선택(또는 입력)해야 최종 삭제가 가능합니다:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DELETE_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedReason(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        selectedReason === r
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-white text-slate-700 border-rose-200 hover:bg-rose-50"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                {selectedReason === "직접 입력" && (
                  <input
                    type="text"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="삭제 사유를 구체적으로 입력해 주세요..."
                    className="w-full rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-600"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={!canConfirmDelete}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:bg-rose-200 disabled:text-rose-400"
                >
                  최종 삭제 (휴지통 이동)
                </button>
              </div>
            </div>
          )}

          {/* Footer: 왼쪽 하단 구석 차분한 삭제 버튼 / 오른쪽 저장 버튼 */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-300">
            <button
              type="button"
              onClick={() => setShowDeleteConfirm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                닫기
              </button>
              <button
                type="submit"
                disabled={
                  getOfferingCategoryKind(
                    settings.offeringCategories.find((c) => c.id === categoryId)
                  ) !== "sacred_item" && amount <= 0
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold disabled:bg-slate-200 disabled:text-slate-400 shadow-sm"
              >
                <Check className="w-4 h-4" />
                수정 저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
