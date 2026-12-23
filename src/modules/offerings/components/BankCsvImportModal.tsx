"use client";

import React, { useState } from "react";
import {
  X,
  Upload,
  Check,
  FileSpreadsheet,
  AlertCircle,
} from "lucide-react";
import {
  formatKRW,
  getDefaultBankAccountId,
  getOfferingCategoryKind,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import type { DonorType, OfferingRecord } from "../types";
import {
  inferOfferingInputMode,
  pickSeasonalForDate,
} from "@/modules/settings/account-structure";
import { decodeCsvBuffer, parseCsv, parseCsvDate } from "@/modules/members/member-csv";

interface ParsedCsvRow {
  rowId: string;
  selected: boolean;
  date: string;
  rawDescription: string;
  amount: number;
  donorType: DonorType;
  memberId?: string;
  externalDonorId?: string;
  donorName: string;
  categoryId: string;
  accountId: string;
  confidence: "자동매칭" | "외부매칭" | "확인필요";
}

interface BankCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: (count: number) => void;
}

export function BankCsvImportModal({
  isOpen,
  onClose,
  onImported,
}: BankCsvImportModalProps) {
  const {
    members,
    externalDonors,
    settings,
    addExternalDonor,
    addOfferingsBulk,
    guardFinanceDates,
  } = useChurchStore();

  const [rows, setRows] = useState<ParsedCsvRow[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const defaultAccountId = getDefaultBankAccountId(settings.bankAccounts);

  if (!isOpen) return null;

  const guessCategory = (desc: string, isoDate: string): string => {
    const clean = desc.replace(/\s+/g, "");
    // 숨김 항목은 자동 추천에서 제외
    const cats = settings.offeringCategories.filter((c) => !c.isHidden);
    const findByKeyword = (kw: string) =>
      cats.find((c) => c.name.includes(kw))?.id;
    const seasonalCats = cats.filter(
      (c) => inferOfferingInputMode(c, getOfferingCategoryKind(c)) === "seasonal"
    );

    if (clean.includes("십일") || clean.includes("11조")) {
      return findByKeyword("십일") ?? cats[0]?.id ?? "off-tithe";
    }
    if (clean.includes("감사")) {
      return findByKeyword("감사") ?? cats[0]?.id ?? "off-thanks";
    }
    if (clean.includes("선교") || clean.includes("후원") || clean.includes("라면")) {
      return findByKeyword("선교") ?? cats[0]?.id ?? "off-mission";
    }
    if (
      clean.includes("절기") ||
      clean.includes("성탄") ||
      clean.includes("추수") ||
      clean.includes("부활") ||
      clean.includes("맥추")
    ) {
      const named =
        (clean.includes("성탄") && findByKeyword("성탄")) ||
        (clean.includes("추수") && findByKeyword("추수")) ||
        (clean.includes("부활") && findByKeyword("부활")) ||
        (clean.includes("맥추") && findByKeyword("맥추")) ||
        undefined;
      return (
        named ??
        pickSeasonalForDate(seasonalCats, isoDate)?.id ??
        findByKeyword("절기") ??
        cats[0]?.id ??
        "off-sunday"
      );
    }
    if (clean.includes("건축")) {
      return findByKeyword("건축") ?? cats[0]?.id ?? "off-building";
    }
    // 주정헌금(구 주일헌금): 확정 ID 우선 → '총회주일' 등 다른 항목으로 잘못 붙지 않게
    const sundayCatId =
      cats.find((c) => c.id === "off-sunday")?.id ??
      findByKeyword("주정") ??
      findByKeyword("주일헌금");
    if (clean.includes("주일") || clean.includes("주정")) {
      return sundayCatId ?? cats[0]?.id ?? "off-sunday";
    }
    return sundayCatId ?? cats[0]?.id ?? "off-sunday";
  };

  const parseCsvText = (csvText: string) => {
    setErrorMsg(null);
    // 따옴표 안의 쉼표("550,000")가 칸을 나누지 않도록 공용 CSV 분리 사용
    const lines = parseCsv(csvText)
      .map((cols) => cols.map((c) => c.trim()))
      .filter((cols) => cols.some(Boolean));

    if (lines.length === 0) {
      setErrorMsg("읽을 수 있는 CSV 데이터가 없습니다.");
      return;
    }

    const parsed: ParsedCsvRow[] = [];

    lines.forEach((cols, idx) => {
      const line = cols.join(",");
      // Skip header line
      if (
        idx === 0 &&
        (line.includes("일자") ||
          line.includes("날짜") ||
          line.includes("적요") ||
          line.toLowerCase().includes("date"))
      ) {
        return;
      }

      if (cols.length < 3) return;

      // 시각이 붙은 거래일시(2026.12.13 09:10)도 날짜만 읽기
      const rawDate = cols[0].match(/\d{4}[-./]\d{1,2}[-./]\d{1,2}|^\d{8}/)?.[0] ?? "";
      const date = parseCsvDate(rawDate) ?? getTodayISO();
      const desc = cols[1] || "";
      const amount = Number(cols[2].replace(/[^0-9]/g, "")) || 0;
      if (amount <= 0) return;

      const cleanDesc = desc.replace(/\s+/g, "");
      const categoryId = guessCategory(cleanDesc, date);

      // 1) 무명 판별
      if (cleanDesc.includes("무명") || cleanDesc.includes("이름없음")) {
        parsed.push({
          rowId: `csv-${idx}-${Date.now()}`,
          selected: true,
          date,
          rawDescription: desc,
          amount,
          donorType: "anonymous",
          donorName: "무명",
          categoryId,
          accountId: defaultAccountId,
          confidence: "자동매칭",
        });
        return;
      }

      // 2) 내부 성도 이름 포함 여부 매칭
      const matchedMember = members.find(
        (m) => m.name.length >= 2 && cleanDesc.includes(m.name)
      );
      if (matchedMember) {
        parsed.push({
          rowId: `csv-${idx}-${Date.now()}`,
          selected: true,
          date,
          rawDescription: desc,
          amount,
          donorType: "member",
          memberId: matchedMember.id,
          donorName: matchedMember.name,
          categoryId,
          accountId: defaultAccountId,
          confidence: "자동매칭",
        });
        return;
      }

      // 3) 외부 헌금자 주소록 매칭
      const matchedExternal = externalDonors.find(
        (ed) => ed.name.length >= 2 && cleanDesc.includes(ed.name)
      );
      if (matchedExternal) {
        parsed.push({
          rowId: `csv-${idx}-${Date.now()}`,
          selected: true,
          date,
          rawDescription: desc,
          amount,
          donorType: "external",
          externalDonorId: matchedExternal.id,
          donorName: matchedExternal.name,
          categoryId,
          accountId: defaultAccountId,
          confidence: "외부매칭",
        });
        return;
      }

      // 4) 미매칭 -> 적요 앞 3글자 추출 후 외부인으로 추천(확인필요)
      const guessedName =
        cleanDesc
          .replace(
            /(십일조|주정헌금|주일헌금|감사헌금|선교헌금|절기헌금|건축헌금|헌금|십일|감사|선교|후원|주일|성탄|절기)/g,
            ""
          )
          .slice(0, 6) || cleanDesc.slice(0, 4);

      parsed.push({
        rowId: `csv-${idx}-${Date.now()}`,
        selected: true,
        date,
        rawDescription: desc,
        amount,
        donorType: "external",
        donorName: guessedName || "외부헌금자",
        categoryId,
        accountId: defaultAccountId,
        confidence: "확인필요",
      });
    });

    if (parsed.length === 0) {
      setErrorMsg(
        "CSV에서 유효한 입금 행(날짜, 적요, 입금액)을 찾지 못했습니다."
      );
      return;
    }

    setRows(parsed);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      parseCsvText(decodeCsvBuffer(reader.result as ArrayBuffer));
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const updateRow = (rowId: string, patch: Partial<ParsedCsvRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r))
    );
  };

  const selectedRows = rows.filter((r) => r.selected);
  const selectedSum = selectedRows.reduce((s, r) => s + r.amount, 0);

  const handleConfirmImport = () => {
    if (selectedRows.length === 0) return;
    // 결재 완료(확인 잠금)된 달이 섞여 있으면 CSV 일괄 입력 전체 차단
    if (guardFinanceDates(selectedRows.map((r) => r.date))) return;

    const payloads: Omit<OfferingRecord, "id" | "createdAt">[] =
      selectedRows.map((row) => {
        const cat = settings.offeringCategories.find(
          (c) => c.id === row.categoryId
        );
        let extId = row.externalDonorId;
        if (row.donorType === "external" && !extId) {
          const existingExt =
            externalDonors.find((e) => e.name === row.donorName) ??
            externalDonors.find((e) => (e.previousNames ?? []).includes(row.donorName));
          if (existingExt) {
            extId = existingExt.id;
          } else {
            const createdExt = addExternalDonor({
              name: row.donorName,
              memo: `계좌 CSV 자동 등록 (${row.rawDescription})`,
            });
            extId = createdExt.id;
          }
        }

        return {
          date: row.date,
          donorType: row.donorType,
          memberId: row.donorType === "member" ? row.memberId : undefined,
          externalDonorId: row.donorType === "external" ? extId : undefined,
          donorName: row.donorType === "anonymous" ? "무명" : row.donorName,
          categoryId: row.categoryId,
          categoryName: cat?.name ?? "주정헌금",
          method: "계좌",
          accountId: row.accountId,
          amount: row.amount,
          memo: `계좌 (${row.rawDescription})`,
        };
      });

    addOfferingsBulk(payloads);
    onImported(payloads.length);
    setRows([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                계좌 입금(CSV) 자동 매칭
              </h2>
              <p className="text-xs text-slate-500">
                은행 입금 CSV의 적요(예: 홍길동십일조)를 분석해 성도와 헌금
                항목을 자동 추천합니다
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

        {/* 은행 CSV 업로드 바 (테스트용 샘플 불러오기는 운영 장부 오염 방지를 위해 제거, 4-2.38) */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs">
              <Upload className="w-3.5 h-3.5" />
              은행 CSV 파일 선택
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <span className="text-xs text-slate-500">
            모든 계좌 입금은 기본 주통장으로 자동 귀속됩니다
          </span>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </div>
        )}

        {/* Preview Table */}
        <div className="flex-1 overflow-auto p-5">
          {rows.length === 0 ? (
            <div className="py-12 text-center space-y-2 border-2 border-dashed border-slate-300 rounded-2xl">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                은행에서 내려받은 입금 내역 CSV 파일을 선택해 주세요
              </p>
              <p className="text-xs text-slate-400">
                형식: 거래일자, 적요, 입금액 (예: 2026-12-13, 김민수십일조,
                550000)
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-300 rounded-xl">
              <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-300 text-slate-500 font-semibold">
                    <th className="py-2.5 px-3 w-10 text-center">선택</th>
                    <th className="py-2.5 px-3">날짜 / 적요</th>
                    <th className="py-2.5 px-3">추천 매칭</th>
                    <th className="py-2.5 px-3">헌금자 구분 · 이름</th>
                    <th className="py-2.5 px-3">헌금 항목</th>
                    <th className="py-2.5 px-3 text-right">금액</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((row) => (
                    <tr
                      key={row.rowId}
                      className={row.selected ? "bg-white" : "bg-slate-50/70 opacity-60"}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(e) =>
                            updateRow(row.rowId, { selected: e.target.checked })
                          }
                          className="rounded border-slate-300 text-teal-600"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">
                          {row.rawDescription}
                        </p>
                        <p className="text-[13px] text-slate-400">{row.date}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block text-[12px] font-bold px-2 py-0.5 rounded-full ${
                            row.confidence === "자동매칭"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : row.confidence === "외부매칭"
                              ? "bg-sky-50 text-sky-700 border border-sky-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {row.confidence}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={row.donorType}
                            onChange={(e) => {
                              const nextType = e.target.value as DonorType;
                              updateRow(row.rowId, {
                                donorType: nextType,
                                donorName:
                                  nextType === "anonymous" ? "무명" : row.donorName,
                              });
                            }}
                            className="rounded-lg border border-slate-300 px-2 py-1 text-[13px] bg-white"
                          >
                            <option value="member">내부</option>
                            <option value="external">외부</option>
                            <option value="anonymous">무명</option>
                          </select>
                          {row.donorType !== "anonymous" && (
                            <input
                              type="text"
                              value={row.donorName}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  donorName: e.target.value,
                                })
                              }
                              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-800"
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.categoryId}
                          onChange={(e) =>
                            updateRow(row.rowId, { categoryId: e.target.value })
                          }
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white font-medium text-slate-800"
                        >
                          {settings.offeringCategories
                            .filter((cat) => !cat.isHidden || cat.id === row.categoryId)
                            .map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                        {formatKRW(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-300 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            선택{" "}
            <strong className="text-slate-900">{selectedRows.length}건</strong>{" "}
            · 합계{" "}
            <strong className="text-teal-700 text-sm">
              {formatKRW(selectedSum)}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={selectedRows.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors shadow-sm"
            >
              <Check className="w-4 h-4" />
              선택 내역 일괄 등록
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
