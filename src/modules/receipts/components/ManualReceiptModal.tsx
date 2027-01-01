"use client";

import React, { useMemo, useState } from "react";
import { X, FilePlus2, Search, UserRound } from "lucide-react";
import { formatKRW, getTodayISO, useChurchStore } from "@/lib/mock-store";
import { KoreanAmountInput } from "@/components/KoreanAmountInput";
import { ResidentIdField } from "@/modules/members/components/ResidentIdField";
import { getMemberStatusLabel } from "@/modules/members/types";
import {
  isValidResidentIdInput,
  normalizeResidentId,
} from "@/modules/members/resident-id";
import {
  DEFAULT_DONATION_TYPE,
  RECEIPT_DONATION_TYPE_OPTIONS,
  donationTypeCode,
} from "../receipt-content";
import {
  contributionFormLabel,
  type DonationReceiptIssuance,
  type ReceiptContributionForm,
} from "../types";
import { nextSerialNumber } from "../serial-number";
import { useSerialDraft } from "../use-serial-draft";
import { SerialNumberField } from "./SerialNumberField";
import { formatMemberRole } from "@/modules/members/roles";

interface ManualReceiptModalProps {
  isOpen: boolean;
  defaultYear: number;
  yearOptions: number[];
  onClose: () => void;
  onCreated: (record: DonationReceiptIssuance) => void;
}

type LinkedDonor = {
  key: string;
  donorType: "member" | "external";
  memberId?: string;
  externalDonorId?: string;
  name: string;
  address: string;
  residentId: string;
  email: string;
  sub: string;
};

/**
 * 수기 영수증 1장 작성 (헌금 장부에 기록이 없는 헌물 기부·누락분 보정·1회성 외부 기부 등)
 *  - 교회 헌금 장부(offerings)·통장 잔액에는 합산되지 않음
 *  - 발급대장(receiptIssuances)에 [수기] 구분·정식 일련번호로 저장
 */
