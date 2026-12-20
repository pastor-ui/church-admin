"use client";

import React, { useMemo, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Search,
  ChevronDown,
  ChevronUp,
  Info,
  BookMarked,
  RotateCcw,
  Users,
  ShieldCheck,
  FilePlus2,
  Printer,
  Trash2,
  Landmark,
  ListChecks,
} from "lucide-react";
import {
  formatKRW,
  isOfferingReceiptEligible,
  useChurchStore,
} from "@/lib/mock-store";
import {
  contributionFormLabel,
  RECEIPT_KIND_LABELS,
  type AggregatedReceiptDonor,
  type DonationReceiptIssuance,
  type ReceiptIssueStatus,
} from "../types";
import { ReceiptPreviewModal } from "./ReceiptPreviewModal";
import { DonorOfferingListModal } from "./DonorOfferingListModal";
import { ManualReceiptModal } from "./ManualReceiptModal";
import { normalizeResidentId } from "@/modules/members/resident-id";
import { useAuth } from "@/modules/auth/AuthProvider";
import { canManageDonationReceipts } from "@/modules/auth/permissions";
import {
  donationTypeCode,
  downloadCsv,
  formatPeriod,
  getEffectiveContent,
} from "../receipt-content";
import {
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_DATE_SELECT,
  UI_TOOLBAR_ICON,
} from "@/lib/ui-tokens";
import { kstDateOf, kstTodayISO } from "@/lib/church-week";
import { ChurchInfoMissingBanner, SealMissingNotice } from "./ChurchInfoMissingBanner";

/** 수기 영수증 발급 기록 → 목록 행 (헌금 장부 집계와 무관) */
function manualRowFromRecord(r: DonationReceiptIssuance): AggregatedReceiptDonor {
  const fc = r.finalContent!;
  return {
    donorKey: r.donorKey,
    donorType: r.donorType,
    memberId: r.memberId,
    externalDonorId: r.externalDonorId,
    donorName: fc.donorName,
    email: r.emailedTo ?? "",
    phone: "",
    address: fc.address,
    residentId: fc.residentId,
    offeringCount: 1,
    totalAmount: fc.amount,
    categoryBreakdown: [
      {
        categoryName: `수기 · ${contributionFormLabel(fc.contributionForm)}${
          fc.itemDescription ? ` · ${fc.itemDescription}` : ""
        }`,
        amount: fc.amount,
        count: 1,
      },
    ],
    monthlyBreakdown: [],
    earliestDate: fc.periodStart,
    latestDate: fc.periodEnd,
    issuance: r,
    isManual: true,
  };
}

