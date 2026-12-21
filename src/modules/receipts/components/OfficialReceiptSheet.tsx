"use client";

import React from "react";
import { maskResidentId } from "@/modules/members/resident-id";
import type { ChurchSettings } from "@/modules/settings/types";
import { formatLegalBasis } from "../receipt-content";
import type { ReceiptFinalContent } from "../types";

/**
 * 「소득세법 시행규칙」 [별지 제45호의2서식] 기부금 영수증 (앞쪽) — A4 세로 1장
 *  - 뒤쪽 `작성방법`은 출력하지 않음
 *  - 모든 교회 정보는 `교회 설정`에서 불러옴 (코드에 교회 고유 정보 없음)
 *  - 주민등록번호: 화면은 가림, 인쇄·PDF 저장 시에만 원문 (자동 기입을 끄면 빈칸)
 */

interface OfficialReceiptSheetProps {
  serialNumber: string;
  content: ReceiptFinalContent;
  /** ❹ 기부내용 코드 (41 등) */
  typeCode: string;
  /** 현물(헌물) 기부 — 구분란 `현물`, 내용(품명)란 기재 */
  isInKind: boolean;
  inKindItem: string;
  /** 인쇄할 주민등록번호 원문 (자동 기입 꺼짐·미입력이면 undefined → 빈칸) */
  printedResidentId?: string;
  autoFillResidentId: boolean;
  settings: Pick<
    ChurchSettings,
    | "officialName"
    | "registrationNumber"
    | "address"
    | "legalBasis"
    | "representativeName"
    | "representativeTitle"
  >;
  /** 신청·발급 날짜 `YYYY-MM-DD` */
  dateISO: string;
  sealUrl: string | null;
  onSealError: () => void;
}

const LINE = "border border-black/70 print:border-black";
const LABEL = `${LINE} px-2 py-1.5 print:py-2.5 text-left align-middle font-medium leading-tight text-slate-900`;
const VALUE = `${LINE} px-2.5 py-1.5 print:py-2.5 align-middle text-slate-950`;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="pt-2.5 pb-1 text-[13px] font-bold text-black print:pt-5 print:pb-1.5">
      ● {children}
    </h3>
  );
}

function koreanDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
}

function dotDate(iso: string): string {
  return iso ? iso.replace(/-/g, ".") : "";
}

