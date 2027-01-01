"use client";

import React, { useEffect, useRef, useState } from "react";
import { maskResidentId } from "@/modules/members/resident-id";
import type { ChurchSettings } from "@/modules/settings/types";
import { formatLegalBasis } from "../receipt-content";
import {
  DEFAULT_PERSONAL_SEAL_MM,
  DEFAULT_SEAL_MM,
  MAX_PERSONAL_SEAL_MM,
  clampSealMm,
  useSizedSeal,
} from "../seal-image";
import type { ReceiptFinalContent } from "../types";

/**
 * 「소득세법 시행규칙」 [별지 제45호의2서식] <개정 2026. 1. 2.> 기부금 영수증 (앞쪽)
 *  - 국가법령정보센터 서식의 칸 배치·선·비율을 그대로 따름 (뒤쪽 작성방법은 출력하지 않음)
 *  - 인쇄 기준 크기(가로 177mm)로 그리고, 화면에서는 같은 모양을 축소해서 보여 줌
 *  - 모든 교회 정보는 `교회 설정`에서 불러옴 (코드에 교회 고유 정보 없음)
 *  - 주민등록번호: 화면은 가림, 인쇄·PDF 저장 시에만 원문 (자동 기입을 끄면 빈칸)
 *  - 칸 안 글자는 낱말 단위로만 줄을 바꿈 (`break-keep`), 번호·날짜·금액은 한 줄 유지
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
    | "sealSizeMm"
    | "personalSealSizeMm"
  >;
  /** 신청·발급 날짜 `YYYY-MM-DD` */
  dateISO: string;
  sealUrl: string | null;
  onSealError: () => void;
  /** 대표자 개인 도장 (등록한 교회만) */
  personalSealUrl?: string | null;
}

/** 인쇄 기준 서식 폭 (A4 210mm 안의 서식 본문 폭) */
const SHEET_WIDTH_MM = 177;
const MM_TO_PX = 96 / 25.4;

const FONT_FAMILY =
  '"굴림", Gulim, "돋움", Dotum, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

/**
 * 제목·항목 머리는 중간 굵기 (굴림은 굵은꼴이 없어 맑은 고딕으로 표시)
 *  - 항목 머리: 맑은 고딕 보통 (맥은 Apple SD Gothic Neo Medium)
 *  - 제목: 맑은 고딕 굵게 (예전 견고딕보다 한 단계 가볍게)
 */
const HEAD_FONT = '"Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif';
const MEDIUM: React.CSSProperties = { fontFamily: HEAD_FONT, fontWeight: 700 };
const TITLE: React.CSSProperties = {
  fontFamily: HEAD_FONT,
  fontWeight: 700,
  WebkitTextStroke: "0.2pt currentColor",
};
/** 신청인·기부금 수령인 이름: 본문(굴림)보다 1pt 크고 조금 진하게 */
const SIGNER: React.CSSProperties = { fontFamily: HEAD_FONT, fontSize: "11.5pt" };

/** 칸 안의 선: 옅은 회색 가는 선 */
const LINE = "0.5pt solid #9a9a9a";
const THICK = "1.2pt solid #1a1a1a";
/** 항목 제목(❶~❹)의 위아래 선: 칸 안 선보다 조금 진하게 */
const SEC = "0.8pt solid #222";

/** 칸 이름(왼쪽 위) + 기재 내용 */
function Cell({
  label,
  children,
  below = false,
  className = "",
  valueClassName = "",
  style,
}: {
  label: React.ReactNode;
  children?: React.ReactNode;
  /** 칸 이름 아래 줄에 내용을 적음 (좁은 칸·긴 내용) */
  below?: boolean;
  className?: string;
  valueClassName?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`flex min-w-0 ${below ? "flex-col" : "items-stretch"} ${className}`}
      style={style}
    >
      <span className="shrink-0 self-start whitespace-pre-line break-keep pl-[0.6mm] pr-[1.5mm] pt-[0.4mm] text-[8.5pt] leading-[1.25]">
        {label}
      </span>
      <span
        className={`flex min-w-0 flex-1 items-center justify-center break-keep px-[1.5mm] text-center text-[10.5pt] leading-[1.3] ${
          below ? "pb-[1mm]" : ""
        } ${valueClassName}`}
      >
        {children}
      </span>
    </div>
  );
}

