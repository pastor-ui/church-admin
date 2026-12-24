"use client";

import React, { useEffect, useState } from "react";
import { Gowun_Batang } from "next/font/google";
import { Download, Loader2, Printer, X } from "lucide-react";
import { DateTextField } from "@/components/DateTextField";
import { PrintPortal, usePrintRequest } from "@/components/PrintPortal";
import { kstTodayISO } from "@/lib/church-week";
import { isCompleteDate } from "@/lib/date-input";
import { useChurchStore } from "@/lib/mock-store";
import { useCloseOnBack } from "@/lib/use-close-on-back";
import { useEscapeKey } from "@/lib/use-escape-key";
import {
  downloadBlobAsFile,
  formatPastorLine,
  generateBibleCertificate,
  type CertificateScope,
} from "../certificate-generator";

// 한글은 글자 묶음별로 나뉘어 있어, 인증서에 쓰는 글자가 든 묶음만 내려받습니다
const certificateFont = Gowun_Batang({
  weight: "700",
  subsets: ["latin"],
  preload: false,
  display: "swap",
});

const SCOPE_LABELS: Record<CertificateScope, string> = {
  OT: "구약",
  NT: "신약",
  ALL: "성경전체",
};

function toKoreanDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

interface CertificateModalProps {
  name: string;
  role: string;
  scope: CertificateScope;
  year: number;
  onClose: () => void;
}

/** 완독 인증서 미리보기 · A4 인쇄 · 사진 저장 */
export function CertificateModal({
  name,
  role,
  scope,
  year,
  onClose,
}: CertificateModalProps) {
  useCloseOnBack(true, onClose);
  useEscapeKey(onClose);
  const { settings } = useChurchStore();
  const [date, setDate] = useState(kstTodayISO);
  const [withSeal, setWithSeal] = useState(true);
  const [made, setMade] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const { requestId, requestPrint, clearPrint } = usePrintRequest();

  const { shortName, representativeName, representativeTitle } = settings;
  const pastorLine = formatPastorLine(representativeName, representativeTitle);
  const seal = settings.sealImageDataUrl ?? null;
  const dateReady = isCompleteDate(date);

  useEffect(() => {
    if (!dateReady) return;
    let active = true;
    setFailed(false);
    generateBibleCertificate({
      scope,
      planYear: year,
      memberName: name,
      memberPosition: role,
      dateText: toKoreanDate(date),
      churchName: shortName,
      pastorLine,
      sealUrl: withSeal ? seal : null,
      fontFamily: certificateFont.style.fontFamily,
    }).then(
      (blob) => {
        if (active) setMade({ blob, url: URL.createObjectURL(blob) });
      },
      () => {
        if (active) setFailed(true);
      }
    );
    return () => {
      active = false;
    };
  }, [scope, year, name, role, date, dateReady, shortName, pastorLine, seal, withSeal]);

  useEffect(() => {
    if (!made) return;
    return () => URL.revokeObjectURL(made.url);
  }, [made]);

  const title = `${year}_${SCOPE_LABELS[scope]}_완독인증서_${name}`;

  return (
    <div
      className="no-print fixed inset-0 lg:left-64 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="완독 인증서"
        className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-300"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-base font-extrabold text-slate-900">
            {name} {role} 완독 인증서
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 -mr-2 rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col md:flex-row gap-5 p-5">
          <div className="md:flex-1 flex items-center justify-center rounded-xl bg-slate-100 p-3">
            {failed ? (
              <p role="alert" className="py-20 text-sm text-rose-700">
                인증서를 만들지 못했습니다. 창을 닫고 다시 눌러 주세요.
              </p>
            ) : made ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={made.url}
                alt={`${name} 완독 인증서 미리보기`}
                className="max-h-[74vh] w-auto max-w-full shadow-lg"
              />
            ) : (
              <Loader2 className="my-32 w-7 h-7 animate-spin text-slate-400" />
            )}
          </div>

          <div className="md:w-64 shrink-0 space-y-4">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                인증서에 적을 날짜
              </p>
              <DateTextField
                label="인증서 날짜"
                value={date}
                onChange={setDate}
                inputClassName="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            {seal && (
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={withSeal}
                  onChange={(e) => setWithSeal(e.target.checked)}
                  className="w-4 h-4 rounded accent-teal-700"
                />
                교회 직인 찍기
              </label>
            )}
            {!pastorLine && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 break-keep">
                교회 설정 &gt; 교회 정보의 대표자명을 적으면 교회 이름 아래에
                담임목사 이름이 들어갑니다.
              </p>
            )}
            <div className="space-y-2">
              <button
                type="button"
                disabled={!made || !dateReady}
                onClick={requestPrint}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                A4로 인쇄
              </button>
              <button
                type="button"
                disabled={!made || !dateReady}
                onClick={() =>
                  made && downloadBlobAsFile(made.blob, `${title}.jpg`)
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                사진으로 저장
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 break-keep">
              컬러 프린터와 두꺼운 종이(120g 이상)를 쓰면 더 보기 좋습니다.
            </p>
          </div>
        </div>
      </div>

      {requestId > 0 && made && (
        <PrintPortal
          key={requestId}
          title={title}
          margin="0"
          onDone={clearPrint}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={made.url}
            alt=""
            style={{ display: "block", width: "210mm", height: "296.8mm" }}
          />
        </PrintPortal>
      )}
    </div>
  );
}