export function OfficialReceiptSheet({
  serialNumber,
  content,
  typeCode,
  isInKind,
  inKindItem,
  printedResidentId,
  autoFillResidentId,
  settings,
  dateISO,
  sealUrl,
  onSealError,
}: OfficialReceiptSheetProps) {
  const dateText = koreanDate(dateISO);
  const legalBasis = formatLegalBasis(settings.legalBasis);
  const representative = [settings.representativeTitle, settings.representativeName]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(" ");

  return (
    <div className="official-receipt text-[12px] leading-snug text-black">
      {/* 서식 머리 */}
      <p className="text-[11px] text-slate-800">
        ■ 소득세법 시행규칙 [별지 제45호의2서식]
      </p>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <span aria-hidden />
        <h1 className="text-center text-[24px] font-extrabold tracking-[0.12em] whitespace-nowrap text-black">
          기 부 금 &nbsp;영 수 증
        </h1>
        <div className="flex justify-end">
          <table className="border-collapse text-[11px]">
            <tbody>
              <tr>
                <td className={`${LINE} px-2 py-1 whitespace-nowrap`}>일련번호</td>
                <td className={`${LINE} px-2.5 py-1 font-bold tabular-nums whitespace-nowrap`}>
                  {serialNumber}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2 border-b-2 border-black pb-0.5 text-[10.5px] text-slate-700">
        <span>※ 뒤쪽의 작성방법을 읽고 작성하여 주시기 바랍니다.</span>
        <span className="shrink-0">(앞쪽)</span>
      </div>

      {/* ● 기부자 */}
      <SectionTitle>기부자</SectionTitle>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[33%]" />
          <col className="w-[20%]" />
          <col className="w-[30%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className={LABEL}>성명(법인명)</td>
            <td className={`${VALUE} font-bold`}>{content.donorName}</td>
            <td className={LABEL}>
              주민등록번호
              <br />
              (사업자등록번호)
            </td>
            <td className={`${VALUE} tabular-nums whitespace-nowrap`}>
              {printedResidentId ? (
                <>
                  {/* 화면에는 뒷자리 가림, 인쇄·PDF 저장 시에만 원문 */}
                  <span className="print:hidden font-semibold tracking-wide">
                    {maskResidentId(printedResidentId)}
                    <span className="ml-1 text-[10px] font-normal text-slate-400">
                      (인쇄 시 전체)
                    </span>
                  </span>
                  <span className="hidden print:inline font-semibold tracking-wide">
                    {printedResidentId}
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-slate-400 print:hidden">
                  {autoFillResidentId ? "(미입력 · 직접 기재)" : "(빈칸 출력)"}
                </span>
              )}
            </td>
          </tr>
          <tr>
            <td className={LABEL}>주소(소재지)</td>
            <td colSpan={3} className={VALUE}>
              {content.address}
            </td>
          </tr>
        </tbody>
      </table>

      {/* ● 기부금 단체 */}
      <SectionTitle>기부금 단체</SectionTitle>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[33%]" />
          <col className="w-[20%]" />
          <col className="w-[30%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className={LABEL}>단체명</td>
            <td className={`${VALUE} font-bold whitespace-nowrap overflow-hidden text-ellipsis`}>
              {settings.officialName}
            </td>
            <td className={LABEL}>
              사업자등록번호
              <br />
              (고유번호)
            </td>
            <td className={`${VALUE} font-semibold tabular-nums whitespace-nowrap`}>
              {settings.registrationNumber}
            </td>
          </tr>
          <tr>
            <td className={LABEL}>소재지</td>
            <td className={VALUE}>{settings.address}</td>
            <td className={LABEL}>
              기부금공제대상
              <br />
              기부금단체 근거법령
            </td>
            <td className={`${VALUE} text-[11px] leading-snug`}>{legalBasis}</td>
          </tr>
        </tbody>
      </table>

      {/* ● 기부금 모집처 — 단체에 직접 기부한 경우 적지 않음 (작성방법 2) */}
      <SectionTitle>기부금 모집처(언론기관 등)</SectionTitle>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[17%]" />
          <col className="w-[33%]" />
          <col className="w-[20%]" />
          <col className="w-[30%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className={LABEL}>단체명</td>
            <td className={`${VALUE} h-8`} />
            <td className={LABEL}>사업자등록번호</td>
            <td className={VALUE} />
          </tr>
          <tr>
            <td className={LABEL}>소재지</td>
            <td colSpan={3} className={`${VALUE} h-8`} />
          </tr>
        </tbody>
      </table>

      {/* ● 기부내용 */}
      <SectionTitle>기부내용</SectionTitle>
      <table className="w-full table-fixed border-collapse text-center">
        <colgroup>
          <col className="w-[8%]" />
          <col className="w-[14%]" />
          <col className="w-[24%]" />
          <col className="w-[14%]" />
          <col className="w-[8%]" />
          <col className="w-[11%]" />
          <col className="w-[21%]" />
        </colgroup>
        <thead>
          <tr className="font-medium" style={{ backgroundColor: "transparent" }}>
            <td rowSpan={2} className={`${LINE} px-1 py-1.5`}>
              코드
            </td>
            <td rowSpan={2} className={`${LINE} px-1 py-1.5 leading-tight`}>
              구분
              <br />
              <span className="text-[10.5px]">(금전 또는 현물)</span>
            </td>
            <td rowSpan={2} className={`${LINE} px-1 py-1.5`}>
              연월일
            </td>
            <td colSpan={3} className={`${LINE} px-1 py-1`}>
              내용
            </td>
            <td rowSpan={2} className={`${LINE} px-1 py-1.5`}>
              금액
            </td>
          </tr>
          <tr className="font-medium" style={{ backgroundColor: "transparent" }}>
            <td className={`${LINE} px-1 py-1`}>품명</td>
            <td className={`${LINE} px-1 py-1`}>수량</td>
            <td className={`${LINE} px-1 py-1`}>단가</td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${LINE} px-1 py-2 print:py-3 font-bold tabular-nums`}>{typeCode}</td>
            <td className={`${LINE} px-1 py-2 font-semibold`}>
              {isInKind ? "현물" : "금전"}
            </td>
            <td className={`${LINE} px-1 py-2 tabular-nums leading-tight`}>
              <span className="whitespace-nowrap">{dotDate(content.periodStart)}</span>{" "}
              ~{" "}
              <span className="whitespace-nowrap">{dotDate(content.periodEnd)}</span>
            </td>
            <td className={`${LINE} px-1.5 py-2 text-[11px] break-keep`}>
              {isInKind ? inKindItem : ""}
            </td>
            <td className={`${LINE} px-1 py-2`} />
            <td className={`${LINE} px-1 py-2`} />
            <td className={`${LINE} px-2 py-2 text-right font-extrabold tabular-nums whitespace-nowrap`}>
              {Math.round(content.amount).toLocaleString("ko-KR")}원
            </td>
          </tr>
          {[0, 1].map((i) => (
            <tr key={i} aria-hidden>
              {Array.from({ length: 7 }).map((_, j) => (
                <td key={j} className={`${LINE} h-7 print:h-9`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* 법정 증명 문구 · 서명·날인 */}
      <div className="mt-4 border-t-2 border-black pt-3 print:mt-8 print:pt-5">
        <p className="indent-4 text-[12.5px] leading-relaxed text-black">
          「소득세법」 제34조, 「조세특례제한법」 제58조·제76조·제88조의4 및
          「법인세법」 제24조에 따른 기부금을 위와 같이 기부하였음을 증명하여
          주시기 바랍니다.
        </p>
        <p className="mt-3 print:mt-6 text-right text-[12.5px] tabular-nums pr-1">{dateText}</p>
        <div className="mt-2 print:mt-5 flex items-end justify-end gap-3 pr-1 text-[13px]">
          <span className="font-bold">신청인</span>
          <span className="min-w-24 text-center font-semibold">{content.donorName}</span>
          <span className="text-[11px] text-slate-700">(서명 또는 인)</span>
        </div>

        <div className="mt-3 print:mt-5 border-t border-black/60 pt-3 print:pt-5">
          <p className="indent-4 text-[12.5px] text-black">
            위와 같이 기부금을 기부받았음을 증명합니다.
          </p>
          <p className="mt-3 print:mt-6 text-right text-[12.5px] tabular-nums pr-1">{dateText}</p>
          <div className="mt-2 print:mt-3 flex items-center justify-end gap-3 pr-1 text-[13px]">
            <span className="font-bold whitespace-nowrap">기부금 수령인</span>
            <span className="text-right">
              <span className="font-semibold">{settings.officialName}</span>
              {representative && (
                <span className="ml-2 font-semibold whitespace-nowrap">
                  대표자 {representative}
                </span>
              )}
            </span>
            {/* 직인: 있으면 `(서명 또는 인)` 위에 겹쳐 날인, 없으면 직접 날인할 여백만 */}
            <span className="relative inline-flex h-[72px] w-[84px] shrink-0 items-center justify-center">
              <span className="text-[11px] text-slate-700 whitespace-nowrap">
                (서명 또는 인)
              </span>
              {sealUrl && (
                <img
                  src={sealUrl}
                  alt="교회 직인"
                  onError={onSealError}
                  className="absolute left-1/2 top-1/2 h-[64px] w-[64px] -translate-x-1/2 -translate-y-1/2 object-contain opacity-90 mix-blend-multiply"
                />
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-1 border-t-[3px] border-black/70 pt-1 text-right text-[10px] text-slate-700">
        210mm×297mm[백상지 80g/㎡ 또는 중질지 80g/㎡]
      </div>
    </div>
  );
}
