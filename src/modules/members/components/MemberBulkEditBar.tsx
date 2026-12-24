"use client";

import React, { useMemo, useState } from "react";
import { CheckCheck, X } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import { isNewcomerTeamGroup } from "@/modules/groups";
import {
  BAPTISM_TYPES,
  MEMBER_STATUSES,
  getMemberStatusLabel,
  type BaptismType,
  type Member,
  type MemberRole,
  type MemberStatus,
} from "../types";
import {
  canRetireFromRole,
  getMemberRoleOptions,
  isClergyRole,
  isRetiredMember,
  PASTOR_FAMILY_LABEL,
  retirementPatchForRole,
} from "../roles";
import { useLabelText } from "@/modules/settings/use-church-labels";

type BulkField = "role" | "retired" | "cell" | "baptism" | "status" | "team";

const FIELD_LABELS: Record<BulkField, string> = {
  role: "직분",
  retired: "은퇴",
  cell: "목장",
  baptism: "세례",
  status: "상태",
  team: "사역팀 추가",
};

const DONE_LABELS: Record<Exclude<BulkField, "team">, string> = {
  role: "직분을",
  retired: "은퇴 표시를",
  cell: "목장을",
  baptism: "세례 정보를",
  status: "교적 상태를",
};

/** 소천은 소천일 입력이 필요해 개별 수정에서만 변경 */
const BULK_STATUSES = MEMBER_STATUSES.filter((s) => s !== "소천");

const BAPTISM_DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

interface MemberBulkEditBarProps {
  selectedMembers: Member[];
  onClear: () => void;
  onDone: (message: string) => void;
}

/**
 * 교적 관리 일괄 수정 바 (1명 이상 선택 시 노출)
 *  - 직분 · 은퇴 표시 · 목장 · 세례(구분 + 선택 일자) · 상태 · 사역팀 추가
 *  - 적용 전 변경 요약 확인 → 성도별 updateMember (기존 상태 전환·목회자 목장 해제 규칙 그대로) → 클라우드 동기화
 */