export function DonationReceiptTab() {
  const {
    members,
    externalDonors,
    offerings,
    receiptIssuances,
    settings,
    recordReceiptIssuancesBulk,
    clearReceiptIssuance,
    deleteManualReceipt,
  } = useChurchStore();
  const { effectiveRoles } = useAuth();
  // 직접 수정·수기 영수증·주민번호 출력은 담임목사·재정 담당자만
  const canManage = canManageDonationReceipts(effectiveRoles);
  const [autoFillResidentId, setAutoFillResidentId] = useState(true);
  const [isManualOpen, setIsManualOpen] = useState(false);

  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ReceiptIssueStatus>(
    "all"
  );
  const [donorTypeFilter, setDonorTypeFilter] = useState<
    "all" | "member" | "external"
  >("all");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [showFamilyGuide, setShowFamilyGuide] = useState(false);
  const [previewDonor, setPreviewDonor] =
    useState<AggregatedReceiptDonor | null>(null);
  const [ledgerDonor, setLedgerDonor] =
    useState<AggregatedReceiptDonor | null>(null);
  const [recentHometaxExportKeys, setRecentHometaxExportKeys] = useState<
    string[]
  >([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  // 선택한 연도의 모든 헌금 항목(100% 자동 포함, 무명·휴지통 제외)을 대표 헌금자 기준으로 집계
  const aggregatedDonors = useMemo<AggregatedReceiptDonor[]>(() => {
    const map = new Map<
      string,
      {
        donorKey: string;
        donorType: "member" | "external";
        memberId?: string;
        externalDonorId?: string;
        donorName: string;
        email: string;
        phone: string;
        address: string;
        residentId: string;
        offeringCount: number;
        totalAmount: number;
        catMap: Map<string, { amount: number; count: number }>;
        monthMap: Map<number, { amount: number; count: number }>;
        earliestDate: string;
        latestDate: string;
        offeringIds: string[];
      }
    >();

    for (const o of offerings) {
      if (!o.date.startsWith(`${selectedYear}-`)) continue;
      // 무명 · 헌금 외 수입(수련회 회비/기타수입) · 0원 헌물 성물헌금 자동 제외
      if (!isOfferingReceiptEligible(o, settings.offeringCategories)) continue;

      let donorKey = "";
      let donorType: "member" | "external" =
        o.donorType === "member" ? "member" : "external";
      let memberId = o.memberId;
      let externalDonorId = o.externalDonorId;
      let donorName = o.donorName.trim();
      let email = "";
      let phone = "";
      let address = "";
      let residentId = "";

      if (donorType === "member") {
        const matchedMember =
          members.find((m) => m.id === o.memberId) ??
          members.find((m) => m.name === donorName);
        if (matchedMember) {
          memberId = matchedMember.id;
          donorName = matchedMember.name;
          donorKey = `member:${matchedMember.id}`;
          email = matchedMember.email ?? "";
          phone = matchedMember.phone ?? "";
          address = matchedMember.address ?? "";
          residentId = matchedMember.residentId ?? "";
        } else {
          donorKey = `member-name:${donorName}`;
        }
      } else {
        // id → 현재 이름 → 주소록에서 바꾸기 전 이름(확인 잠금된 달의 옛 표기) 순으로 매칭
        const matchedExt =
          externalDonors.find((d) => d.id === o.externalDonorId) ??
          externalDonors.find((d) => d.name === donorName) ??
          externalDonors.find((d) => (d.previousNames ?? []).includes(donorName));
        if (matchedExt) {
          externalDonorId = matchedExt.id;
          donorName = matchedExt.name;
          donorKey = `external:${matchedExt.id}`;
          email = matchedExt.email ?? "";
          phone = matchedExt.phone ?? "";
          address = matchedExt.address ?? "";
          residentId = matchedExt.residentId ?? "";
        } else {
          donorKey = `external-name:${donorName}`;
        }
      }

      const existing = map.get(donorKey);
      const monthNum = Number(o.date.slice(5, 7) || 1);

      if (!existing) {
        const catMap = new Map<string, { amount: number; count: number }>();
        catMap.set(o.categoryName, { amount: o.amount, count: 1 });
        const monthMap = new Map<number, { amount: number; count: number }>();
        monthMap.set(monthNum, { amount: o.amount, count: 1 });

        map.set(donorKey, {
          donorKey,
          donorType,
          memberId,
          externalDonorId,
          donorName,
          email,
          phone,
          address,
          residentId,
          offeringCount: 1,
          totalAmount: o.amount,
          catMap,
          monthMap,
          earliestDate: o.date,
          latestDate: o.date,
          offeringIds: [o.id],
        });
      } else {
        existing.offeringIds.push(o.id);
        existing.offeringCount += 1;
        existing.totalAmount += o.amount;
        if (o.date < existing.earliestDate) existing.earliestDate = o.date;
        if (o.date > existing.latestDate) existing.latestDate = o.date;

        const prevCat = existing.catMap.get(o.categoryName);
        existing.catMap.set(o.categoryName, {
          amount: (prevCat?.amount ?? 0) + o.amount,
          count: (prevCat?.count ?? 0) + 1,
        });

        const prevM = existing.monthMap.get(monthNum);
        existing.monthMap.set(monthNum, {
          amount: (prevM?.amount ?? 0) + o.amount,
          count: (prevM?.count ?? 0) + 1,
        });
      }
    }

    const yearIssuanceMap = new Map(
      receiptIssuances
        .filter((r) => r.year === selectedYear)
        .map((r) => [r.donorKey, r])
    );

    // 수기 영수증: 헌금 장부 집계와 별도로 발급대장 단건을 목록에 함께 표시
    const manualRows: AggregatedReceiptDonor[] = receiptIssuances
      .filter(
        (r) => r.year === selectedYear && r.kind === "manual" && r.finalContent
      )
      .map(manualRowFromRecord);

    return [...Array.from(map.values())
      .map((item) => ({
        donorKey: item.donorKey,
        donorType: item.donorType,
        memberId: item.memberId,
        externalDonorId: item.externalDonorId,
        donorName: item.donorName,
        email: item.email,
        phone: item.phone,
        address: item.address,
        residentId: item.residentId || undefined,
        offeringCount: item.offeringCount,
        totalAmount: item.totalAmount,
        categoryBreakdown: Array.from(item.catMap.entries())
          .map(([categoryName, v]) => ({ categoryName, ...v }))
          .sort((a, b) => b.amount - a.amount),
        monthlyBreakdown: Array.from(item.monthMap.entries())
          .map(([month, v]) => ({ month, ...v }))
          .sort((a, b) => a.month - b.month),
        earliestDate: item.earliestDate,
        latestDate: item.latestDate,
        offeringIds: item.offeringIds,
        issuance: yearIssuanceMap.get(item.donorKey),
      })), ...manualRows]
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }, [
    offerings,
    members,
    externalDonors,
    receiptIssuances,
    settings.offeringCategories,
    selectedYear,
  ]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear(), selectedYear]);
    for (const o of offerings) {
      const y = Number(o.date.slice(0, 4));
      if (y >= 2000 && y <= 2100) set.add(y);
    }
    for (const r of receiptIssuances) set.add(r.year);
    return Array.from(set).sort((a, b) => b - a);
  }, [offerings, receiptIssuances, selectedYear]);

  // 발급본 실제 출력 내용 (직접수정·수기는 발급대장 최종본, 그 외는 장부 집계)
  const finalOf = (d: AggregatedReceiptDonor) =>
    getEffectiveContent(d, selectedYear);
  const residentForOutput = (rid: string | undefined) =>
    autoFillResidentId && canManage ? normalizeResidentId(rid) ?? "" : "";

  // Next preview serial number for unissued donors
  const nextSerialPreview = useMemo(() => {
    const maxSeq = receiptIssuances
      .filter((r) => r.year === selectedYear)
      .reduce((acc, r) => {
        const m = r.serialNumber.match(/-(\d+)$/);
        return Math.max(acc, m ? Number(m[1]) : 0);
      }, 0);
    return `${selectedYear}-${String(maxSeq + 1).padStart(4, "0")}`;
  }, [receiptIssuances, selectedYear]);

  // Filtered rows
  const filteredDonors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return aggregatedDonors.filter((d) => {
      const st: ReceiptIssueStatus = d.issuance?.channel ?? "미발급";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (donorTypeFilter !== "all" && d.donorType !== donorTypeFilter)
        return false;
      if (
        q &&
        !d.donorName.toLowerCase().includes(q) &&
        !d.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [aggregatedDonors, statusFilter, donorTypeFilter, searchQuery]);

  // KPI counters
  const stats = useMemo(() => {
    let unissued = 0;
    let hometax = 0;
    let pdf = 0;
    let totalAmount = 0;
    for (const d of aggregatedDonors) {
      totalAmount += d.totalAmount;
      if (!d.issuance) unissued += 1;
      else if (d.issuance.channel === "홈택스 전자발급 완료") hometax += 1;
      else pdf += 1;
    }
    return {
      totalDonors: aggregatedDonors.length,
      totalAmount,
      unissued,
      hometax,
      pdf,
    };
  }, [aggregatedDonors]);

  // Selection helpers
  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectAllUnissued = () => {
    const keys = filteredDonors
      .filter((d) => !d.issuance)
      .map((d) => d.donorKey);
    setSelectedKeys(keys);
  };

  const toggleSelectAllFiltered = () => {
    const allFilteredKeys = filteredDonors.map((d) => d.donorKey);
    const allSelected =
      allFilteredKeys.length > 0 &&
      allFilteredKeys.every((k) => selectedKeys.includes(k));
    if (allSelected) {
      setSelectedKeys((prev) =>
        prev.filter((k) => !allFilteredKeys.includes(k))
      );
    } else {
      setSelectedKeys(Array.from(new Set([...selectedKeys, ...allFilteredKeys])));
    }
  };

  const getTargetDonorsForHometax = () => {
    if (selectedKeys.length > 0) {
      return aggregatedDonors.filter((d) => selectedKeys.includes(d.donorKey));
    }
    return aggregatedDonors.filter((d) => !d.issuance);
  };

  // ① 국세청 홈택스 전자기부금영수증 일괄발급용 CSV 추출
  const handleExportHometaxCsv = () => {
    const targets = getTargetDonorsForHometax();
    if (targets.length === 0) {
      showToast("추출할 대상자가 없습니다. 체크박스로 대상자를 선택해 주세요.");
      return;
    }

    const pdfAlready = targets.filter(
      (d) => d.issuance?.channel === "PDF 발급 완료"
    );
    if (pdfAlready.length > 0) {
      const names = pdfAlready.map((d) => d.donorName).join(", ");
      if (
        !window.confirm(
          `[이중 제출로 인한 중복 공제 주의]\n이미 'PDF 발급 완료' 상태인 대상자가 포함되어 있습니다: ${names}\n\n홈택스 전자발급과 종이/PDF 영수증이 중복 제출되면 가산세 위험이 있습니다. 계속 추출할까요?`
        )
      ) {
        return;
      }
    }

    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const header = [
      "기부자구분",
      "기부자명",
      "주민등록번호(미입력시직접기재)",
      "기부유형코드",
      "기부유형명",
      "기부일자(귀속기간)",
      "기부건수",
      "기부금액",
      "기부단체명",
      "기부단체고유번호",
      "대표자명",
      "소재지",
    ];

    const rows = targets.map((d) => {
      const fc = finalOf(d);
      return [
        "개인(거주자)",
        fc.donorName,
        // 교적·외부 주소록(또는 직접수정·수기 발급본)에 저장된 번호를 원문으로 연동
        // (자동 기입 해제 또는 미입력 → 공란, 홈택스 업로드 전 직접 기재)
        residentForOutput(fc.residentId),
        donationTypeCode(fc.donationType, settings.donationCode),
        fc.donationType,
        fc.periodEnd || `${selectedYear}-12-31`,
        d.isManual ? 1 : d.offeringCount,
        fc.amount,
        settings.officialName,
        settings.registrationNumber,
        `${settings.representativeName} ${settings.representativeTitle}`,
        settings.address,
      ]
        .map(esc)
        .join(",");
    });

    const bom = "\uFEFF";
    const blob = new Blob([bom + [header.map(esc).join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${settings.shortName}_홈택스전자기부금일괄_${selectedYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    setRecentHometaxExportKeys(targets.map((d) => d.donorKey));
    const missingIdCount = targets.filter(
      (d) => !normalizeResidentId(finalOf(d).residentId)
    ).length;
    showToast(
      `홈택스 일괄발급용 엑셀(CSV) ${targets.length}명 추출 완료!${
        !autoFillResidentId
          ? " (주민등록번호 자동 기입 꺼짐 — 전원 공란)"
          : missingIdCount > 0
          ? ` (주민등록번호 미입력 ${missingIdCount}명은 공란 — 업로드 전 직접 기재)`
          : " (주민등록번호 전원 연동)"
      } 업로드 후 아래 버튼으로 '홈택스 전자발급 완료' 상태를 일괄 반영하세요.`
    );
  };

  const handleMarkHometaxCompleted = (keysToMark?: string[]) => {
    const targetKeys =
      keysToMark && keysToMark.length > 0
        ? keysToMark
        : selectedKeys.length > 0
        ? selectedKeys
        : recentHometaxExportKeys;

    const targets = aggregatedDonors.filter((d) =>
      targetKeys.includes(d.donorKey)
    );
    if (targets.length === 0) {
      showToast("상태를 변경할 대상자를 먼저 체크해 주세요.");
      return;
    }

    const pdfAlready = targets.filter(
      (d) => d.issuance?.channel === "PDF 발급 완료"
    );
    if (pdfAlready.length > 0) {
      const names = pdfAlready.map((d) => d.donorName).join(", ");
      if (
        !window.confirm(
          `[이중 제출로 인한 중복 공제 주의]\n이미 'PDF 발급 완료'된 성도(${names})를 '홈택스 전자발급 완료'로 덮어쓸까요?`
        )
      ) {
        return;
      }
    }

    recordReceiptIssuancesBulk(
      selectedYear,
      targets.map((d) => ({
        donorKey: d.donorKey,
        donorType: d.donorType,
        memberId: d.memberId,
        externalDonorId: d.externalDonorId,
        donorName: d.donorName,
        channel: "홈택스 전자발급 완료",
        totalAmountSnapshot: d.totalAmount,
      }))
    );
    setRecentHometaxExportKeys([]);
    setSelectedKeys([]);
    showToast(
      `${targets.length}명을 '홈택스 전자발급 완료' 상태로 일괄 기록했습니다.`
    );
  };

  // ---- 6월 세무서 발급기록용: 실제 발급 완료된 최종 기록 기준 ----
  const yearLedger = useMemo(() => {
    const byKey = new Map(aggregatedDonors.map((d) => [d.donorKey, d]));
    return receiptIssuances
      .filter((r) => r.year === selectedYear)
      .sort((a, b) => a.serialNumber.localeCompare(b.serialNumber))
      .map((r) => {
        const kind = r.kind ?? "standard";
        const donor = byKey.get(r.donorKey);
        // 일반 발급은 발급 당시 금액 + 현재 교적·주소록의 주소·주민번호
        const fc = r.finalContent ?? {
          donorName: r.donorName,
          residentId: donor?.residentId,
          address: donor?.address ?? "",
          donationType: "종교단체 기부금",
          periodStart: `${r.year}-01-01`,
          periodEnd: `${r.year}-12-31`,
          amount: r.totalAmountSnapshot,
          note: "",
        };
        return { record: r, kind, content: fc };
      });
  }, [receiptIssuances, aggregatedDonors, selectedYear]);

  const taxOfficeSummary = useMemo(() => {
    const sum = (list: typeof yearLedger) =>
      list.reduce((s, x) => s + x.content.amount, 0);
    const byKind = (k: string) => yearLedger.filter((x) => x.kind === k);
    const inKind = yearLedger.filter((x) => x.content.contributionForm === "현물");
    const paper = yearLedger.filter((x) => x.record.channel === "PDF 발급 완료");
    const hometax = yearLedger.filter(
      (x) => x.record.channel === "홈택스 전자발급 완료"
    );
    return {
      count: yearLedger.length,
      amount: sum(yearLedger),
      standard: byKind("standard").length,
      edited: byKind("edited").length,
      manual: byKind("manual").length,
      inKindCount: inKind.length,
      inKindAmount: sum(inKind),
      cashAmount: sum(yearLedger) - sum(inKind),
      paperCount: paper.length,
      paperAmount: sum(paper),
      hometaxCount: hometax.length,
      hometaxAmount: sum(hometax),
    };
  }, [yearLedger]);

  const ledgerHeader = [
    "일련번호",
    "발급일",
    "귀속연도",
    "구분",
    "기부자구분",
    "성명",
    "주민등록번호",
    "주소",
    "기부유형(코드)",
    "기부기간",
    "현금/헌물",
    "최종 발급금액",
    "원본 집계금액",
    "발급방식",
    "발송이메일",
    "비고",
  ];
  const ledgerRows = () =>
    yearLedger.map(({ record: r, kind, content: fc }) => [
      r.serialNumber,
      kstDateOf(r.issuedAt),
      `${r.year}년`,
      RECEIPT_KIND_LABELS[kind],
      r.donorType === "member" ? "내부 성도" : "외부 후원자",
      fc.donorName,
      residentForOutput(fc.residentId),
      fc.address || "",
      `${fc.donationType}(${donationTypeCode(fc.donationType, settings.donationCode)})`,
      formatPeriod(fc.periodStart, fc.periodEnd),
      contributionFormLabel(fc.contributionForm),
      fc.amount,
      kind === "edited" && typeof r.originalAmount === "number" ? r.originalAmount : "",
      r.channel,
      r.emailedTo || "",
      [fc.itemDescription, fc.note].filter((v) => v && v.trim()).join(" · "),
    ]);

  // 5년 보관용 발급대장 CSV (실제 수정·발급된 최종 내용 그대로)
  const handleExportIssuanceLedgerCsv = () => {
    if (yearLedger.length === 0) {
      showToast(`${selectedYear}년에 발급 완료된 영수증 이력이 아직 없습니다.`);
      return;
    }
    downloadCsv(
      `${settings.shortName}_기부금영수증_발급대장_${selectedYear}.csv`,
      ledgerHeader,
      ledgerRows()
    );
    showToast(
      `${selectedYear}년 발급대장 ${yearLedger.length}건을 저장했습니다.${
        autoFillResidentId ? "" : " (주민등록번호 자동 기입 꺼짐 — 공란)"
      } 파일은 5년간 안전한 곳에 보관해 주세요.`
    );
  };

  // 요약 인쇄 (새 창 A4 — 요약 + 발급대장 전체)
  const handlePrintTaxSummary = () => {
    const w = window.open("", "_blank", "width=1100,height=800");
    if (!w) {
      showToast("팝업이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.");
      return;
    }
    const h = (v: string | number) =>
      String(v)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const t = taxOfficeSummary;
    const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
    const rows = ledgerRows()
      .map(
        (r) =>
          `<tr>${[0, 1, 3, 5, 6, 7, 9, 10, 11, 13, 15]
            .map((i) => `<td${i === 11 ? ' class="num"' : ""}>${h(
              i === 11 ? Number(r[i]).toLocaleString("ko-KR") : r[i]
            )}</td>`)
            .join("")}</tr>`
      )
      .join("");
    w.document.write(`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${h(
      settings.shortName
    )} ${selectedYear}년 기부금 영수증 발급기록</title><style>
      @page { size: A4 landscape; margin: 12mm; }
      body { font-family: 'Pretendard', 'Malgun Gothic', sans-serif; color: #0f172a; font-size: 11px; }
      h1 { font-size: 18px; margin: 0 0 4px; }
      p.sub { margin: 0 0 12px; color: #475569; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; vertical-align: top; }
      th { background: #f1f5f9; }
      td.num { text-align: right; font-variant-numeric: tabular-nums; }
      .summary td { font-size: 12px; }
      .summary th { width: 22%; }
    </style></head><body>
      <h1>${h(settings.officialName)} · ${selectedYear}년 귀속 기부금 영수증 발급기록 (6월 세무서 제출용)</h1>
      <p class="sub">출력일 ${h(kstTodayISO())} · 발급 완료된 최종 기록 기준 (미발급·취소 제외) · 고유번호 ${h(
        settings.registrationNumber
      )}</p>
      <table class="summary">
        <tr><th>총 발급 건수</th><td>${t.count}건 (일반 ${t.standard} / 직접수정 ${t.edited} / 수기 ${t.manual})</td></tr>
        <tr><th>총 발급 합계 금액</th><td>${won(t.amount)}${
          t.inKindCount > 0 ? ` (현금 ${won(t.cashAmount)} / 헌물 ${won(t.inKindAmount)})` : ""
        }</td></tr>
        ${
          t.hometaxCount > 0
            ? `<tr><th>종이·PDF 직접 발급 (세무서 제출 대상)</th><td>${t.paperCount}건 · ${won(
                t.paperAmount
              )}</td></tr><tr><th>홈택스 전자발급 완료</th><td>${t.hometaxCount}건 · ${won(
                t.hometaxAmount
              )}</td></tr>`
            : ""
        }
      </table>
      <br/>
      <table>
        <thead><tr><th>일련번호</th><th>발급일</th><th>구분</th><th>성명</th><th>주민등록번호</th><th>주소</th><th>기부기간</th><th>현금/헌물</th><th>최종 금액</th><th>발급방식</th><th>비고</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="11">발급 기록이 없습니다.</td></tr>'}</tbody>
      </table>
      <script>window.onload = function(){ window.print(); };</script>
    </body></html>`);
    w.document.close();
  };

  // Refresh modal donor reference if issuance state changed while open
  const livePreviewDonor = useMemo(() => {
    if (!previewDonor) return null;
    return (
      aggregatedDonors.find((d) => d.donorKey === previewDonor.donorKey) ??
      previewDonor
    );
  }, [previewDonor, aggregatedDonors]);

  return (
    <div className="space-y-5">
      <ChurchInfoMissingBanner />
      {!settings.sealImageDataUrl && <SealMissingNotice className="px-1" />}
      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {toast}
        </div>
      )}

      {/* 가족 합산 · 명의 안내 접기/펼치기 배너 */}
      <div className="rounded-2xl bg-sky-50/70 border border-sky-200/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFamilyGuide((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-sky-50 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              가족 합산 · 명의 안내 (타인 명의 변경 발급 불가 · 부양가족 공제
              절차)
            </span>
          </div>
          {showFamilyGuide ? (
            <ChevronUp className="w-4 h-4 text-sky-700 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-sky-700 shrink-0" />
          )}
        </button>

        {showFamilyGuide && (
          <div className="px-4 pb-4 pt-1 text-xs text-sky-900/90 space-y-1.5 border-t border-sky-200/60 leading-relaxed">
            <p>
              • <strong>실제 헌금자 명의 발급 원칙</strong>: 세법상 실제
              기부자가 아닌 타인(예: 배우자·자녀) 명의로 영수증을 임의 변경해
              발급할 수 없습니다. 부부·가족 공동명의 헌금은{" "}
              <strong>대표 헌금자 1인</strong> 기준으로 중복 없이 합산됩니다.
            </p>
            <p>
              • <strong>가족 합산 공제 방법</strong>: 배우자나 직계존비속이
              기본공제 소득 요건(연간 소득금액 100만 원 이하)을 충족하는 경우,
              원래 헌금자 명의로 영수증을 정상 발급한 뒤 국세청 홈택스{" "}
              <strong>&apos;부양가족 자료제공 동의&apos;</strong>를 통해
              근로소득자 가족이 합산 공제를 받을 수 있습니다.
            </p>
            <p>
              • <strong>중복 발급 방지</strong>: 국세청 홈택스
              전자기부금영수증으로 발급한 성도에게 PDF 영수증을 이중 제출하지
              않도록 발급 상태를 자동 추적합니다.
            </p>
          </div>
        )}
      </div>

      {/* 상단 컨트롤 & 4 KPI 요약 */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center shrink-0">
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setSelectedKeys([]);
                setRecentHometaxExportKeys([]);
              }}
              className={`${UI_TOOLBAR_DATE_SELECT} bg-slate-50`}
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}년 귀속
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center lg:justify-end gap-2 min-w-0 max-w-full md:shrink-0">
            {canManage && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFillResidentId}
                  onChange={(e) => setAutoFillResidentId(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                />
                주민등록번호 자동 기입
              </label>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => setIsManualOpen(true)}
                className={`${UI_TOOLBAR_BTN} border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-900`}
              >
                <FilePlus2 className={UI_TOOLBAR_ICON} />+ 수기 영수증 작성
              </button>
            )}
            <button
              type="button"
              onClick={handleExportHometaxCsv}
              className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white shadow-sm`}
            >
              <FileSpreadsheet className={UI_TOOLBAR_ICON} />
              홈택스 일괄발급 엑셀(CSV) 추출
              {selectedKeys.length > 0 && ` (${selectedKeys.length}명)`}
            </button>
            <button
              type="button"
              onClick={() => handleMarkHometaxCompleted()}
              disabled={
                selectedKeys.length === 0 &&
                recentHometaxExportKeys.length === 0
              }
              className={`${UI_TOOLBAR_BTN} bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 disabled:opacity-40`}
            >
              <ShieldCheck className={UI_TOOLBAR_ICON} />
              홈택스 전자발급 완료 처리
            </button>
          </div>
        </div>

        {/* 6월 세무서 발급기록용 요약 (실제 발급 완료된 최종 기록 기준) */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-indigo-600" />
              6월 세무서 발급기록용 · {selectedYear}년 귀속
              <span className="font-normal text-indigo-800/70">
                (미발급·취소 제외, 직접수정은 최종 금액)
              </span>
            </p>
            <p className="text-sm text-slate-900">
              총 <strong className="tabular-nums">{taxOfficeSummary.count}건</strong>
              <span className="text-xs text-slate-600">
                {" "}
                (일반 {taxOfficeSummary.standard} / 직접수정{" "}
                {taxOfficeSummary.edited} / 수기 {taxOfficeSummary.manual})
              </span>
              <span className="mx-1.5 text-slate-300">|</span>
              합계{" "}
              <strong className="tabular-nums text-indigo-900">
                {formatKRW(taxOfficeSummary.amount)}
              </strong>
              <span className="text-xs text-slate-600 tabular-nums">
                {" "}
                (현금 {formatKRW(taxOfficeSummary.cashAmount)} · 헌물{" "}
                {formatKRW(taxOfficeSummary.inKindAmount)})
              </span>
            </p>
            {taxOfficeSummary.hometaxCount > 0 && (
              <p className="text-xs text-slate-700">
                종이·PDF 직접 발급(세무서 제출 대상){" "}
                <strong className="tabular-nums">
                  {taxOfficeSummary.paperCount}건 ·{" "}
                  {formatKRW(taxOfficeSummary.paperAmount)}
                </strong>
                <span className="text-slate-500">
                  {" "}
                  / 홈택스 전자발급 완료 {taxOfficeSummary.hometaxCount}건 ·{" "}
                  {formatKRW(taxOfficeSummary.hometaxAmount)}
                </span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportIssuanceLedgerCsv}
              className={`${UI_TOOLBAR_BTN} border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900`}
            >
              <BookMarked className={`${UI_TOOLBAR_ICON} text-indigo-600`} />
              5년 보관용 발급대장 CSV 저장
            </button>
            <button
              type="button"
              onClick={handlePrintTaxSummary}
              className={`${UI_TOOLBAR_BTN} border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900`}
            >
              <Printer className={`${UI_TOOLBAR_ICON} text-indigo-600`} />
              요약 인쇄
            </button>
          </div>
        </div>

        {/* Post-CSV Export One-click Banner */}
        {recentHometaxExportKeys.length > 0 && (
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
            <span>
              방금 추출한{" "}
              <strong>{recentHometaxExportKeys.length}명</strong>을 홈택스에
              업로드하셨다면, 중복 발급 방지를 위해 일괄 완료 처리해 주세요.
            </span>
            <button
              type="button"
              onClick={() => handleMarkHometaxCompleted(recentHometaxExportKeys)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              추출 대상 {recentHometaxExportKeys.length}명 &apos;홈택스 완료&apos;
              반영
            </button>
          </div>
        )}

        {/* 4 Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-300 p-3.5">
            <p className="text-[13px] font-semibold text-slate-500">
              발급 대상자 / 합계
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5">
              {stats.totalDonors}명
            </p>
            <p className="text-xs tabular-nums font-bold text-teal-700 mt-0.5">
              {formatKRW(stats.totalAmount)}
            </p>
          </div>

          <div className="rounded-xl bg-amber-50/60 border border-amber-200/80 p-3.5">
            <p className="text-[13px] font-semibold text-amber-800">미발급</p>
            <p className="text-lg font-extrabold text-amber-950 mt-0.5">
              {stats.unissued}명
            </p>
            <p className="text-[13px] text-amber-700/80 mt-0.5">
              발급 대기 중
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/80 p-3.5">
            <p className="text-[13px] font-semibold text-emerald-800">
              홈택스 전자발급 완료
            </p>
            <p className="text-lg font-extrabold text-emerald-950 mt-0.5">
              {stats.hometax}명
            </p>
            <p className="text-[13px] text-emerald-700/80 mt-0.5">
              국세청 전자기부금 제출
            </p>
          </div>

          <div className="rounded-xl bg-sky-50/60 border border-sky-200/80 p-3.5">
            <p className="text-[13px] font-semibold text-sky-800">
              PDF 발급 완료
            </p>
            <p className="text-lg font-extrabold text-sky-950 mt-0.5">
              {stats.pdf}명
            </p>
            <p className="text-[13px] text-sky-700/80 mt-0.5">
              법정 서식 출력·메일 발송
            </p>
          </div>
        </div>
      </div>

      {/* 필터 & 검색 + 대상자 목록 */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-300 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="기부자명, 이메일 검색..."
                className="rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-3 py-1.5 text-xs text-slate-800 w-52 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 text-[13px] font-semibold">
              {(
                [
                  { id: "all", label: "전체" },
                  { id: "member", label: "내부 성도" },
                  { id: "external", label: "외부 후원자" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDonorTypeFilter(t.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    donorTypeFilter === t.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | ReceiptIssueStatus)
              }
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">발급 상태: 전체</option>
              <option value="미발급">미발급</option>
              <option value="홈택스 전자발급 완료">홈택스 전자발급 완료</option>
              <option value="PDF 발급 완료">PDF 발급 완료</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllUnissued}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              미발급 전체 선택
            </button>
            {selectedKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedKeys([])}
                className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium"
              >
                선택 해제 ({selectedKeys.length})
              </button>
            )}
          </div>
        </div>

        {filteredDonors.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              조건에 해당하는 기부금 영수증 대상자가 없습니다
            </p>
            <p className="text-xs text-slate-400">
              연도나 검색·상태 필터를 확인해 주세요.
            </p>
          </div>
        ) : (
          <>
          {/* 모바일(md 미만): 카드 리스트 — 1줄 이름·상태 / 2줄 이메일·합계 / 3줄 헌금목록·영수증 버튼 */}
          <ul className="md:hidden divide-y divide-slate-200">
            {filteredDonors.map((donor) => {
              const checked = selectedKeys.includes(donor.donorKey);
              const status: ReceiptIssueStatus =
                donor.issuance?.channel ?? "미발급";
              const kind = donor.issuance?.kind ?? "standard";
              const editedAmount =
                kind === "edited"
                  ? donor.issuance?.finalContent?.amount
                  : undefined;
              const shownName =
                kind === "edited"
                  ? donor.issuance?.finalContent?.donorName ?? donor.donorName
                  : donor.donorName;
              const amountShown =
                typeof editedAmount === "number" ? editedAmount : donor.totalAmount;
              return (
                <li
                  key={donor.donorKey}
                  className={`px-3.5 py-3 space-y-2 ${checked ? "bg-teal-50/40" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(donor.donorKey)}
                        className="w-4 h-4 shrink-0 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                      />
                      <span className="truncate text-[15px] font-bold text-slate-900">
                        {shownName}
                      </span>
                      {donor.donorType === "external" && (
                        <span className="shrink-0 whitespace-nowrap text-[11px] font-bold px-1.5 py-px rounded border bg-sky-50 text-sky-800 border-sky-200">
                          외부
                        </span>
                      )}
                      {kind === "manual" && (
                        <span className="shrink-0 whitespace-nowrap text-[11px] font-bold px-1.5 py-px rounded border bg-violet-50 text-violet-800 border-violet-200">
                          수기
                        </span>
                      )}
                      {kind === "edited" && (
                        <span className="shrink-0 whitespace-nowrap text-[11px] font-bold px-1.5 py-px rounded border bg-amber-50 text-amber-900 border-amber-300">
                          직접수정
                        </span>
                      )}
                    </label>
                    <span
                      title={
                        donor.issuance
                          ? `${status} · No.${donor.issuance.serialNumber} · ${kstDateOf(donor.issuance.issuedAt)}`
                          : status
                      }
                      className={`shrink-0 inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-bold px-2 py-0.5 rounded-full border ${
                        status === "홈택스 전자발급 완료"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : status === "PDF 발급 완료"
                          ? "bg-sky-50 text-sky-800 border-sky-200"
                          : "bg-slate-100 text-slate-500 border-slate-300"
                      }`}
                    >
                      {status === "미발급" ? (
                        <AlertTriangle className="w-3 h-3 text-amber-500" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {status === "홈택스 전자발급 완료"
                        ? "전자발급 완료"
                        : status === "PDF 발급 완료"
                        ? "PDF 발급 완료"
                        : "미발급"}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 pl-6">
                    <span className="min-w-0 truncate text-[12px] text-slate-400 tabular-nums">
                      {donor.email ?? ""}
                      {donor.issuance && (
                        <>
                          {donor.email ? " · " : ""}No.{donor.issuance.serialNumber}
                        </>
                      )}
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-[14px] font-bold text-slate-900 tabular-nums">
                      {typeof editedAmount === "number" &&
                        editedAmount !== donor.totalAmount && (
                          <span className="mr-1 text-[11px] font-semibold text-slate-400 line-through">
                            {formatKRW(donor.totalAmount)}
                          </span>
                        )}
                      {formatKRW(amountShown)}
                      <span className="ml-1 text-[12px] font-semibold text-slate-500">
                        ({donor.offeringCount}건)
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pl-6">
                    <button
                      type="button"
                      onClick={() => setLedgerDonor(donor)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[12.5px] font-bold text-slate-700 whitespace-nowrap"
                    >
                      <ListChecks className="w-3.5 h-3.5 text-teal-700" />
                      헌금목록
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDonor(donor)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-bold whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      기부금 영수증
                    </button>
                    {donor.isManual && donor.issuance && canManage && (
                      <button
                        type="button"
                        title="수기 영수증 삭제 (발급 취소)"
                        aria-label="수기 영수증 삭제"
                        onClick={() => {
                          if (
                            window.confirm(
                              `[수기] ${donor.donorName} 영수증(No.${donor.issuance!.serialNumber})을 삭제할까요?\n발급 취소 기록은 재정 감사 로그에 남습니다.`
                            )
                          ) {
                            deleteManualReceipt(donor.issuance!.id);
                            showToast("수기 영수증을 삭제했습니다.");
                          }
                        }}
                        className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {donor.issuance && !donor.isManual && (
                      <button
                        type="button"
                        title="발급 상태 초기화 (미발급으로 되돌리기)"
                        aria-label="발급 상태 초기화"
                        onClick={() => {
                          if (
                            window.confirm(
                              `${donor.donorName} 성도님의 발급 완료 기록을 '미발급'으로 초기화할까요?`
                            )
                          ) {
                            clearReceiptIssuance(selectedYear, donor.donorKey);
                          }
                        }}
                        className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[760px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-300 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredDonors.length > 0 &&
                        filteredDonors.every((d) =>
                          selectedKeys.includes(d.donorKey)
                        )
                      }
                      onChange={toggleSelectAllFiltered}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                    />
                  </th>
                  <th className="py-3 px-3">대표 헌금자 / 구분</th>
                  <th className="py-3 px-3">이메일</th>
                  <th className="py-3 px-3 text-center">헌금 건수</th>
                  <th className="py-3 px-3 text-right">연간 헌금 합계</th>
                  <th className="py-3 px-3 text-center">발급 상태</th>
                  <th className="py-3 px-4 text-right">영수증 · 관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDonors.map((donor) => {
                  const checked = selectedKeys.includes(donor.donorKey);
                  const status: ReceiptIssueStatus =
                    donor.issuance?.channel ?? "미발급";
                  const kind = donor.issuance?.kind ?? "standard";
                  const editedAmount =
                    kind === "edited"
                      ? donor.issuance?.finalContent?.amount
                      : undefined;
                  return (
                    <tr
                      key={donor.donorKey}
                      className={`transition-colors ${
                        checked ? "bg-teal-50/40" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(donor.donorKey)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setLedgerDonor(donor)}
                            title={`${selectedYear}년 헌금 내역 보기`}
                            className="font-bold text-slate-900 whitespace-nowrap underline decoration-slate-300 decoration-dotted underline-offset-4 hover:text-teal-800 hover:decoration-teal-500"
                          >
                            {kind === "edited"
                              ? donor.issuance?.finalContent?.donorName ??
                                donor.donorName
                              : donor.donorName}
                          </button>
                          {kind === "manual" && (
                            <span className="text-[12px] font-bold px-1.5 py-0.5 rounded border bg-violet-50 text-violet-800 border-violet-200">
                              수기
                            </span>
                          )}
                          {kind === "edited" && (
                            <span
                              title={
                                donor.issuance?.finalContent?.note
                                  ? `수정 사유: ${donor.issuance.finalContent.note}`
                                  : "출력 내용을 직접 수정해 발급"
                              }
                              className="text-[12px] font-bold px-1.5 py-0.5 rounded border bg-amber-50 text-amber-900 border-amber-300"
                            >
                              직접수정
                            </span>
                          )}
                          {donor.donorType === "external" && (
                            <span className="text-[12px] font-bold px-1.5 py-0.5 rounded border bg-sky-50 text-sky-800 border-sky-200">
                              외부
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-slate-400 mt-0.5 truncate max-w-[230px]">
                          {donor.categoryBreakdown
                            .map((c) => c.categoryName)
                            .join(" · ")}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {donor.email ? (
                          <span className="tabular-nums">{donor.email}</span>
                        ) : (
                          <span className="text-slate-300">미등록</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center text-xs text-slate-600 tabular-nums">
                        {donor.offeringCount}건
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-extrabold text-slate-900">
                        {typeof editedAmount === "number" &&
                        editedAmount !== donor.totalAmount ? (
                          <div className="flex flex-col items-end">
                            <span>{formatKRW(editedAmount)}</span>
                            <span className="text-[12px] font-semibold text-slate-400 line-through">
                              장부 {formatKRW(donor.totalAmount)}
                            </span>
                          </div>
                        ) : (
                          formatKRW(donor.totalAmount)
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[13px] font-bold px-2.5 py-0.5 rounded-full border ${
                              status === "홈택스 전자발급 완료"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : status === "PDF 발급 완료"
                                ? "bg-sky-50 text-sky-800 border-sky-200"
                                : "bg-slate-100 text-slate-500 border-slate-300"
                            }`}
                          >
                            {status === "미발급" ? (
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            {status}
                          </span>
                          {donor.issuance && (
                            <span className="text-[12px] text-slate-400 tabular-nums">
                              No.{donor.issuance.serialNumber} ·{" "}
                              {kstDateOf(donor.issuance.issuedAt)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDonor(donor)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            기부금 영수증
                          </button>
                          {donor.isManual && donor.issuance && canManage && (
                            <button
                              type="button"
                              title="수기 영수증 삭제 (발급 취소)"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `[수기] ${donor.donorName} 영수증(No.${donor.issuance!.serialNumber})을 삭제할까요?\n발급 취소 기록은 재정 감사 로그에 남습니다.`
                                  )
                                ) {
                                  deleteManualReceipt(donor.issuance!.id);
                                  showToast("수기 영수증을 삭제했습니다.");
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {donor.issuance && !donor.isManual && (
                            <button
                              type="button"
                              title="발급 상태 초기화 (미발급으로 되돌리기)"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `${donor.donorName} 성도님의 발급 완료 기록을 '미발급'으로 초기화할까요?`
                                  )
                                ) {
                                  clearReceiptIssuance(
                                    selectedYear,
                                    donor.donorKey
                                  );
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* 법정 서식 PDF 미리보기 & 이메일 발송 모달 */}
      <ReceiptPreviewModal
        donor={livePreviewDonor}
        year={selectedYear}
        previewSerialNumber={nextSerialPreview}
        onClose={() => setPreviewDonor(null)}
        onIssued={(msg) => showToast(msg)}
        autoFillResidentId={autoFillResidentId && canManage}
        onToggleAutoFill={setAutoFillResidentId}
      />

      {/* 기부자 이름 클릭 → 귀속 연도 헌금 내역 */}
      {ledgerDonor && (
        <DonorOfferingListModal
          donor={ledgerDonor}
          year={selectedYear}
          onClose={() => setLedgerDonor(null)}
        />
      )}

      {/* 수기 영수증 작성 (담임목사·재정 담당자) */}
      {canManage && isManualOpen && (
        <ManualReceiptModal
          isOpen
          defaultYear={selectedYear}
          yearOptions={yearOptions}
          onClose={() => setIsManualOpen(false)}
          onCreated={(record) => {
            setIsManualOpen(false);
            if (record.year !== selectedYear) setSelectedYear(record.year);
            showToast(
              `[수기] ${record.finalContent?.donorName ?? record.donorName} 영수증 No.${record.serialNumber} 발급 — 헌금 장부·통장 잔액에는 합산되지 않습니다.`
            );
            setPreviewDonor(manualRowFromRecord(record));
          }}
        />
      )}
    </div>
  );
}