function SectionHead({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex h-[7mm] items-center pl-[0.6mm] text-[10pt]"
      style={{ borderBottom: SEC, ...MEDIUM }}
    >
      {children}
    </div>
  );
}

/** `2026-01-01`~`2026-12-31` → `2026.1.1-12.31` (같은 해), 하루면 `2026.3.5` */
function compactPeriod(start: string, end: string): React.ReactNode {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(start) || !iso.test(end)) return `${start}-${end}`;
  const p = (s: string) => s.split("-").map(Number);
  const [ay, am, ad] = p(start);
  const [by, bm, bd] = p(end);
  if (start === end) return `${ay}.${am}.${ad}`;
  if (ay === by) return `${ay}.${am}.${ad}-${bm}.${bd}`;
  return (
    <>
      {`${ay}.${am}.${ad}-`}
      <wbr />
      {`${by}.${bm}.${bd}`}
    </>
  );
}

/** 서식의 `년 월 일` 칸에 날짜를 채움 */
/** `rightMm`: 서식 오른쪽 끝에서 띄우는 거리 */
function DateLine({ iso, rightMm = 3 }: { iso: string; rightMm?: number }) {
  const [y, m, d] = iso.split("-").map(Number);
  return (
    <p
      className="flex justify-end whitespace-nowrap text-[10pt] tabular-nums"
      style={{ paddingRight: `${rightMm}mm` }}
    >
      <span>{y}</span>
      <span className="ml-[1.5mm]">년</span>
      <span className="ml-[3mm] inline-block w-[5mm] text-right">{m}</span>
      <span className="ml-[1.5mm]">월</span>
      <span className="ml-[3mm] inline-block w-[5mm] text-right">{d}</span>
      <span className="ml-[1.5mm]">일</span>
    </p>
  );
}

const SIGN_NOTE = "(서명 또는 인)";

/**
 * 법령 이름처럼 중간에서 끊기면 안 되는 글: `」 ` 뒤에서만 줄을 바꾸고 나머지는 한 덩어리로 유지
 * 예) `「법인세법 시행령」` / `제39조제1항제1호마목(405)`
 */