export function MemberBulkEditBar({
  selectedMembers,
  onClear,
  onDone,
}: MemberBulkEditBarProps) {
  const tx = useLabelText();
  const { members, cellGroups, ministryTeams, settings, updateMember } =
    useChurchStore();

  const roleOptions = useMemo(
    () => getMemberRoleOptions(settings, members),
    [settings, members]
  );
  const [field, setField] = useState<BulkField>("role");
  const [roleValue, setRoleValue] = useState<string>("");
  const [retiredValue, setRetiredValue] = useState<boolean>(true);
  const [cellValue, setCellValue] = useState<string>("");
  const [baptismType, setBaptismType] = useState<BaptismType>("세례");
  const [baptismDate, setBaptismDate] = useState("");
  const [statusValue, setStatusValue] = useState<MemberStatus>("출석");
  const [teamValue, setTeamValue] = useState<string>(ministryTeams[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const count = selectedMembers.length;
  const role = roleValue || roleOptions[0] || "";

  // 목장 배정 대상: 출석 중이고 목회자가 아닌 성도만
  const cellTargets = selectedMembers.filter(
    (m) => m.status === "출석" && !isClergyRole(m.role, settings)
  );
  const cellSkippedClergy = selectedMembers.filter(
    (m) => m.status === "출석" && isClergyRole(m.role, settings)
  ).length;
  const cellSkippedOther = count - cellTargets.length - cellSkippedClergy;

  // 은퇴 표시 대상: 은퇴가 있는 직분이면서 지금 값과 다른 성도만 (나머지는 건드리지 않음)
  const retiredTargets = selectedMembers.filter((m) =>
    retiredValue ? canRetireFromRole(m.role) && !isRetiredMember(m) : m.isRetired === true
  );
  const retiredSkippedRole = retiredValue
    ? selectedMembers.filter((m) => !canRetireFromRole(m.role)).length
    : 0;

  const targetCount =
    field === "cell" ? cellTargets.length : field === "retired" ? retiredTargets.length : count;

  const selectCls =
    "h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500";

  const apply = () => {
    setError(null);
    if (count === 0) return;
    let summary = "";
    let run: () => number;

    if (field === "role") {
      if (!role) return;
      const clergy = isClergyRole(role, settings);
      summary = `선택한 ${count}명의 직분을 '${role}'(으)로 일괄 변경할까요?${
        clergy ? `\n(${PASTOR_FAMILY_LABEL}${tx(" 직분이라 출석 성도의 목장 소속은 자동 해제됩니다)")}` : ""
      }`;
      run = () => {
        selectedMembers.forEach((m) =>
          updateMember(m.id, { role: role as MemberRole, ...retirementPatchForRole(m, role) })
        );
        return count;
      };
    } else if (field === "retired") {
      if (retiredTargets.length === 0) {
        setError(
          retiredValue
            ? "은퇴로 표시할 성도가 없습니다. 이미 은퇴로 표시되었거나, 은퇴가 없는 직분(성도·청년 등)입니다."
            : "선택한 성도 중에 은퇴로 표시된 성도가 없습니다."
        );
        return;
      }
      summary = retiredValue
        ? `선택한 ${retiredTargets.length}명을 은퇴로 표시할까요?\n(직분은 그대로 두고 '은퇴장로'처럼 보이며, 제직회 명단에서 빠집니다)`
        : `선택한 ${retiredTargets.length}명의 은퇴 표시를 지울까요?`;
      run = () => {
        retiredTargets.forEach((m) =>
          updateMember(m.id, { isRetired: retiredValue ? true : undefined })
        );
        return retiredTargets.length;
      };
    } else if (field === "cell") {
      if (cellTargets.length === 0) {
        setError(tx("목장을 배정할 수 있는 출석 성도(목회자 제외)가 선택되지 않았습니다."));
        return;
      }
      const groupName = cellValue
        ? cellGroups.find((g) => g.id === cellValue)?.name ?? tx("선택한 목장")
        : "미배정";
      const skipped = [
        cellSkippedClergy > 0 ? `${PASTOR_FAMILY_LABEL} ${cellSkippedClergy}명` : "",
        cellSkippedOther > 0 ? `출석 외 상태 ${cellSkippedOther}명` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      summary = `선택한 ${cellTargets.length}${tx("명의 목장을 '")}${groupName}'(으)로 일괄 변경할까요?${
        skipped ? `\n(${skipped}${tx("은 목장 배정에서 자동 제외됩니다)")}` : ""
      }`;
      run = () => {
        cellTargets.forEach((m) => updateMember(m.id, { cellGroupId: cellValue }));
        return cellTargets.length;
      };
    } else if (field === "baptism") {
      const date = baptismType === "미세례" ? "" : baptismDate.trim();
      if (date && !BAPTISM_DATE_RE.test(date)) {
        setError("세례 일자는 2026 또는 2026-04-05 형식으로 입력해 주세요.");
        return;
      }
      summary = date
        ? `선택한 ${count}명의 세례를 '${baptismType}', 세례 일자 '${date}'(으)로 일괄 변경할까요?`
        : `선택한 ${count}명의 세례 구분을 '${baptismType}'(으)로 일괄 변경할까요?\n(세례 일자는 성도별 기존 값이 그대로 유지됩니다)`;
      run = () => {
        selectedMembers.forEach((m) =>
          updateMember(
            m.id,
            date ? { baptismType, baptismDate: date } : { baptismType }
          )
        );
        return count;
      };
    } else if (field === "status") {
      summary = `선택한 ${count}명의 교적 상태를 '${statusValue}'(으)로 일괄 변경할까요?`;
      run = () => {
        selectedMembers.forEach((m) => updateMember(m.id, { status: statusValue }));
        return count;
      };
    } else {
      const team = ministryTeams.find((t) => t.id === teamValue);
      if (!team) {
        setError("추가할 사역팀을 선택해 주세요.");
        return;
      }
      const targets = selectedMembers.filter(
        (m) => !m.ministryTeamIds.includes(team.id)
      );
      if (targets.length === 0) {
        setError(`선택한 성도가 모두 이미 '${team.name}' 사역팀에 속해 있습니다.`);
        return;
      }
      summary = `선택한 ${count}명에게 '${team.name}' 사역팀을 추가할까요?${
        targets.length < count ? `\n(이미 속한 ${count - targets.length}명은 그대로 둡니다)` : ""
      }`;
      run = () => {
        targets.forEach((m) =>
          updateMember(m.id, { ministryTeamIds: [...m.ministryTeamIds, team.id] })
        );
        return targets.length;
      };
    }

    if (!window.confirm(summary)) return;
    const changed = run();
    onDone(
      field === "team"
        ? `${changed}명에게 사역팀을 추가했습니다.`
        : `${changed}명의 ${tx(DONE_LABELS[field])} 일괄 변경했습니다.`
    );
  };

  const fieldControls = (() => {
    switch (field) {
      case "role":
        return (
          <select
            aria-label="바꿀 직분"
            value={role}
            onChange={(e) => setRoleValue(e.target.value)}
            className={selectCls}
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r}
                {isClergyRole(r, settings) ? ` (${PASTOR_FAMILY_LABEL})` : ""}
              </option>
            ))}
          </select>
        );
      case "retired":
        return (
          <select
            aria-label="은퇴 표시"
            value={retiredValue ? "on" : "off"}
            onChange={(e) => {
              setRetiredValue(e.target.value === "on");
              setError(null);
            }}
            className={selectCls}
          >
            <option value="on">은퇴로 표시</option>
            <option value="off">은퇴 표시 지우기</option>
          </select>
        );
      case "cell":
        return (
          <>
            <select
              aria-label={tx("바꿀 목장")}
              value={cellValue}
              onChange={(e) => setCellValue(e.target.value)}
              className={selectCls}
            >
              <option value="">미배정</option>
              {[...cellGroups.filter((g) => !isNewcomerTeamGroup(g)), ...cellGroups.filter((g) => isNewcomerTeamGroup(g))].map(
                (g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                )
              )}
            </select>
          </>
        );
      case "baptism":
        return (
          <>
            <select
              aria-label="세례 구분"
              value={baptismType}
              onChange={(e) => setBaptismType(e.target.value as BaptismType)}
              className={selectCls}
            >
              {BAPTISM_TYPES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="세례 일자 (선택)"
              value={baptismType === "미세례" ? "" : baptismDate}
              disabled={baptismType === "미세례"}
              onChange={(e) => setBaptismDate(e.target.value)}
              placeholder="세례 일자 (비우면 유지)"
              title="예: 2026 또는 2026-04-05 · 비워 두면 성도별 기존 세례 일자를 그대로 둡니다"
              className={`${selectCls} w-[170px] font-medium tabular-nums disabled:bg-slate-100 disabled:text-slate-400`}
            />
          </>
        );
      case "status":
        return (
          <select
            aria-label="바꿀 상태"
            value={statusValue}
            onChange={(e) => setStatusValue(e.target.value as MemberStatus)}
            className={selectCls}
          >
            {BULK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {getMemberStatusLabel(s)}
              </option>
            ))}
          </select>
        );
      case "team":
        return ministryTeams.length === 0 ? (
          <span className="text-xs text-slate-500">등록된 사역팀이 없습니다</span>
        ) : (
          <select
            aria-label="추가할 사역팀"
            value={teamValue}
            onChange={(e) => setTeamValue(e.target.value)}
            className={selectCls}
          >
            {ministryTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        );
    }
  })();

  const cellSkipNote =
    field === "cell" && (cellSkippedClergy > 0 || cellSkippedOther > 0)
      ? `${[
          cellSkippedClergy > 0 ? `${PASTOR_FAMILY_LABEL} ${cellSkippedClergy}명` : "",
          cellSkippedOther > 0 ? `출석 외 ${cellSkippedOther}명` : "",
        ]
          .filter(Boolean)
          .join(" · ")}${tx("은 목장 배정에서 자동 제외됩니다.")}`
      : null;
  const retiredSkipNote =
    field === "retired" && retiredSkippedRole > 0
      ? `은퇴가 없는 직분(성도·청년 등) ${retiredSkippedRole}명은 자동 제외됩니다.`
      : null;

  // PC: [N명 선택됨][선택 해제] | [직분|은퇴|목장|세례|상태|사역팀 추가] [값(+세례 일자)] ……… [N명 일괄 적용] 한 줄
  return (
    <div className="sticky top-2 max-md:top-[68px] z-20 rounded-2xl border border-teal-300 bg-teal-50/95 backdrop-blur-xs shadow-md px-3.5 py-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-sm font-bold tabular-nums whitespace-nowrap">
          <CheckCheck className="w-4 h-4" />
          {count}명 선택됨
        </span>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-teal-200 bg-white text-xs font-bold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
        >
          <X className="w-3.5 h-3.5" />
          선택 해제
        </button>
        <span className="mx-0.5 h-6 w-px bg-teal-200 max-sm:hidden" aria-hidden />
        <div className="inline-flex flex-wrap p-0.5 rounded-lg bg-white border border-teal-200">
          {(Object.keys(FIELD_LABELS) as BulkField[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setField(f);
                setError(null);
              }}
              className={`px-2.5 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                field === f ? "bg-teal-700 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tx(FIELD_LABELS[f])}
            </button>
          ))}
        </div>
        {fieldControls}
        <button
          type="button"
          onClick={apply}
          disabled={count === 0}
          className="ml-auto inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-bold shadow-sm whitespace-nowrap"
        >
          {targetCount}명 일괄 적용
        </button>
      </div>
      {cellSkipNote && <p className="text-[12px] text-slate-600">{cellSkipNote}</p>}
      {retiredSkipNote && <p className="text-[12px] text-slate-600">{retiredSkipNote}</p>}
      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
    </div>
  );
}
