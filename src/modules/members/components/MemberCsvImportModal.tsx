"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Info,
  UserPlus,
  X,
} from "lucide-react";
import { getTodayISO, useChurchStore } from "@/lib/mock-store";
import { isNewcomerTeamGroup } from "@/modules/groups";
import { getGroupLabels } from "@/modules/settings/church-labels";
import { useLabelText } from "@/modules/settings/use-church-labels";
import {
  buildBulkInputs,
  buildMemberCsvTemplate,
  decodeCsvBuffer,
  MEMBER_CSV_HEADERS,
  validateMemberCsv,
  type MemberCsvResult,
  type MemberCsvRow,
} from "../member-csv";
import { formatMemberRole, getMemberRoleOptions, UNASSIGNED_GROUP_LABEL } from "../roles";
import { getMemberStatusLabel } from "../types";

interface MemberCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}

type PreviewFilter = "all" | "ready" | "check" | "skipped";

const PREVIEW_LIMIT = 300;

function StateBadge({ row, included }: { row: MemberCsvRow; included: boolean }) {
  const [label, cls] = included
    ? row.notes.length > 0 || row.state === "duplicate"
      ? ["확인 후 등록", "bg-amber-50 text-amber-800 border-amber-200"]
      : ["등록", "bg-emerald-50 text-emerald-700 border-emerald-200"]
    : row.state === "invalid"
    ? ["등록 불가", "bg-rose-50 text-rose-700 border-rose-200"]
    : ["건너뜀", "bg-slate-100 text-slate-600 border-slate-300"];
  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-[12px] font-bold whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

/** 성도 CSV 일괄 등록 (담임목사 전용 · 4-2.50) — 미리보기에서 확인한 뒤에만 저장 */
export function MemberCsvImportModal({ isOpen, onClose, onDone }: MemberCsvImportModalProps) {
  const tx = useLabelText();
  const { members, cellGroups, ministryTeams, settings, addMembersBulk } = useChurchStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [fileText, setFileText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [filter, setFilter] = useState<PreviewFilter>("all");
  const [saving, setSaving] = useState(false);

  // 파일을 고르면 저장하지 않고 검증만 — 그사이 교적이 바뀌면 중복 여부도 다시 계산
  const validated = useMemo(() => {
    if (!isOpen || fileText === null) return null;
    return validateMemberCsv(fileText, {
      members,
      cellGroups,
      ministryTeams,
      roleNames: getMemberRoleOptions(settings),
      settings,
      unassignedLabel: UNASSIGNED_GROUP_LABEL,
      today: getTodayISO(),
    });
  }, [isOpen, fileText, members, cellGroups, ministryTeams, settings]);

  const result: MemberCsvResult | null = validated?.ok ? validated.result : null;
  const errorText = error ?? (validated && !validated.ok ? validated.error : null);

  const rows = useMemo(() => result?.rows ?? [], [result]);
  const isIncluded = (row: MemberCsvRow) =>
    row.state === "ready" || (row.state === "duplicate" && !skipDuplicates);
  const needsCheck = (row: MemberCsvRow) =>
    isIncluded(row) && (row.notes.length > 0 || row.state === "duplicate");
  const bulk = useMemo(
    () =>
      buildBulkInputs(
        rows.filter(
          (r) => r.state === "ready" || (r.state === "duplicate" && !skipDuplicates)
        ),
        members
      ),
    [rows, members, skipDuplicates]
  );

  if (!isOpen) return null;

  const includedCount = bulk.inputs.length;
  const invalidCount = rows.filter((r) => r.state === "invalid").length;
  const duplicateCount = rows.filter((r) => r.state === "duplicate").length;
  const exampleCount = rows.filter((r) => r.state === "example").length;
  const checkCount = rows.filter(needsCheck).length;

  const filtered = rows.filter((r) =>
    filter === "ready"
      ? isIncluded(r) && !needsCheck(r)
      : filter === "check"
      ? needsCheck(r)
      : filter === "skipped"
      ? !isIncluded(r)
      : true
  );

  const close = () => {
    setFileName("");
    setFileText(null);
    setError(null);
    setFilter("all");
    setSkipDuplicates(true);
    setSaving(false);
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleGroup =
      cellGroups.find((g) => !isNewcomerTeamGroup(g))?.name ??
      `1${getGroupLabels(settings).group}`;
    const csv = buildMemberCsvTemplate(
      sampleGroup,
      ministryTeams.map((t) => t.name)
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "성도_일괄등록_양식.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFilter("all");
    setFileName(file.name);
    try {
      if (/\.(xlsx?|xlsm|hwpx?|pdf)$/i.test(file.name)) {
        setFileText(null);
        setError(
          "CSV 파일만 읽을 수 있습니다. 엑셀에서 [다른 이름으로 저장]을 눌러 파일 형식을 'CSV UTF-8(쉼표로 분리)'로 바꿔 저장한 뒤 다시 선택해 주세요."
        );
        return;
      }
      setFileText(decodeCsvBuffer(await file.arrayBuffer()));
    } catch {
      setFileText(null);
      setError("파일을 읽지 못했습니다. 엑셀에서 파일을 닫은 뒤 다시 선택해 주세요.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = () => {
    if (saving || includedCount === 0) return;
    setSaving(true);
    addMembersBulk(bulk.inputs);
    const skipped = rows.length - includedCount;
    onDone(
      `성도 ${includedCount}명을 교적에 등록했습니다.${
        skipped > 0 ? ` (제외한 줄 ${skipped}개)` : ""
      }`
    );
    close();
  };

  const summary: { id: PreviewFilter; label: string; value: number; cls: string }[] = [
    { id: "all", label: "전체", value: rows.length, cls: "text-slate-900" },
    {
      id: "ready",
      label: "바로 등록",
      value: includedCount - checkCount,
      cls: "text-emerald-700",
    },
    { id: "check", label: "확인 필요", value: checkCount, cls: "text-amber-700" },
    {
      id: "skipped",
      label: "제외",
      value: rows.length - includedCount,
      cls: "text-slate-600",
    },
  ];

  const names = (items: { name: string; count: number }[]) =>
    items
      .slice(0, 8)
      .map((i) => `${i.name}(${i.count}명)`)
      .join(", ") + (items.length > 8 ? ` 외 ${items.length - 8}개` : "");

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-csv-title"
        className="w-full max-w-6xl max-h-[94vh] rounded-2xl bg-white shadow-xl border border-slate-300 overflow-hidden flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 border-b border-slate-300 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="member-csv-title" className="text-base font-bold text-slate-900">
                성도 CSV 일괄 등록
              </h2>
              <p className="text-xs text-slate-500 break-keep">
                양식에 명단을 채워 올리면 먼저 미리보기로 확인하고, 마지막 버튼을 눌러야 저장됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-300 p-4 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">1. 양식 내려받기</p>
              <p className="text-xs text-slate-500 break-keep">
                엑셀에서 바로 열립니다. 예시 2줄이 들어 있으며, 지우지 않아도 등록되지 않습니다.
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-sm font-semibold"
              >
                <Download className="w-4 h-4" />
                표준 CSV 양식 다운로드
              </button>
            </div>
            <div className="rounded-xl border border-slate-300 p-4 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">2. 채운 파일 올리기</p>
              <p className="text-xs text-slate-500 break-keep">
                {fileName ? (
                  <>
                    선택한 파일: <strong className="text-slate-700 break-all">{fileName}</strong>
                  </>
                ) : (
                  "파일을 골라도 바로 저장되지 않습니다. 아래에서 먼저 확인합니다."
                )}
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv,.txt"
                onChange={handleFile}
                className="hidden"
                aria-label="CSV 파일 선택"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold"
              >
                <FileUp className="w-4 h-4 text-teal-700" />
                {fileName ? "다른 파일 선택" : "CSV 파일 선택"}
              </button>
            </div>
          </div>

          {errorText && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-semibold text-rose-800 break-keep"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {errorText}
            </p>
          )}

          {!result && !errorText && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5 break-keep">
              <p className="font-bold text-slate-800">작성 방법</p>
              <p>
                칸 순서: {MEMBER_CSV_HEADERS.join(", ")}. <strong>이름</strong>만 필수이고 나머지는
                비워도 됩니다.
              </p>
              <p>
                {tx("소속그룹에는 앱에 만들어 둔 목장 이름을 그대로 적어 주세요.")} 사역팀이 여러
                개면 <strong>찬양팀/주방봉사</strong>처럼 빗금으로 나눕니다.
              </p>
              <p>
                세대주이름과 세대주와의관계(배우자, 자녀 등)를 적으면 가족 연결까지 함께 만들어집니다.
              </p>
            </div>
          )}

          {result && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {summary.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={filter === s.id}
                    onClick={() => setFilter(s.id)}
                    className={`rounded-xl border px-2 sm:px-3.5 py-2.5 text-left transition-colors ${
                      filter === s.id
                        ? "border-teal-600 bg-teal-50/60"
                        : "border-slate-300 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-[12px] font-semibold text-slate-600 whitespace-nowrap">
                      {s.label}
                    </span>
                    <span className={`text-lg sm:text-xl font-bold tabular-nums ${s.cls}`}>
                      {s.value.toLocaleString("ko-KR")}
                      <span className="text-xs font-semibold text-slate-500 ml-0.5">건</span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-3 text-[13px] text-slate-700 space-y-1.5 break-keep empty:hidden">
                {invalidCount > 0 && (
                  <p>
                    <strong>이름이 빈 줄 {invalidCount}건</strong>은 등록되지 않습니다.
                  </p>
                )}
                {duplicateCount > 0 && (
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="mt-0.5 w-4 h-4 shrink-0 rounded border-slate-300 text-teal-700"
                    />
                    <span>
                      <strong>이름과 연락처가 같은 중복 {duplicateCount}건 건너뛰기</strong> (끄면
                      같은 성도가 한 번 더 등록됩니다)
                    </span>
                  </label>
                )}
                {result.unknownGroups.length > 0 && (
                  <p>
                    <strong>{tx("앱에 없는 목장 이름")}</strong>: {names(result.unknownGroups)}. 이대로
                    등록하면 미배정으로 들어갑니다. 먼저 교회 설정의 조직 관리에서 같은 이름으로
                    만들고 다시 올리면 바로 배정됩니다.
                  </p>
                )}
                {result.unknownTeams.length > 0 && (
                  <p>
                    <strong>앱에 없는 사역팀</strong>: {names(result.unknownTeams)}. 사역팀만 빼고
                    등록합니다.
                  </p>
                )}
                {result.unknownRoles.length > 0 && (
                  <p>
                    <strong>직분 목록에 없는 직분</strong>: {names(result.unknownRoles)}. 적힌 그대로
                    등록합니다.
                  </p>
                )}
                {bulk.unlinked.length > 0 && (
                  <p>
                    <strong>세대주를 잇지 못한 성도 {bulk.unlinked.length}명</strong>:{" "}
                    {bulk.unlinked.slice(0, 5).join(", ")}
                    {bulk.unlinked.length > 5 ? ` 외 ${bulk.unlinked.length - 5}명` : ""}. 등록한 뒤
                    성도 수정에서 가족을 연결할 수 있습니다.
                  </p>
                )}
                {result.ignoredHeaders.length > 0 && (
                  <p>
                    <strong>읽지 않은 칸</strong>: {result.ignoredHeaders.slice(0, 8).join(", ")}
                  </p>
                )}
                {exampleCount > 0 && <p>양식의 예시 줄 {exampleCount}건은 자동으로 제외했습니다.</p>}
              </div>

              <div className="rounded-xl border border-slate-300 overflow-x-auto">
                <table className="w-full min-w-[920px] text-[13px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr className="text-left">
                      <th className="px-2.5 py-2 w-12 text-right whitespace-nowrap">줄</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">처리</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">이름</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">성별</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">연락처</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">직분</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">상태</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">{tx("목장")}</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">생년월일</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">세대주</th>
                      <th className="px-2.5 py-2">안내</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filtered.slice(0, PREVIEW_LIMIT).map((row) => {
                      const on = isIncluded(row);
                      return (
                        <tr key={row.line} className={on ? "" : "bg-slate-50/70 text-slate-500"}>
                          <td className="px-2.5 py-2 text-right tabular-nums text-slate-400">
                            {row.line}
                          </td>
                          <td className="px-2.5 py-2">
                            <StateBadge row={row} included={on} />
                          </td>
                          <td className="px-2.5 py-2 font-bold whitespace-nowrap">
                            {row.member.name || "(빈칸)"}
                          </td>
                          <td className="px-2.5 py-2">{row.member.gender}</td>
                          <td className="px-2.5 py-2 tabular-nums whitespace-nowrap">
                            {row.member.phone || "-"}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">{formatMemberRole(row.member)}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {getMemberStatusLabel(row.member.status)}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">{row.groupLabel}</td>
                          <td className="px-2.5 py-2 tabular-nums whitespace-nowrap">
                            {row.member.birthDate
                              ? `${row.member.birthDate}${
                                  row.member.birthCalendar === "음력" ? " (음)" : ""
                                }`
                              : "-"}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">{row.headLabel || "-"}</td>
                          <td className="px-2.5 py-2 text-[12.5px] text-slate-600 min-w-[200px] break-keep">
                            {[row.reason, ...row.notes].filter(Boolean).join(" · ") || "-"}
                          </td>
                        </tr>
                      );
                    })}
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={11} className="px-3 py-8 text-center text-slate-400">
                          해당하는 줄이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filtered.length > PREVIEW_LIMIT && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  미리보기는 {PREVIEW_LIMIT}줄까지만 보여 줍니다. 등록은 전체 {includedCount}명 모두
                  진행됩니다.
                </p>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-300">
          {result && (
            <span className="mr-auto inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {includedCount.toLocaleString("ko-KR")}명 등록 예정
            </span>
          )}
          <button
            type="button"
            onClick={close}
            className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={includedCount === 0 || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" />
            확인 후 일괄 등록
          </button>
        </div>
      </div>
    </div>
  );
}
