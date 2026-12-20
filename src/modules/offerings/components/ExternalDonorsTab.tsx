"use client";

import { PhoneInput } from "@/components/PhoneInput";
import React, { useMemo, useState } from "react";
import {
  UserPlus,
  Trash2,
  Pencil,
  Check,
  X,
  Phone,
  Mail,
  MapPin,
  ReceiptText,
  IdCard,
  UserCheck,
  Users,
  Link2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { formatKRW, useChurchStore } from "@/lib/mock-store";
import {
  EXTERNAL_DONOR_RELATIONS,
  type ExternalDonor,
  type ExternalDonorRelation,
} from "../types";
import {
  THIS_YEAR_DELETE_BLOCK_MESSAGE,
  buildExternalDonorStats,
  externalDonorLinkLabel,
} from "../external-donor";
import { MemberSearchPicker } from "./MemberSearchPicker";
import { MergeExternalDonorModal } from "./MergeExternalDonorModal";
import { useAuth } from "@/modules/auth/AuthProvider";
import { canManageDonationReceipts } from "@/modules/auth/permissions";
import { ResidentIdField } from "@/modules/members/components/ResidentIdField";
import {
  isValidResidentIdInput,
  maskResidentId,
  normalizeResidentId,
} from "@/modules/members/resident-id";

export function ExternalDonorsTab() {
  const {
    externalDonors,
    offerings,
    members,
    cellGroups,
    addExternalDonor,
    updateExternalDonor,
    deleteExternalDonor,
  } = useChurchStore();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalDonor | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [memo, setMemo] = useState("");
  const [residentId, setResidentId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  // 연결된 성도 가족 (참고용 · 영수증은 외부 헌금자 본인 명의 분리 유지, 4-2.38)
  const [linkedMemberId, setLinkedMemberId] = useState<string | undefined>(undefined);
  const [linkedRelation, setLinkedRelation] = useState<ExternalDonorRelation>("자녀");
  const [mergeTarget, setMergeTarget] = useState<ExternalDonor | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  // 주민등록번호는 담임목사·재정 담당자만 조회·수정 (열람 전용·목장 리더 차단)
  const { effectiveRoles } = useAuth();
  const canHandleResidentId = canManageDonationReceipts(effectiveRoles);

  const currentYear = new Date().getFullYear();
  // 외부 헌금자 쓰기(추가·수정·삭제·합치기)는 담임목사·재정 담당자만 (열람 전용은 보기만)
  const canEditDonors = canHandleResidentId;

  // 영수증 집계와 같은 기준(externalDonorId → 이름·바꾸기 전 이름)으로 올해·전체 누계
  const donorTotals = useMemo(
    () => buildExternalDonorStats(offerings, externalDonors, currentYear),
    [offerings, externalDonors, currentYear]
  );
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const openAdd = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setMemo("");
    setResidentId("");
    setLinkedMemberId(undefined);
    setLinkedRelation("자녀");
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditing(null);
    setFormError(null);
  };

  // 연필(✏) → 해당 카드 안쪽이 바로 수정 폼으로 전환 (위쪽 추가 폼은 닫음, 4-2.32)
  const openEdit = (d: ExternalDonor) => {
    setEditing(d);
    setName(d.name);
    setPhone(d.phone || "");
    setEmail(d.email || "");
    setAddress(d.address || "");
    setMemo(d.memo || "");
    setResidentId(d.residentId || "");
    setLinkedMemberId(d.linkedMemberId && memberById.has(d.linkedMemberId) ? d.linkedMemberId : undefined);
    setLinkedRelation(d.linkedRelation ?? "자녀");
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (
      canHandleResidentId &&
      residentId.trim() !== "" &&
      !isValidResidentIdInput(residentId)
    ) {
      setFormError("주민등록번호는 숫자 13자리를 모두 입력하거나 비워 두세요.");
      return;
    }
    setFormError(null);
    // 권한이 없으면 주민등록번호는 건드리지 않음
    const identityPatch = canHandleResidentId
      ? { residentId: normalizeResidentId(residentId) }
      : {};
    // 성도 가족 연결 (선택) — 성도를 고르지 않으면 관계도 함께 비움
    const linkPatch: Pick<ExternalDonor, "linkedMemberId" | "linkedRelation" | "linkedExternalFamilyId"> =
      linkedMemberId
        ? {
            linkedMemberId,
            linkedRelation,
            linkedExternalFamilyId:
              editing && editing.linkedMemberId === linkedMemberId
                ? editing.linkedExternalFamilyId
                : undefined,
          }
        : { linkedMemberId: undefined, linkedRelation: undefined, linkedExternalFamilyId: undefined };
    if (editing) {
      const oldName = editing.name.trim();
      const res = updateExternalDonor(editing.id, {
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        memo: memo.trim() || undefined,
        ...identityPatch,
        ...linkPatch,
      });
      if (oldName !== name.trim()) {
        setNotice({
          ok: true,
          message: `이름을 '${name.trim()}'(으)로 바꿨습니다. 연결된 헌금 기록 ${res.renamedCount}건의 표기도 함께 바꿨습니다.${
            res.lockedKept > 0
              ? ` 확인 잠금된 달의 ${res.lockedKept}건은 기존 표기를 유지하지만 기부금 영수증에서는 같은 분으로 이어집니다.`
              : ""
          }`,
        });
      }
    } else {
      addExternalDonor({
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        memo: memo.trim() || undefined,
        ...identityPatch,
        ...(linkedMemberId ? { linkedMemberId, linkedRelation } : {}),
      });
    }
    closeForm();
  };

  // 등록·수정 공용 입력 칸 (inline = 카드 안쪽 수정 폼)
  const renderFormFields = (inline: boolean) => (
    <>
      <div
        className={`grid grid-cols-1 gap-2.5 ${
          inline ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4 gap-3"
        }`}
      >
        <label className="block">
          {inline && (
            <span className="block text-[12px] font-semibold text-slate-500 mb-1">이름 *</span>
          )}
          <input
            type="text"
            required
            autoFocus={inline}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="이름 *"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          {inline && (
            <span className="block text-[12px] font-semibold text-slate-500 mb-1">연락처</span>
          )}
          <PhoneInput
            value={phone}
            onValueChange={setPhone}
            placeholder="연락처 (숫자만 입력)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          {inline && (
            <span className="block text-[12px] font-semibold text-slate-500 mb-1">이메일</span>
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="이메일 (영수증 발송용)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          {inline && (
            <span className="block text-[12px] font-semibold text-slate-500 mb-1">주소</span>
          )}
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="주소"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
      </div>
      {canHandleResidentId && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 space-y-1.5">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <IdCard className="w-3.5 h-3.5 text-slate-500" />
            주민등록번호 (기부금 영수증용 · 선택)
          </p>
          <div className="max-w-sm">
            <ResidentIdField
              key={editing?.id ?? "new"}
              value={residentId}
              onChange={setResidentId}
              size="sm"
            />
          </div>
          <p className="text-[12px] text-slate-500">
            화면에는 뒷자리가 가려지고, 기부금 영수증 인쇄·홈택스 CSV에서만
            전체 번호가 쓰입니다. 담임목사·재정 담당자만 보고 고칠 수
            있습니다.
          </p>
        </div>
      )}
      <div className="rounded-xl bg-violet-50/40 border border-violet-200/70 px-3.5 py-3 space-y-2">
        <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-violet-500" />
          연결된 성도 가족 (선택)
        </p>
        <div className={`grid grid-cols-1 gap-2 ${inline ? "" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`}>
          <MemberSearchPicker
            members={members}
            cellGroups={cellGroups}
            value={linkedMemberId}
            onChange={setLinkedMemberId}
            placeholder="우리 교회 성도 검색 선택 (이름·초성)"
          />
          <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="관계">
            <span className="text-[12px] font-semibold text-slate-500 mr-1">관계</span>
            {EXTERNAL_DONOR_RELATIONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={linkedRelation === r}
                onClick={() => setLinkedRelation(r)}
                disabled={!linkedMemberId}
                className={`px-2.5 py-1 rounded-lg border text-[12px] font-semibold disabled:opacity-40 ${
                  linkedRelation === r
                    ? "bg-violet-100 border-violet-300 text-violet-800"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[12px] text-slate-500 leading-relaxed">
          {linkedMemberId && memberById.get(linkedMemberId)
            ? `목록에 '${externalDonorLinkLabel(memberById.get(linkedMemberId)!.name, linkedRelation)}' 배지가 표시되고, 그 성도의 가계도에 참고로 연동됩니다. `
            : "가족 관계 파악용 참고 정보입니다. "}
          헌금 합산·기부금 영수증은 성도와 합치지 않고 이 외부 헌금자 본인 명의로 따로 유지됩니다.
        </p>
      </div>
      <label className="block">
        {inline && (
          <span className="block text-[12px] font-semibold text-slate-500 mb-1">메모 / 관계</span>
        )}
        <input
          type="text"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="관계 및 후원 메모 (예: 타교회 장로, 라면사역 후원)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </label>
      {formError && (
        <p className="text-xs font-semibold text-rose-600">{formError}</p>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            외부 헌금자 주소록 (방문자 · 후원자)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            교적부(성도 명단)를 오염시키지 않고 외부 후원자 정보와 연간 헌금
            누계·기부금 영수증 연락처를 별도 관리합니다
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-2xs"
        >
          <UserPlus className="w-4 h-4" />
          외부 헌금자 추가
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold leading-relaxed flex items-start gap-2 ${
            notice.ok
              ? "border-teal-200 bg-teal-50 text-teal-900"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {notice.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="안내 닫기"
            className="p-0.5 rounded text-current opacity-60 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 새 외부 헌금자 등록 패널 (수정은 각 카드 안쪽에서) */}
      {isFormOpen && !editing && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-teal-200 shadow-sm p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">새 외부 헌금자 등록</h3>
            <button
              type="button"
              onClick={closeForm}
              className="p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {renderFormFields(false)}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Check className="w-4 h-4" />
              저장
            </button>
          </div>
        </form>
      )}

      {/* Directory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {externalDonors.map((donor) => {
          const stat = donorTotals[donor.id] ?? {
            yearSum: 0,
            yearCount: 0,
            totalSum: 0,
            totalCount: 0,
          };
          const linkedMember = donor.linkedMemberId
            ? memberById.get(donor.linkedMemberId)
            : undefined;
          const deleteBlocked = stat.yearCount > 0;
          if (isFormOpen && editing?.id === donor.id) {
            return (
              <form
                key={donor.id}
                onSubmit={handleSave}
                className="bg-white rounded-2xl border-2 border-teal-300 shadow-sm p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Pencil className="w-3.5 h-3.5 text-teal-700" />
                    외부 헌금자 정보 수정
                  </h3>
                  <span className="text-[12px] text-slate-400 tabular-nums">
                    {currentYear}년 {stat.yearCount}건
                  </span>
                </div>
                {renderFormFields(true)}
                {name.trim() && name.trim() !== donor.name.trim() && (
                  <p className="text-[12px] text-slate-500 leading-relaxed">
                    이름은 올해 헌금 여부와 관계없이 언제든 바꿀 수 있습니다. 이 분의 기존 외부 헌금
                    기록 표기도 함께 바뀌고(확인 잠금된 달은 그대로), 기부금 영수증은 새 이름으로
                    이어집니다.
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    취소
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                  >
                    <Check className="w-3.5 h-3.5" />
                    저장
                  </button>
                </div>
              </form>
            );
          }
          return (
            <div
              key={donor.id}
              className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-base font-bold text-slate-900">
                      {donor.name}
                    </h3>
                    <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      외부 헌금자
                    </span>
                    {linkedMember && (
                      <span
                        title="가족 관계 참고용 연결 · 헌금·영수증은 외부 헌금자 본인 명의로 분리 유지"
                        className="inline-flex items-center gap-1 text-[12px] font-semibold px-2 py-0.5 rounded-full bg-violet-50/70 text-violet-700 border border-violet-200/80"
                      >
                        <Link2 className="w-3 h-3" />
                        {externalDonorLinkLabel(linkedMember.name, donor.linkedRelation)}
                      </span>
                    )}
                  </div>
                  {donor.memo && (
                    <p className="text-xs text-slate-500 mt-1">{donor.memo}</p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canEditDonors && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotice(null);
                        setMergeTarget(donor);
                      }}
                      title="이 분이 우리 교회 성도라면 헌금 기록을 성도 명의로 옮기고 주소록을 정리합니다"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] font-bold text-teal-700 border border-teal-200 bg-teal-50/60 hover:bg-teal-100"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      성도로 합치기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(donor)}
                    title="이 카드에서 바로 수정"
                    aria-label={`${donor.name} 정보 수정`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {/* 올해 헌금 기록이 있으면 삭제 비활성 (클릭·마우스 올림 시 안내, 이름 수정은 항상 가능) */}
                  <button
                    type="button"
                    aria-disabled={deleteBlocked}
                    title={deleteBlocked ? THIS_YEAR_DELETE_BLOCK_MESSAGE : "주소록에서 삭제"}
                    aria-label={
                      deleteBlocked
                        ? `${donor.name} 삭제 불가: ${THIS_YEAR_DELETE_BLOCK_MESSAGE}`
                        : `${donor.name} 주소록에서 삭제`
                    }
                    onClick={() => {
                      if (deleteBlocked) {
                        setNotice({
                          ok: false,
                          message: `'${donor.name}'님: ${THIS_YEAR_DELETE_BLOCK_MESSAGE}`,
                        });
                        return;
                      }
                      if (
                        window.confirm(
                          `'${donor.name}'님을 외부 헌금자 주소록에서 삭제할까요?`
                        )
                      ) {
                        const res = deleteExternalDonor(donor.id);
                        setNotice(res);
                      }
                    }}
                    className={`p-1.5 rounded-lg ${
                      deleteBlocked
                        ? "text-slate-300 cursor-not-allowed"
                        : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{donor.phone || "연락처 미등록"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{donor.email || "이메일 미등록"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{donor.address || "주소 미등록"}</span>
                </div>
                {canHandleResidentId && (
                  <div className="flex items-center gap-2">
                    <IdCard className="w-3.5 h-3.5 text-slate-400" />
                    <span className="tabular-nums">
                      {donor.residentId
                        ? maskResidentId(donor.residentId)
                        : "주민등록번호 미등록"}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-300 flex items-center justify-between">
                <div>
                  <p className="text-[13px] text-slate-400">
                    {currentYear}년 누적 헌금 ({stat.yearCount}건)
                  </p>
                  <p className="text-base font-extrabold text-teal-700 tabular-nums">
                    {formatKRW(stat.yearSum)}
                  </p>
                  {stat.totalCount > stat.yearCount && (
                    <p className="text-[12px] text-slate-400 tabular-nums">
                      전체 {stat.totalCount}건 · {formatKRW(stat.totalSum)}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 text-slate-500">
                  <ReceiptText className="w-3.5 h-3.5" />
                  기부금 영수증 연계 대상
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {mergeTarget && (
        <MergeExternalDonorModal
          donor={mergeTarget}
          onClose={() => setMergeTarget(null)}
          onDone={(message) => {
            setMergeTarget(null);
            setNotice({ ok: true, message });
          }}
        />
      )}
    </div>
  );
}