export function ManualReceiptModal({
  isOpen,
  defaultYear,
  yearOptions,
  onClose,
  onCreated,
}: ManualReceiptModalProps) {
  const {
    members,
    externalDonors,
    settings,
    receiptIssuances,
    createManualReceipt,
  } = useChurchStore();
  // 일련번호: 발급 연도의 마지막 번호 + 1을 자동으로 채우고 뒤 숫자만 고칠 수 있음
  const serialDraft = useSerialDraft(
    nextSerialNumber(receiptIssuances),
    "manual-receipt",
    receiptIssuances
  );

  // 부모가 열 때만 렌더링(조건부 마운트) → 열 때마다 새 입력 상태로 시작
  // 기부기간 기본값: 귀속 연도 1월 1일 ~ 12월 31일 (올해분은 오늘까지)
  const defaultEndOf = (y: number) => {
    const today = getTodayISO();
    return today.startsWith(`${y}-`) ? today : `${y}-12-31`;
  };
  const [year, setYear] = useState(defaultYear);
  const [lookup, setLookup] = useState("");
  const [linked, setLinked] = useState<LinkedDonor | null>(null);
  const [donorName, setDonorName] = useState("");
  const [residentId, setResidentId] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [form, setForm] = useState<ReceiptContributionForm>("현금");
  const [donationType, setDonationType] = useState(DEFAULT_DONATION_TYPE);
  const [periodStart, setPeriodStart] = useState(`${defaultYear}-01-01`);
  const [periodEnd, setPeriodEnd] = useState(() => defaultEndOf(defaultYear));
  const [amount, setAmount] = useState(0);
  const [itemDescription, setItemDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const candidates = useMemo<LinkedDonor[]>(() => {
    const q = lookup.trim();
    if (!q) return [];
    const list: LinkedDonor[] = [];
    for (const m of members) {
      if (!m.name.includes(q)) continue;
      list.push({
        key: `member:${m.id}`,
        donorType: "member",
        memberId: m.id,
        name: m.name,
        address: m.address ?? "",
        residentId: m.residentId ?? "",
        email: m.email ?? "",
        sub: `교적 · ${getMemberStatusLabel(m.status)}${m.role ? ` · ${formatMemberRole(m)}` : ""}`,
      });
    }
    for (const d of externalDonors) {
      if (!d.name.includes(q)) continue;
      list.push({
        key: `external:${d.id}`,
        donorType: "external",
        externalDonorId: d.id,
        name: d.name,
        address: d.address ?? "",
        residentId: d.residentId ?? "",
        email: d.email ?? "",
        sub: `외부 주소록${d.memo ? ` · ${d.memo}` : ""}`,
      });
    }
    return list.slice(0, 8);
  }, [lookup, members, externalDonors]);

  if (!isOpen) return null;

  const pickDonor = (d: LinkedDonor) => {
    setLinked(d);
    setDonorName(d.name);
    setAddress(d.address);
    setResidentId(normalizeResidentId(d.residentId) ?? "");
    setEmail(d.email);
    setLookup("");
    setFormKey((k) => k + 1);
  };

  const changeYear = (y: number) => {
    setYear(y);
    setPeriodStart(`${y}-01-01`);
    setPeriodEnd(defaultEndOf(y));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = donorName.trim();
    if (!name) return setError("기부자 성명을 입력해 주세요.");
    if (residentId.trim() && !isValidResidentIdInput(residentId))
      return setError("주민등록번호는 숫자 13자리를 모두 입력하거나 비워 두세요.");
    if (!(amount > 0)) return setError("금액을 입력해 주세요. (헌물은 평가액)");
    if (!periodStart || !periodEnd || periodStart > periodEnd)
      return setError("기부기간(시작일~종료일)을 확인해 주세요.");
    if (!periodStart.startsWith(`${year}-`) || !periodEnd.startsWith(`${year}-`))
      return setError(`기부기간은 귀속 연도(${year}년) 안의 날짜여야 합니다.`);
    if (!itemDescription.trim())
      return setError("품목·적요(사유)를 적어 주세요.");
    if (
      !window.confirm(
        `${year}년 귀속 수기 영수증을 발급할까요?\n일련번호 ${serialDraft.serialNumber}\n${name} · ${formatKRW(amount)} (${form})${
          serialDraft.conflict
            ? `\n\n⚠ ${serialDraft.serialNumber}은 이미 다른 발급 기록에 사용된 번호입니다.`
            : ""
        }\n\n헌금 장부·통장 잔액에는 합산되지 않고 발급대장에만 [수기]로 보관됩니다.`
      )
    )
      return;

    const record = createManualReceipt({
      year,
      donorType: linked?.donorType ?? "external",
      memberId: linked?.memberId,
      externalDonorId: linked?.externalDonorId,
      linkedDonorKey: linked?.key,
      emailedTo: email.trim() || undefined,
      serialNumber: serialDraft.serialNumber,
      finalContent: {
        donorName: name,
        residentId: normalizeResidentId(residentId),
        address: address.trim(),
        donationType,
        periodStart,
        periodEnd,
        amount,
        contributionForm: form,
        itemDescription: itemDescription.trim(),
        note: "",
      },
    });
    if (!record) {
      setError("수기 영수증은 담임목사·재정 담당자만 발급할 수 있습니다.");
      return;
    }
    onCreated(record);
  };

  const inputCls =
    "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20";

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/55 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-300 overflow-hidden max-h-[94vh] flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-slate-300 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                수기 영수증 작성
              </h2>
              <p className="text-xs text-slate-500">
                헌물 기부 · 누락분 보정 · 1회성 외부 기부 — 헌금 장부·통장
                잔액에는 합산되지 않습니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4" key={formKey}>
          {/* 교적/외부 주소록에서 불러오기 */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-500" />
              교적/외부 주소록에서 불러오기
            </p>
            <input
              type="text"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              placeholder="이름 검색 → 고르면 이름·주소·주민번호 자동 채움"
              className={inputCls}
            />
            {candidates.length > 0 && (
              <ul className="rounded-xl border border-slate-300 bg-white divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {candidates.map((c) => (
                  <li key={c.key}>
                    <button
                      type="button"
                      onClick={() => pickDonor(c)}
                      className="w-full px-3 py-2 text-left hover:bg-teal-50 flex items-center justify-between gap-2"
                    >
                      <span className="text-sm font-bold text-slate-900">
                        {c.name}
                      </span>
                      <span className="text-[12px] text-slate-500 truncate">
                        {c.sub}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {linked && (
              <p className="text-[12px] text-teal-800 flex items-center gap-1">
                <UserRound className="w-3.5 h-3.5" />
                {linked.donorType === "member" ? "교적" : "외부 주소록"}의{" "}
                <strong>{linked.name}</strong>에서 불러왔습니다
                <button
                  type="button"
                  onClick={() => setLinked(null)}
                  className="ml-1 underline text-slate-500"
                >
                  연결 해제
                </button>
              </p>
            )}
          </div>

          <SerialNumberField
            year={serialDraft.year}
            seqInput={serialDraft.seqInput}
            onSeqInputChange={serialDraft.setSeqInput}
            serialNumber={serialDraft.serialNumber}
            onReset={serialDraft.changed ? serialDraft.reset : undefined}
            conflict={serialDraft.conflict}
            hint="앞 4자리는 발급 연도로 자동 지정되고, 올해 마지막 번호 다음 번호가 미리 채워집니다."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">귀속 연도</span>
              <select
                value={year}
                onChange={(e) => changeYear(Number(e.target.value))}
                className={`${inputCls} bg-white`}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}년 귀속
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">
                기부자 성명 <span className="text-rose-600">*</span>
              </span>
              <input
                type="text"
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          <div className="text-xs font-bold text-slate-700 space-y-1">
            <span className="block">주민등록번호</span>
            <ResidentIdField value={residentId} onChange={setResidentId} size="sm" />
          </div>

          <label className="block text-xs font-bold text-slate-700 space-y-1">
            <span className="block">주소</span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={inputCls}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">기부 형태</span>
              <div className="inline-flex p-0.5 rounded-xl bg-slate-100">
                {(["현금", "현물"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setForm(f)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-bold ${
                      form === f
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500"
                    }`}
                  >
                    {contributionFormLabel(f)}
                  </button>
                ))}
              </div>
            </div>
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">기부유형</span>
              <select
                value={donationType}
                onChange={(e) => setDonationType(e.target.value)}
                className={`${inputCls} bg-white`}
              >
                {RECEIPT_DONATION_TYPE_OPTIONS.map((o) => (
                  <option key={o.label} value={o.label}>
                    {o.label} (코드 {donationTypeCode(o.label, settings.donationCode)})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">기부기간 시작</span>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </label>
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">기부기간 종료</span>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">
                금액 <span className="text-rose-600">*</span>
                {form === "현물" && (
                  <span className="font-normal text-slate-500"> (헌물 평가액)</span>
                )}
              </span>
              <KoreanAmountInput value={amount} onChange={setAmount} compactHint />
            </div>
            <label className="text-xs font-bold text-slate-700 space-y-1">
              <span className="block">영수증 받을 이메일 (선택)</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          <label className="block text-xs font-bold text-slate-700 space-y-1">
            <span className="block">
              품목·적요(사유) <span className="text-rose-600">*</span>
            </span>
            <input
              type="text"
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              placeholder="예: 성찬기 1세트 기증 / 11월 누락 감사헌금 보정"
              className={inputCls}
            />
          </label>

          {error && (
            <p className="text-xs font-semibold text-rose-600">{error}</p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <p className="text-[12px] text-slate-500">
            발급하면 정식 일련번호가 붙어 발급대장에 [수기]로 저장되고, 바로
            인쇄 화면이 열립니다.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold"
            >
              수기 영수증 발급
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
