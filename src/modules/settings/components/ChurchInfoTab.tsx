"use client";

import React, { useEffect, useState } from "react";
import {
  BookUser,
  Building2,
  Cake,
  Check,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE, getRegistryName } from "../types";
import { useLabelText } from "@/modules/settings/use-church-labels";

export function ChurchInfoTab() {
  const tx = useLabelText();
  const { settings, updateSettings, access } = useChurchStore();

  const [officialName, setOfficialName] = useState(settings.officialName);
  const [shortName, setShortName] = useState(settings.shortName);
  const [registryName, setRegistryName] = useState(settings.registryName ?? "");
  const [registrationNumber, setRegistrationNumber] = useState(
    settings.registrationNumber
  );
  const [representativeName, setRepresentativeName] = useState(
    settings.representativeName
  );
  const [representativeTitle, setRepresentativeTitle] = useState(
    settings.representativeTitle
  );
  const [address, setAddress] = useState(settings.address);
  const [legalBasis, setLegalBasis] = useState(settings.legalBasis);
  const [donationCode, setDonationCode] = useState(settings.donationCode);
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState(
    settings.fiscalYearStartMonth
  );
  const [birthdayMessageTemplate, setBirthdayMessageTemplate] = useState(
    settings.birthdayMessageTemplate || DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setOfficialName(settings.officialName);
    setShortName(settings.shortName);
    setRegistryName(settings.registryName ?? "");
    setRegistrationNumber(settings.registrationNumber);
    setRepresentativeName(settings.representativeName);
    setRepresentativeTitle(settings.representativeTitle);
    setAddress(settings.address);
    setLegalBasis(settings.legalBasis);
    setDonationCode(settings.donationCode);
    setFiscalYearStartMonth(settings.fiscalYearStartMonth);
    setBirthdayMessageTemplate(
      settings.birthdayMessageTemplate || DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE
    );
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      officialName: officialName.trim() || settings.officialName,
      shortName: shortName.trim() || settings.shortName,
      registryName: registryName.trim(),
      registrationNumber: registrationNumber.trim(),
      representativeName: representativeName.trim(),
      representativeTitle: representativeTitle.trim() || "목사",
      address: address.trim(),
      legalBasis: legalBasis.trim(),
      donationCode: donationCode.trim() || "41",
      fiscalYearStartMonth,
      birthdayMessageTemplate:
        birthdayMessageTemplate.trim() || DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const viewerPastoralAccess = settings.viewerPastoralAccess === true;
  const registryPreview = getRegistryName({
    shortName: shortName.trim() || settings.shortName,
    registryName,
  });

  const previewBirthdayMessage = (
    birthdayMessageTemplate.trim() || DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE
  )
    .replaceAll("{이름}", "김민수")
    .replaceAll("{직분}", "안수집사")
    .replaceAll("{교회명}", shortName.trim() || settings.shortName);

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-300">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              교회 기본 · 법정 정보
            </h2>
            <p className="text-xs text-slate-500">
              향후 기부금 영수증(종교단체 코드 41)과 재정 보고서에 자동
              반영됩니다
            </p>
          </div>
        </div>

        <button
          type="submit"
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm ${
            saved
              ? "bg-emerald-600 text-white"
              : "bg-teal-700 text-white hover:bg-teal-800"
          }`}
        >
          {saved ? (
            <>
              <Check className="w-4 h-4" />
              저장 완료
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              변경 사항 저장
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            단체명 (기부금 영수증용 공식 명칭)
          </label>
          <input
            type="text"
            value={officialName}
            onChange={(e) => setOfficialName(e.target.value)}
            placeholder="예: 대한예수교장로회 우리교회"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            짧은 이름 (앱 상단·사이드바 표시)
          </label>
          <input
            type="text"
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            placeholder="예: 우리교회"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div className="md:col-span-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
            <BookUser className="w-3.5 h-3.5 text-teal-700" />
            교적부 명칭 (전교인 명단 · 비상연락망 · 교적 카드 인쇄물 제목)
          </label>
          <input
            type="text"
            value={registryName}
            onChange={(e) => setRegistryName(e.target.value)}
            placeholder={`${shortName.trim() || settings.shortName} 교적부`}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
          <p className="text-xs text-slate-500 mt-1.5">
            공식 단체명(영수증용)과 별도로 관리됩니다. 비워 두면{" "}
            <strong>짧은 이름 + 교적부</strong>로 자동 표기 · 현재 표기:{" "}
            <strong className="text-teal-800">{registryPreview}</strong>
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            고유번호 (사업자등록번호)
          </label>
          <input
            type="text"
            value={registrationNumber}
            onChange={(e) => setRegistrationNumber(e.target.value)}
            placeholder="000-82-00000"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              대표자명
            </label>
            <input
              type="text"
              value={representativeName}
              onChange={(e) => setRepresentativeName(e.target.value)}
              placeholder="홍길동"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              대표자 직함
            </label>
            <input
              type="text"
              value={representativeTitle}
              onChange={(e) => setRepresentativeTitle(e.target.value)}
              placeholder="목사"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            교회 소재지 (주소)
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="예: 서울특별시 ○○구 ○○로 00"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            기부금단체 근거법령
          </label>
          <input
            type="text"
            value={legalBasis}
            onChange={(e) => setLegalBasis(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            기부금 코드 (종교단체 기본값 41)
          </label>
          <input
            type="text"
            value={donationCode}
            onChange={(e) => setDonationCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            회계연도 시작 월
          </label>
          <select
            value={fiscalYearStartMonth}
            onChange={(e) => setFiscalYearStartMonth(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m}월
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 열람 전용 권한 공개 범위 (담임목사만 변경 · 즉시 저장) */}
      <div className="pt-5 border-t border-slate-300">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              {viewerPastoralAccess ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                열람 전용 권한의 목회 노트 · 심방 기록 공개
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {tx("당회·장로(열람 전용) 계정에 성도별 목회 노트, 심방 기록, 목장 리더 보고를 보여 줄지 정합니다. 기본값은")}{" "}
                <strong>비공개</strong>이며, 변경 즉시 저장되어 모든 기기에
                반영됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={viewerPastoralAccess}
            aria-label="열람 전용 권한의 목회 노트 · 심방 기록 공개"
            disabled={!access.isAdmin}
            onClick={() =>
              updateSettings({ viewerPastoralAccess: !viewerPastoralAccess })
            }
            className={`relative inline-flex items-center shrink-0 h-7 w-[52px] rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              viewerPastoralAccess ? "bg-sky-600" : "bg-slate-300"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                viewerPastoralAccess ? "translate-x-[27px]" : "translate-x-[4px]"
              }`}
            />
          </button>
        </div>
        <p className="text-[12px] text-slate-400 mt-1.5 px-1">
          현재: {viewerPastoralAccess ? "공개" : "비공개"}
          {!access.isAdmin && " · 담임목사만 변경할 수 있습니다"}
        </p>
      </div>

      {/* 생일 축하 기본 문구 템플릿 (대시보드 원클릭 문자 · 카톡 복사 연동) */}
      <div className="pt-5 border-t border-slate-300 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Cake className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                생일 축하 기본 문구 템플릿
              </h3>
              <p className="text-xs text-slate-500">
                대시보드 생일자 <strong>문자 보내기</strong> ·{" "}
                <strong>카톡 복사</strong>에 자동 적용됩니다.{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 text-rose-700 font-bold">
                  {"{이름}"}
                </code>{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 text-rose-700 font-bold">
                  {"{직분}"}
                </code>{" "}
                입력 시 성도 정보로 자동 치환됩니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setBirthdayMessageTemplate(DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE)
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            기본 문구 복원
          </button>
        </div>

        <textarea
          rows={3}
          value={birthdayMessageTemplate}
          onChange={(e) => setBirthdayMessageTemplate(e.target.value)}
          placeholder={DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
        />

        <div className="rounded-xl bg-rose-50/60 border border-rose-200 px-3.5 py-2.5 text-xs text-slate-700">
          <span className="font-bold text-rose-800 mr-1.5">치환 미리보기:</span>
          <span>{previewBirthdayMessage}</span>
        </div>
      </div>
    </form>
  );
}
