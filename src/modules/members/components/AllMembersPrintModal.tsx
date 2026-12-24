"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Printer,
  Download,
  ClipboardCheck,
  Columns2,
  Rows3,
  RotateCcw,
  ChevronDown,
} from "lucide-react";
import {
  formatDotDate,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import type { Member } from "../types";
import { getRegistryName } from "@/modules/settings/types";
import { UI_TOOLBAR_BTN, UI_TOOLBAR_ICON } from "@/lib/ui-tokens";

interface AllMembersRosterPanelProps {
  mode?: "modal" | "page";
  onClose?: () => void;
}

interface AllMembersPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RosterScope = "all_active" | "congregational" | "officers";
type RosterSort = "name" | "group" | "role";
type RosterLayout = "two_col" | "one_col";

interface ColumnSelection {
  rowNum: boolean;
  name: boolean;
  role: boolean;
  group: boolean;
  phone: boolean;
  baptism: boolean;
  birthDate: boolean;
  address: boolean;
  teams: boolean;
  checkBox: boolean;
  noteBlank: boolean;
}

const DEFAULT_COLUMNS: ColumnSelection = {
  rowNum: false,
  name: true,
  role: true,
  group: false,
  phone: false,
  baptism: false,
  birthDate: false,
  address: false,
  teams: false,
  checkBox: true,
  noteBlank: false,
};

import {
  formatMemberRole,
  getMemberRoleOptions,
  getMemberRoleRank,
  isOfficerRole,
  isRetiredMember,
} from "../roles";
import { useLabelText } from "@/modules/settings/use-church-labels";

// 제직회용 대상 = 교회 설정 > 직분 관리의 '제직회 포함' 직분 (값이 없으면 안수집사 · 시무집사 등 기본 제직)
//  · 성도 정보에서 은퇴로 표시한 성도는 빼고, `은퇴자 포함`을 켰을 때만 넣음

/** 문서 제목 원클릭 예시 — 교단마다 부르는 회의 이름이 달라 자유롭게 고쳐 쓸 수 있음 */
const ROSTER_TITLE_PRESETS = [
  "제직회 회원 명부",
  "공동의회 회원 명부",
  "구역회 명부",
  "사무처리회 명부",
];

export function AllMembersRosterPanel({
  mode = "page",
  onClose,
}: AllMembersRosterPanelProps) {
  const tx = useLabelText();
  const { members, cellGroups, ministryTeams, settings } = useChurchStore();

  const [scope, setScope] = useState<RosterScope>("all_active");
  const [includeAbsentees, setIncludeAbsentees] = useState<boolean>(false);
  const [includeRetired, setIncludeRetired] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<RosterSort>("name");
  const [layout, setLayout] = useState<RosterLayout>("two_col");
  const [cols, setCols] = useState<ColumnSelection>(DEFAULT_COLUMNS);

  const getDefaultTitle = (nextScope: RosterScope) => {
    const church = settings.shortName || "우리교회";
    if (nextScope === "congregational") return `${church} 공동의회 회원 출석 명부`;
    if (nextScope === "officers") return `${church} 제직회 회원 출석 명부`;
    return `${church} 전교인 명부`;
  };

  // 명부에 넣을 직분 직접 선택 — null이면 위 대상 범위(프리셋) 그대로
  const [customRoles, setCustomRoles] = useState<string[] | null>(null);
  // 직분 세부 선택 줄 — 평소에는 접어 두고, 교단별 예외가 있을 때만 펼쳐서 사용
  const [showRolePicker, setShowRolePicker] = useState<boolean>(false);
  const roleOptions = useMemo(
    () => getMemberRoleOptions(settings, members),
    [settings, members]
  );
  const presetRoles =
    scope === "officers" ? roleOptions.filter((r) => isOfficerRole(r, settings)) : roleOptions;
  const checkedRoles = customRoles ?? presetRoles;
  const toggleRole = (role: string) =>
    setCustomRoles(
      checkedRoles.includes(role)
        ? checkedRoles.filter((r) => r !== role)
        : roleOptions.filter((r) => r === role || checkedRoles.includes(r))
    );

  const [docTitle, setDocTitle] = useState<string>(() =>
    getDefaultTitle("all_active")
  );
  const [isCustomTitle, setIsCustomTitle] = useState<boolean>(false);
  const [docDate, setDocDate] = useState<string>(() => getTodayISO());

  const handleScopeChange = (nextScope: RosterScope) => {
    setScope(nextScope);
    setCustomRoles(null);
    setShowRolePicker(false);
    if (!isCustomTitle) {
      setDocTitle(getDefaultTitle(nextScope));
    }
  };

  const toggleCol = (key: keyof ColumnSelection) => {
    setCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (
        !next.name &&
        !next.role &&
        !next.group &&
        !next.phone &&
        !next.checkBox
      ) {
        next.name = true;
      }
      if ((key === "address" || key === "teams") && next[key]) {
        setLayout("one_col");
      }
      return next;
    });
  };

  const handleResetColumns = () => {
    setCols(DEFAULT_COLUMNS);
    setLayout("two_col");
  };

  const groupIndexMap = useMemo(() => {
    const map = new Map<string, { idx: number; name: string }>();
    cellGroups.forEach((g, idx) => {
      map.set(g.id, { idx, name: g.name });
    });
    return map;
  }, [cellGroups]);

  const getMemberGroupLabel = (m: Member): string => {
    if (m.status === "새가족") return "새가족";
    if (m.status === "장결자") {
      const prev = m.previousGroupId
        ? groupIndexMap.get(m.previousGroupId)?.name
        : undefined;
      return prev ? `장결(${prev})` : "장결자";
    }
    if (m.status === "해외·기타") return "해외·기타";
    return groupIndexMap.get(m.cellGroupId)?.name ?? "-";
  };

  // 대상 범위에 드는 성도 (제직회용은 은퇴자까지 포함한 상태 — 은퇴자를 빼는 것은 아래에서)
  const scopeMembers = useMemo(() => {
    return members.filter((m) => {
      if (
        m.status === "소천" ||
        m.status === "이명/휴적" ||
        m.status === "미정착(방문종료)"
      ) {
        return false;
      }
      if (m.status === "장결자" && !includeAbsentees) {
        return false;
      }

      if (
        scope === "congregational" &&
        m.baptismType !== "세례" &&
        m.baptismType !== "입교"
      ) {
        return false;
      }
      if (customRoles) return customRoles.includes((m.role ?? "").trim());
      if (scope === "officers") {
        return isOfficerRole(m.role, settings);
      }
      return true;
    });
  }, [members, includeAbsentees, scope, customRoles, settings]);

  // 제직회용에서 은퇴로 표시된 인원 (0명이면 `은퇴자 포함` 칸을 보이지 않음)
  const retiredCount =
    scope === "officers" ? scopeMembers.filter(isRetiredMember).length : 0;

  const filteredAndSorted = useMemo(() => {
    const base =
      scope === "officers" && !includeRetired
        ? scopeMembers.filter((m) => !isRetiredMember(m))
        : scopeMembers;

    return [...base].sort((a, b) => {
      if (sortBy === "role") {
        const rDiff =
          getMemberRoleRank(a, settings) - getMemberRoleRank(b, settings);
        if (rDiff !== 0) return rDiff;
        return a.name.localeCompare(b.name, "ko");
      }
      if (sortBy === "group") {
        const getGroupOrder = (m: Member) => {
          if (m.status === "새가족") return 900;
          if (m.status === "장결자") return 950;
          if (m.status === "해외·기타") return 960;
          return groupIndexMap.get(m.cellGroupId)?.idx ?? 800;
        };
        const gDiff = getGroupOrder(a) - getGroupOrder(b);
        if (gDiff !== 0) return gDiff;
        return a.name.localeCompare(b.name, "ko");
      }
      return a.name.localeCompare(b.name, "ko");
    });
  }, [scopeMembers, includeRetired, scope, sortBy, groupIndexMap, settings]);

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    if (mode === "modal") {
      document.body.classList.add("printing-roster");
      const cleanup = () => {
        document.body.classList.remove("printing-roster");
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      window.print();
      setTimeout(cleanup, 1500);
    } else {
      window.print();
    }
  };

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const headers: string[] = [];
    if (cols.rowNum) headers.push("번호");
    if (cols.name) headers.push("이름");
    if (cols.role) headers.push("직분");
    if (cols.group) headers.push(tx("소속 목장"));
    if (cols.phone) headers.push("연락처");
    if (cols.baptism) headers.push("세례 구분");
    if (cols.birthDate) headers.push("생년월일");
    if (cols.address) headers.push("집주소");
    if (cols.teams) headers.push("사역팀");
    if (cols.checkBox) headers.push("출석 체크");
    if (cols.noteBlank) headers.push("비고/서명");

    const lines = [headers.map(esc).join(",")];
    filteredAndSorted.forEach((m, idx) => {
      const row: (string | number)[] = [];
      if (cols.rowNum) row.push(idx + 1);
      if (cols.name) row.push(m.name);
      if (cols.role) row.push(formatMemberRole(m));
      if (cols.group) row.push(getMemberGroupLabel(m));
      if (cols.phone) row.push(m.phone || "-");
      if (cols.baptism) row.push(m.baptismType || "미세례");
      if (cols.birthDate) {
        row.push(
          m.birthDate
            ? `${formatDotDate(m.birthDate)} (${m.birthCalendar ?? "양력"})`
            : "-"
        );
      }
      if (cols.address) row.push(m.address || "-");
      if (cols.teams) {
        // 사역팀 관리 순서대로
        const names = ministryTeams
          .filter((t) => m.ministryTeamIds.includes(t.id))
          .map((t) => t.name)
          .join("·");
        row.push(names || "-");
      }
      if (cols.checkBox) row.push("□");
      if (cols.noteBlank) row.push("");
      lines.push(row.map(esc).join(","));
    });

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${docTitle.replace(/\s+/g, "_")}_${docDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const halfIndex = Math.ceil(filteredAndSorted.length / 2);
  const leftRows = filteredAndSorted.slice(0, halfIndex);
  const rightRows = filteredAndSorted.slice(halfIndex);

  const renderRosterTable = (rows: Member[], startNumber: number) => (
    <table className="w-full border-collapse border border-slate-400 text-xs print:text-[11px]">
      <thead>
        <tr className="bg-slate-100 text-slate-800">
          {cols.rowNum && (
            <th className="border border-slate-400 py-1.5 px-1.5 text-center w-9 whitespace-nowrap">
              번호
            </th>
          )}
          {cols.name && (
            <th className="border border-slate-400 py-1.5 px-2 text-left whitespace-nowrap">
              이름
            </th>
          )}
          {cols.role && (
            <th className="border border-slate-400 py-1.5 px-2 text-center whitespace-nowrap">
              직분
            </th>
          )}
          {cols.group && (
            <th className="border border-slate-400 py-1.5 px-2 text-center whitespace-nowrap">
              {tx("목장")}
            </th>
          )}
          {cols.phone && (
            <th className="border border-slate-400 py-1.5 px-2 text-center whitespace-nowrap">
              연락처
            </th>
          )}
          {cols.baptism && (
            <th className="border border-slate-400 py-1.5 px-2 text-center whitespace-nowrap">
              세례
            </th>
          )}
          {cols.birthDate && (
            <th className="border border-slate-400 py-1.5 px-2 text-center whitespace-nowrap">
              생년월일
            </th>
          )}
          {cols.address && (
            <th className="border border-slate-400 py-1.5 px-2 text-left">
              집주소
            </th>
          )}
          {cols.teams && (
            <th className="border border-slate-400 py-1.5 px-2 text-left">
              사역팀
            </th>
          )}
          {cols.checkBox && (
            <th className="border border-slate-400 py-1.5 px-2 text-center w-14 whitespace-nowrap">
              출석
            </th>
          )}
          {cols.noteBlank && (
            <th className="border border-slate-400 py-1.5 px-2 text-center w-24 whitespace-nowrap">
              비고 · 서명
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td
              colSpan={11}
              className="border border-slate-300 py-6 text-center text-slate-400"
            >
              해당 조건의 성도가 없습니다.
            </td>
          </tr>
        ) : (
          rows.map((m, i) => {
            const teamLabels = ministryTeams
              .filter((t) => m.ministryTeamIds.includes(t.id))
              .map((t) => t.name)
              .join(", ");
            return (
              <tr key={m.id} className="bg-white">
                {cols.rowNum && (
                  <td className="border border-slate-300 py-1.5 px-1.5 text-center tabular-nums text-slate-600">
                    {startNumber + i}
                  </td>
                )}
                {cols.name && (
                  <td className="border border-slate-300 py-1.5 px-2 font-bold text-slate-900 whitespace-nowrap">
                    {m.name}
                  </td>
                )}
                {cols.role && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center text-slate-700 whitespace-nowrap">
                    {formatMemberRole(m)}
                  </td>
                )}
                {cols.group && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center text-slate-700 whitespace-nowrap">
                    {getMemberGroupLabel(m)}
                  </td>
                )}
                {cols.phone && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center tabular-nums text-slate-700 whitespace-nowrap">
                    {m.phone || "-"}
                  </td>
                )}
                {cols.baptism && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center text-slate-700 whitespace-nowrap">
                    {m.baptismType || "미세례"}
                  </td>
                )}
                {cols.birthDate && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center tabular-nums text-slate-700 whitespace-nowrap">
                    {m.birthDate ? formatDotDate(m.birthDate) : "-"}
                  </td>
                )}
                {cols.address && (
                  <td className="border border-slate-300 py-1.5 px-2 text-slate-700">
                    {m.address || "-"}
                  </td>
                )}
                {cols.teams && (
                  <td className="border border-slate-300 py-1.5 px-2 text-slate-700">
                    {teamLabels || "-"}
                  </td>
                )}
                {cols.checkBox && (
                  <td className="border border-slate-300 py-1.5 px-2 text-center">
                    <span className="inline-block w-3.5 h-3.5 border border-slate-500 rounded-[2px] align-middle" />
                  </td>
                )}
                {cols.noteBlank && (
                  <td className="border border-slate-300 py-1.5 px-2" />
                )}
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );

  // 인쇄 머리 회색 줄: 직분을 몇 개 골랐는지(`직분 N종 선택`)는 적지 않고,
  // 5개 이하로 직접 고른 경우에만 그 직분 이름을 보여 줌
  const customRoleLabel = customRoles
    ? customRoles.length === 0
      ? "직분 선택 없음"
      : customRoles.length <= 5
      ? customRoles.join("·")
      : ""
    : "";
  const presetScopeLabel =
    scope === "congregational"
      ? "공동의회 회원 (세례·입교)"
      : scope === "officers"
      ? "제직회 회원"
      : "전체 활동 성도";
  const scopeLabel = customRoles
    ? scope === "congregational"
      ? ["세례·입교", customRoleLabel].filter(Boolean).join(" · ")
      : customRoleLabel || presetScopeLabel
    : presetScopeLabel;

  const sortLabel =
    sortBy === "role" ? "직분별순" : sortBy === "group" ? tx("목장순") : "가나다순";

  const COLUMN_OPTIONS: { key: keyof ColumnSelection; label: string }[] = [
    { key: "name", label: "이름" },
    { key: "role", label: "직분" },
    { key: "checkBox", label: "출석 체크칸(빈칸)" },
    { key: "rowNum", label: "번호(연번)" },
    { key: "group", label: tx("소속 목장") },
    { key: "phone", label: "연락처" },
    { key: "baptism", label: "세례 구분" },
    { key: "birthDate", label: "생년월일" },
    { key: "address", label: "집주소" },
    { key: "teams", label: "사역팀" },
    { key: "noteBlank", label: "비고/서명란(빈칸)" },
  ];

  const isModal = mode === "modal";

  return (
    <div
      className={
        isModal
          ? "w-full max-w-5xl rounded-2xl bg-slate-100 shadow-2xl border border-slate-300 overflow-hidden max-lg:overflow-y-auto max-h-[93vh] flex flex-col roster-modal-shell"
          : "space-y-4"
      }
    >
      {/* 상단 헤더 + 컨트롤 (인쇄 시 숨김) */}
      <div
        className={
          isModal
            ? "contents"
            : "no-print bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden"
        }
      >
        <div className="no-print bg-white px-5 py-3.5 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                전교인 명단 맞춤 인쇄 (공동의회 · 제직회 출석체크용)
              </h2>
              <p className="text-xs text-slate-500">
                대상 범위와 인쇄 열을 자유롭게 선택해 A4 1장(2단 명부) 또는 일반 표로 출력합니다
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className={`${UI_TOOLBAR_BTN} bg-slate-900 hover:bg-slate-800 text-white shadow-2xs`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              A4 인쇄 / PDF 저장
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white shadow-2xs`}
            >
              <Download className={UI_TOOLBAR_ICON} />
              CSV 다운로드
            </button>
            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* 맞춤 설정 컨트롤 패널 */}
        <div
          className={`no-print bg-white px-5 py-3.5 space-y-3 text-xs shrink-0 ${
            isModal ? "border-b border-slate-300" : ""
          }`}
        >
          {/* 1줄: 대상 범위 + 장결자 포함 + 정렬 순서 + 레이아웃 전환 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-600">대상 범위:</span>
              <div className="inline-flex flex-wrap p-0.5 rounded-xl bg-slate-100 border border-slate-300">
                {(
                  [
                    { id: "all_active", label: "전체 활동 성도" },
                    { id: "congregational", label: "공동의회용 (세례·입교)" },
                    {
                      id: "officers",
                      label: "제직회용 (제직)",
                      title: "교회 설정 > 직분 관리에서 '제직회 포함'으로 지정한 직분",
                    },
                  ] as { id: RosterScope; label: string; title?: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.title}
                    onClick={() => handleScopeChange(opt.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                      scope === opt.id && !customRoles
                        ? "bg-white text-teal-800 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* 장결자 포함과 직분 세부 선택은 한 덩어리로 줄바꿈 */}
              <span className="inline-flex flex-wrap items-center gap-1">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAbsentees}
                    onChange={(e) => setIncludeAbsentees(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  장결자 포함
                </label>
                {retiredCount > 0 && (
                  <label
                    title="성도 정보에서 '은퇴'로 표시한 성도는 제직회 명단에서 빠집니다. 은퇴자도 넣는 교회는 켜 주세요."
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={includeRetired}
                      onChange={(e) => setIncludeRetired(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                    은퇴자 포함 ({retiredCount}명)
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setShowRolePicker((v) => !v)}
                  aria-expanded={showRolePicker}
                  title="교단·교회마다 기준이 다를 때 명부에 넣을 직분을 직접 고릅니다"
                  className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    customRoles
                      ? "text-teal-800 bg-teal-50 hover:bg-teal-100"
                      : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  직분 세부 선택
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showRolePicker ? "rotate-180" : ""}`}
                  />
                </button>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-600">정렬:</span>
              <div className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-300">
                {(
                  [
                    { id: "name", label: "가나다순" },
                    { id: "group", label: tx("목장순") },
                    { id: "role", label: "직분별순" },
                  ] as { id: RosterSort; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                      sortBy === opt.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-300">
                <button
                  type="button"
                  onClick={() => setLayout("two_col")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors ${
                    layout === "two_col"
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  A4 2단 명부
                </button>
                <button
                  type="button"
                  onClick={() => setLayout("one_col")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors ${
                    layout === "one_col"
                      ? "bg-white text-teal-800 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                  A4 1단 표
                </button>
              </div>
            </div>
          </div>

          {/* 대상 직분 체크박스 — `직분 세부 선택`을 눌렀을 때만 펼침 (프리셋을 누르면 닫히고 해당 직분으로 다시 맞춰짐) */}
          {showRolePicker && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-600">대상 직분:</span>
              {roleOptions.map((role) => {
                const checked = checkedRoles.includes(role);
                return (
                  <label
                    key={role}
                    className={`inline-flex items-center gap-1.5 cursor-pointer font-semibold ${
                      checked ? "text-teal-800" : "text-slate-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(role)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                    {role}
                  </label>
                );
              })}
              <span className="ml-auto inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCustomRoles(roleOptions)}
                  className="px-2 py-1 rounded-lg text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                >
                  모두 선택
                </button>
                <button
                  type="button"
                  onClick={() => setCustomRoles([])}
                  className="px-2 py-1 rounded-lg text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                >
                  모두 해제
                </button>
              </span>
            </div>
          )}

          {/* 2줄: 인쇄할 열 체크박스 */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pt-2 border-t border-slate-200">
            <span className="font-bold text-slate-600">출력 항목:</span>
            {COLUMN_OPTIONS.map((item) => (
              <label
                key={item.key}
                className={`inline-flex items-center gap-1.5 cursor-pointer font-semibold ${
                  cols[item.key] ? "text-teal-800" : "text-slate-600"
                }`}
              >
                <input
                  type="checkbox"
                  checked={cols[item.key]}
                  onChange={() => toggleCol(item.key)}
                  className="rounded border-slate-300 text-teal-700"
                />
                {item.label}
              </label>
            ))}
            <button
              type="button"
              onClick={handleResetColumns}
              className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100"
            >
              <RotateCcw className="w-3 h-3" />
              출석체크 기본값
            </button>
          </div>

          {/* 3줄: 문서 제목 및 기준일 직접 편집 */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200">
            <span className="font-bold text-slate-600">문서 제목:</span>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => {
                setDocTitle(e.target.value);
                setIsCustomTitle(true);
              }}
              className="flex-1 min-w-[220px] max-w-sm rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
            />
            <span className="font-bold text-slate-600">기준일:</span>
            <input
              type="date"
              value={docDate}
              onChange={(e) => setDocDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums focus:bg-white focus:outline-none focus:border-teal-600"
            />
            <span className="ml-auto text-xs font-bold text-teal-800 tabular-nums">
              대상 인원 총 {filteredAndSorted.length}명
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-500 mr-1">제목 빠른 입력:</span>
            {ROSTER_TITLE_PRESETS.map((title) => (
              <button
                key={title}
                type="button"
                aria-pressed={docTitle === title}
                onClick={() => {
                  setDocTitle(title);
                  setIsCustomTitle(true);
                }}
                className={`px-2.5 py-1 rounded-full border font-semibold transition-colors ${
                  docTitle === title
                    ? "bg-teal-700 border-teal-700 text-white"
                    : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {title}
              </button>
            ))}
            {isCustomTitle && (
              <button
                type="button"
                onClick={() => {
                  setDocTitle(getDefaultTitle(scope));
                  setIsCustomTitle(false);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              >
                <RotateCcw className="w-3 h-3" />
                기본 제목으로
              </button>
            )}
          </div>
        </div>
      </div>

      {/* A4 인쇄 시트 미리보기 영역 */}
      <div
        className={
          isModal
            ? "flex-1 max-lg:flex-none overflow-y-auto p-4 sm:p-6 roster-modal-body"
            : ""
        }
      >
        <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 sm:p-8 mx-auto max-w-[210mm] print:max-w-none print:border-0 print:shadow-none print:p-0 space-y-4 roster-print-sheet">
          {/* 시트 상단 공식 타이틀 & 출석 집계 공란 */}
          <div className="border-b-2 border-slate-900 pb-3 flex flex-col sm:flex-row print:flex-row sm:items-end print:items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 whitespace-nowrap truncate">
                {getRegistryName(settings)} · {scopeLabel} ({sortLabel})
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                {docTitle || getDefaultTitle(scope)}
              </h1>
            </div>

            <div className="flex flex-col items-start sm:items-end print:items-end gap-1 text-xs tabular-nums shrink-0">
              <span className="text-slate-600 font-semibold">
                기준일: {formatDotDate(docDate)}
              </span>
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1 rounded-md border border-slate-400 bg-slate-50 font-bold text-slate-800 whitespace-nowrap">
                <span className="whitespace-nowrap">총원 {filteredAndSorted.length}명</span>
                <span className="text-slate-300">|</span>
                <span className="whitespace-nowrap">출석 ______명</span>
                <span className="text-slate-300">|</span>
                <span className="whitespace-nowrap">위임 ______명</span>
              </div>
            </div>
          </div>

          {/* 본문 명부 표 (2단 vs 1단) */}
          {layout === "two_col" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4 items-start">
              <div>{renderRosterTable(leftRows, 1)}</div>
              <div>{renderRosterTable(rightRows, halfIndex + 1)}</div>
            </div>
          ) : (
            <div>{renderRosterTable(filteredAndSorted, 1)}</div>
          )}

          <p className="text-[11px] text-slate-400 text-right pt-1 tabular-nums">
            {getRegistryName(settings)} · {settings.officialName} 출력 ({docDate})
          </p>
        </div>
      </div>
    </div>
  );
}

export function AllMembersPrintModal({
  isOpen,
  onClose,
}: AllMembersPrintModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 lg:left-64 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs roster-modal-backdrop">
      <AllMembersRosterPanel mode="modal" onClose={onClose} />
    </div>
  );
}