function NoBreakSegments({ text }: { text: string }) {
  const parts = text.split(/(?<=」)\s+/).filter(Boolean);
  return (
    <span>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i > 0 && " "}
          {/* 칸보다 긴 글은 넘치지 않도록 줄을 바꿈 */}
          <span className={part.length <= 24 ? "whitespace-nowrap" : "break-all"}>{part}</span>
        </React.Fragment>
      ))}
    </span>
  );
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
  personalSealUrl,
}: OfficialReceiptSheetProps) {
  // 화면에서는 미리보기 칸 폭에 맞춰 서식 전체를 같은 비율로 축소 (인쇄는 원래 크기)
  const frameRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setZoom(Math.min(1, w / (SHEET_WIDTH_MM * MM_TO_PX)));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 직인이 15mm보다 크면 오른쪽·아래 여백 쪽으로 조금씩 내보내 이름을 덜 가림
  const sealMm = clampSealMm(settings.sealSizeMm, DEFAULT_SEAL_MM);
  const sizedSealUrl = useSizedSeal(sealUrl);
  const sealGrow = Math.max(0, sealMm - 15);
  const sealRightMm = 3.5 - sealGrow * 0.54;
  // 수령인 날짜는 직인 왼쪽에 적음 (직인이 없어도 같은 자리 — 직접 날인할 때도 가리지 않도록)
  const receiverDateRightMm = sealRightMm + sealMm + 2.5;
  const personalSealMm = clampSealMm(
    settings.personalSealSizeMm,
    DEFAULT_PERSONAL_SEAL_MM,
    MAX_PERSONAL_SEAL_MM
  );

  const legalBasis = formatLegalBasis(settings.legalBasis);
  const representative = [settings.representativeTitle, settings.representativeName]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join(" ");
  const amountText = `${Math.round(content.amount).toLocaleString("ko-KR")}원`;
  const td = (last = false): React.CSSProperties => ({
    borderBottom: LINE,
    ...(last ? {} : { borderRight: LINE }),
  });

  return (
    <div ref={frameRef} className="w-full">
      <style>{`@media print { .official-receipt { zoom: 1 !important; } }`}</style>
      <div
        className="official-receipt mx-auto text-[9pt] leading-[1.25] text-black"
        style={{ width: `${SHEET_WIDTH_MM}mm`, zoom, fontFamily: FONT_FAMILY }}
      >
        {/* 서식 머리 */}
        <p className="text-[8.5pt]">
          ■ 소득세법 시행규칙 [별지 제45호의2서식] &lt;개정 2026. 1. 2.&gt;
        </p>
        {/* 일련번호 칸은 서식 머리 바로 아래, 제목은 그 바로 아래에 두어 페이지 아래 여백을 넉넉히 남김 */}
        <div className="relative mt-[3.5mm] h-[16mm]">
          <div
            className="absolute left-[1mm] top-0 flex h-[7mm] w-[40.6mm]"
            style={{ border: SEC }}
          >
            <span
              className="flex w-[19mm] items-center justify-center text-[8.5pt]"
              style={{ borderRight: SEC }}
            >
              일련번호
            </span>
            <span className="flex flex-1 items-center justify-center whitespace-nowrap text-[9.5pt] tabular-nums">
              {serialNumber}
            </span>
          </div>
          <h1
            className="absolute inset-x-0 top-[8.4mm] pl-[13mm] text-center text-[19pt] leading-[1.3] tracking-[0.06em] whitespace-nowrap"
            style={TITLE}
          >
            기 부 금<span className="inline-block w-[5mm]" />영 수 증
          </h1>
        </div>
        <div className="mt-[2.5mm] flex items-end justify-end">
          <span className="translate-y-[1.2mm] pr-[0.5mm] text-[8pt]">(앞쪽)</span>
        </div>

        {/* ❶ 기부자 */}
        <div className="mt-[1.6mm]" style={{ borderTop: THICK }}>
          <SectionHead>❶ 기부자</SectionHead>
          <div className="grid grid-cols-[42%_58%]" style={{ borderBottom: LINE }}>
            <Cell label="성명(법인명)" className="min-h-[11mm]">
              {content.donorName}
            </Cell>
            <Cell
              label={"주민등록번호\n(사업자등록번호)"}
              className="min-h-[10mm]"
              style={{ borderLeft: LINE }}
              valueClassName="whitespace-nowrap tabular-nums tracking-wide"
            >
              {printedResidentId ? (
                <>
                  {/* 화면에는 뒷자리 가림, 인쇄·PDF 저장 시에만 원문 */}
                  <span className="print:hidden" title="인쇄·PDF 저장 시 전체 번호가 찍힙니다">
                    {maskResidentId(printedResidentId)}
                  </span>
                  <span className="hidden print:inline">{printedResidentId}</span>
                </>
              ) : (
                <span className="text-[7.5pt] tracking-normal text-slate-400 print:hidden">
                  {autoFillResidentId ? "(미입력 · 직접 기재)" : "(빈칸 출력)"}
                </span>
              )}
            </Cell>
          </div>
          <Cell
            label="주소(소재지)"
            below
            className="min-h-[11mm]"
            style={{ borderBottom: LINE }}
          >
            {content.address}
          </Cell>
        </div>

        {/* ❷ 기부금 단체 — 지점(분사무소) 칸은 지점이 기부받은 경우에만 "추가로 기재할 수 있는" 칸이라 생략 */}
        <div className="mt-[4mm]" style={{ borderTop: SEC }}>
          <SectionHead>❷ 기부금 단체</SectionHead>
          <div className="grid grid-cols-2" style={{ borderBottom: LINE }}>
            <Cell label="단 체 명" className="min-h-[10mm]" style={{ borderBottom: LINE }}>
              {settings.officialName}
            </Cell>
            <Cell
              label={"사업자등록번호\n(고유번호)"}
              className="min-h-[10mm]"
              style={{ borderBottom: LINE, borderLeft: LINE }}
              valueClassName="whitespace-nowrap tabular-nums"
            >
              {settings.registrationNumber}
            </Cell>
            <Cell label="소 재 지" className="min-h-[11mm]">
              {settings.address}
            </Cell>
            <Cell
              label={"기부금공제대상\n기부금단체 근거법령"}
              className="min-h-[11mm]"
              style={{ borderLeft: LINE }}
              valueClassName="text-[10pt]"
            >
              <span style={MEDIUM}>
                <NoBreakSegments text={legalBasis} />
              </span>
            </Cell>
          </div>
        </div>

        {/* ❸ 기부금 모집처 — 단체에 직접 기부한 경우 적지 않음 (작성방법 2) */}
        <div className="mt-[4mm]" style={{ borderTop: SEC }}>
          <SectionHead>❸ 기부금 모집처(언론기관 등)</SectionHead>
          <div className="grid grid-cols-[42%_58%]" style={{ borderBottom: LINE }}>
            <Cell label="단 체 명" className="min-h-[10mm]" />
            <Cell label="사업자등록번호" className="min-h-[10mm]" style={{ borderLeft: LINE }} />
          </div>
          <Cell label="소 재 지" className="min-h-[10mm]" style={{ borderBottom: LINE }} />
        </div>

        {/* ❹ 기부내용 */}
        <div className="mt-[4mm]" style={{ borderTop: SEC }}>
          <SectionHead>❹ 기부내용</SectionHead>
          <table className="w-full table-fixed border-collapse text-center text-[9pt]">
            <colgroup>
              <col style={{ width: "15.8%" }} />
              <col style={{ width: "15.4%" }} />
              <col style={{ width: "15.7%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "15.1%" }} />
            </colgroup>
            <thead>
              <tr style={{ backgroundColor: "transparent" }}>
                <th rowSpan={2} className="font-normal" style={td()}>
                  코&nbsp;&nbsp;&nbsp;드
                </th>
                <th rowSpan={2} className="font-normal leading-[1.2]" style={td()}>
                  구&nbsp;&nbsp;&nbsp;분
                  <br />
                  <span className="text-[7.5pt]">
                    (금전 또는
                    <br />
                    현물)
                  </span>
                </th>
                <th rowSpan={2} className="font-normal" style={td()}>
                  연월일
                </th>
                {/* `내용` 줄과 `품명·수량·단가` 줄은 같은 높이 */}
                <th colSpan={3} className="h-[7mm] font-normal" style={td()}>
                  내&nbsp;&nbsp;&nbsp;용
                </th>
                <th rowSpan={2} className="font-normal" style={td(true)}>
                  금&nbsp;&nbsp;&nbsp;액
                </th>
              </tr>
              <tr style={{ backgroundColor: "transparent" }}>
                <th className="h-[7mm] font-normal" style={td()}>
                  품명
                </th>
                <th className="font-normal" style={td()}>
                  수량
                </th>
                <th className="font-normal" style={td()}>
                  단가
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="h-[8mm] text-[10.5pt]" style={{ ...td(), ...MEDIUM }}>
                  {typeCode}
                </td>
                <td className="text-[10pt]" style={td()}>
                  {isInKind ? "현 물" : "금 전"}
                </td>
                <td
                  className="px-[0.5mm] text-[9.5pt] leading-[1.2] whitespace-nowrap tabular-nums"
                  style={td()}
                >
                  {compactPeriod(content.periodStart, content.periodEnd)}
                </td>
                <td className="px-[0.8mm] text-[8.5pt] leading-[1.2] break-keep" style={td()}>
                  {isInKind ? inKindItem : ""}
                </td>
                <td style={td()} />
                <td style={td()} />
                <td
                  className={`pr-[1.2mm] text-right whitespace-nowrap tabular-nums ${
                    content.amount >= 100_000_000 ? "text-[9pt]" : "text-[10pt]"
                  }`}
                  style={td(true)}
                >
                  {amountText}
                </td>
              </tr>
              {Array.from({ length: 3 }).map((_, i) => (
                <tr key={i} aria-hidden>
                  {Array.from({ length: 7 }).map((__, j) => (
                    <td key={j} className="h-[8mm]" style={td(j === 6)} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 법정 증명 문구 · 서명·날인 */}
        <div className="mt-[4mm] pt-[3mm]" style={{ borderTop: LINE }}>
          <p className="break-keep text-justify indent-[13mm] text-[10pt] leading-[1.6]">
            「소득세법」 제34조, 「조세특례제한법」 제58조ㆍ제76조ㆍ제88조의4 및 「법인세법」
            제24조에 따른 기부금을 위와 같이 기부하였음을 증명하여 주시기 바랍니다.
          </p>
          <div className="mt-[4mm]">
            <DateLine iso={dateISO} />
          </div>
          <div className="relative mt-[5.5mm] h-[6mm] text-[10.5pt]">
            <span className="absolute left-[38%] top-0 whitespace-nowrap">신청인</span>
            <span
              className="absolute left-[52%] right-[16%] top-[-0.6mm] whitespace-nowrap text-center"
              style={SIGNER}
            >
              {content.donorName}
            </span>
          </div>
          <p className="pb-[0.4mm] pr-[3mm] text-right text-[8pt]" style={{ borderBottom: LINE }}>
            {SIGN_NOTE}
          </p>

          <p className="mt-[4.5mm] break-keep indent-[13mm] text-[10pt]">
            위와 같이 기부금을 기부받았음을 증명합니다.
          </p>
          <div className="mt-[4mm]">
            <DateLine iso={dateISO} rightMm={receiverDateRightMm} />
          </div>
          <div
            className="mt-[4.5mm] flex items-end gap-[3mm] pb-[0.6mm] text-[10.5pt]"
            style={{ borderBottom: "1.6pt solid #8a8a8a" }}
          >
            <span className="mb-[3.2mm] ml-[30%] shrink-0 whitespace-nowrap">기부금 수령인</span>
            <span className="flex min-w-0 flex-1 items-end">
              {/* 교회 이름과 대표자를 서로 가운데 맞춤 */}
              <span className="flex min-w-0 flex-1 justify-center">
                <span className="inline-flex max-w-full flex-col items-center text-center">
                  <span className="break-keep leading-[1.35]" style={SIGNER}>
                    {settings.officialName}
                  </span>
                  {representative && (
                    <span className="mt-[0.6mm] break-keep leading-[1.35]" style={SIGNER}>
                      {/* 대표자 도장: 이름 끝 글자에 반쯤 걸쳐 찍음 */}
                      <span className="relative inline-block">
                        {representative}
                        {personalSealUrl && (
                          <img
                            src={personalSealUrl}
                            alt="대표자 도장"
                            className="pointer-events-none absolute left-full top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 object-contain opacity-90 mix-blend-multiply"
                            style={{
                              width: `${personalSealMm}mm`,
                              height: `${personalSealMm}mm`,
                              // 큰 도장은 아래(종이 끝) 대신 위로 커지게 함
                              marginTop: `${-1 - Math.max(0, personalSealMm - DEFAULT_PERSONAL_SEAL_MM) / 2}mm`,
                            }}
                          />
                        )}
                      </span>
                    </span>
                  )}
                </span>
              </span>
              {/* 직인: 있으면 `(서명 또는 인)` 위에 겹쳐 날인, 없으면 직접 날인할 여백만 */}
              <span className="relative inline-flex w-[20mm] shrink-0 justify-end pr-[3mm]">
                <span className="whitespace-nowrap text-[8pt]">{SIGN_NOTE}</span>
                {sizedSealUrl && (
                  <img
                    src={sizedSealUrl}
                    alt="교회 직인"
                    onError={onSealError}
                    className="pointer-events-none absolute max-w-none object-contain opacity-90 mix-blend-multiply"
                    style={{
                      width: `${sealMm}mm`,
                      height: `${sealMm}mm`,
                      right: `${sealRightMm}mm`,
                      bottom: `${-1.5 - sealGrow * 0.15}mm`,
                    }}
                  />
                )}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
