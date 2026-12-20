"use client";

import React, { useState } from "react";
import { Camera, History, Plus, Shuffle, Sparkles, Users } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import {
  BulkGroupAssignModal,
  CELL_GROUP_COLOR_OPTIONS,
  DEFAULT_NEWCOMER_TEAM_NAME,
  getSafeCellGroupStyle,
  GroupColorPicker,
  GroupHistoryModal,
  isNewcomerTeamGroup,
  normalizeCellGroupColor,
  pickAutoCellGroupColor,
  reassignCellGroupColors,
  type CellGroup,
  type CellGroupColor,
} from "@/modules/groups";
import { LeaderPickerInput } from "@/modules/groups/components/LeaderPickerInput";
import { isCellRosterMember } from "@/modules/groups/roster";
import { fixJosa } from "@/modules/settings/church-labels";
import { useLabelText } from "@/modules/settings/use-church-labels";
import { moveItem } from "../FinanceItemControls";
import {
  Field,
  FIELD_CLASS,
  OrderToggle,
  OrgCard,
  OrgEditPanel,
  OrgList,
  OrgRow,
  RowHiddenBadge,
  TOOL_CLASS,
  UsageSwitch,
  useOrgList,
} from "./OrgListControls";

function getColorLabel(color: CellGroupColor) {
  const normalized = normalizeCellGroupColor(color);
  return CELL_GROUP_COLOR_OPTIONS.find((c) => c.value === normalized)?.label ?? normalized;
}

/** 목장 수정 패널 — 이름 · 리더 · 16색 · 삭제 (새가족 전용 목장은 삭제 대신 사용 중 / 숨김) */
function GroupEditor({
  group,
  onClose,
  onDelete,
  deleteDisabledReason,
  helperCount,
  onNotice,
}: {
  group: CellGroup;
  onClose: () => void;
  onDelete: () => void;
  deleteDisabledReason?: string | false;
  /** 새가족 섬김이 수 (전용 목장에서만 사용) */
  helperCount: number;
  onNotice: (msg: string) => void;
}) {
  const tx = useLabelText();
  const { cellGroups, hiddenCellGroups, members, settings, updateCellGroup } = useChurchStore();
  const isNewcomerTeam = isNewcomerTeamGroup(group);
  const [name, setName] = useState(group.name);
  const [leader, setLeader] = useState(group.leaderName === "미정" ? "" : group.leaderName);
  const [leaderId, setLeaderId] = useState<string | undefined>(group.leaderId);
  const [color, setColor] = useState<CellGroupColor | null>(normalizeCellGroupColor(group.color));
  const [hidden, setHidden] = useState(Boolean(group.isHidden));

  const save = () => {
    const nextName = name.trim();
    if (!nextName) return;
    const others = [...hiddenCellGroups.map((h) => h.group), ...cellGroups].filter(
      (g) => g.id !== group.id
    );
    if (nextName !== group.name && others.some((g) => g.name.trim() === nextName)) {
      onNotice(`'${nextName}' 이름이 이미 있습니다. 다른 이름을 입력해 주세요.`);
      return;
    }
    if (!isNewcomerTeam && nextName === DEFAULT_NEWCOMER_TEAM_NAME) {
      onNotice(`'${DEFAULT_NEWCOMER_TEAM_NAME}'은 전용 이름이라 다른 이름을 입력해 주세요.`);
      return;
    }
    updateCellGroup(group.id, {
      name: nextName,
      leaderName: leader.trim() || "미정",
      leaderId: leader.trim() ? leaderId : undefined,
      ...(color ? { color } : {}),
      ...(isNewcomerTeam
        ? { isNewcomerTeam: true, isHidden: hidden ? true : undefined }
        : {}),
    });
    onClose();
    onNotice(
      hidden === Boolean(group.isHidden)
        ? `'${nextName}' 정보를 저장했습니다.`
        : hidden
        ? `'${nextName}'${fixJosa(nextName, "을")} 숨겼습니다. 섬김이 배정은 그대로 보관됩니다.`
        : `'${nextName}'${fixJosa(nextName, "을")} 다시 사용합니다.`
    );
  };

  return (
    <OrgEditPanel
      label={group.name}
      onSave={save}
      onCancel={onClose}
      onDelete={isNewcomerTeam ? undefined : onDelete}
      saveDisabled={!name.trim()}
      deleteDisabledReason={deleteDisabledReason}
      note={isNewcomerTeam && "운영하지 않을 때는 삭제하지 않고 숨김으로 바꿉니다."}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
        <Field
          label={tx("목장 이름")}
          hint={
            isNewcomerTeam
              ? "이름을 바꿔도 섬김이 배정과 새가족 기능은 그대로 이어집니다."
              : undefined
          }
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label={tx("목장 이름")}
            className={`${FIELD_CLASS} w-full font-semibold`}
          />
        </Field>
        <Field label={tx("리더")}>
          <LeaderPickerInput
            value={leader}
            onChange={(nextName, id) => {
              setLeader(nextName);
              setLeaderId(id);
            }}
            members={members}
            cellGroups={cellGroups}
            settings={settings}
            label={`${group.name} ${tx("리더")}`}
            placeholder={tx("리더 (이름·초성)")}
            className={`${FIELD_CLASS} w-full`}
          />
        </Field>
      </div>
      {isNewcomerTeam && (
        <Field
          label="운영 여부"
          hint={
            hidden
              ? tx(
                  `섬김이 ${helperCount}명의 배정은 그대로 보관됩니다. 숨긴 동안 출석 체크·교적·통계에서는 이 목장이 빠지고 섬김이는 '미배정'으로 보이며, 새가족은 출석 체크의 '새가족' 카드에 표시됩니다.`
                )
              : tx("출석 체크·교적·목장 편성·통계에 표시됩니다.")
          }
        >
          <UsageSwitch hidden={hidden} onChange={setHidden} hiddenLabel="숨김(미운영)" />
        </Field>
      )}
      <Field label={tx("목장 색상")}>
        <GroupColorPicker
          value={color}
          onChange={setColor}
          emptyHint="선택하지 않으면 지금 색을 그대로 씁니다"
        />
      </Field>
    </OrgEditPanel>
  );
}

/** 교회 설정 > 목장 관리 — 연도별 기록 · 편성 · 순서 · 새가족팀 */
export function CellGroupsCard({ onNotice }: { onNotice: (msg: string) => void }) {
  const tx = useLabelText();
  const {
    cellGroups,
    hiddenCellGroups,
    groupSnapshots,
    members,
    settings,
    addCellGroup,
    reorderCellGroups,
    updateCellGroup,
    deleteCellGroup,
    restoreNewcomerTeam,
    saveGroupYearSnapshot,
  } = useChurchStore();
  const { editingId, setEditingId, ordering, toggleOrdering, listRef, markMoved } = useOrgList();

  // 연도별 기록(스냅샷) · 편성 · 지난 기록
  const [showSnapshotBox, setShowSnapshotBox] = useState(false);
  const [snapshotYear, setSnapshotYear] = useState<number>(new Date().getFullYear());
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // 새 목장
  const [newName, setNewName] = useState("");
  const [newLeader, setNewLeader] = useState("");
  const [newLeaderId, setNewLeaderId] = useState<string | undefined>(undefined);
  const [newColor, setNewColor] = useState<CellGroupColor | null>(null);

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(snapshotYear);
    if (!yr || yr < 2000 || yr > 2100) return;
    const exists = groupSnapshots.some((s) => s.year === yr);
    if (
      exists &&
      !window.confirm(
        `${yr}${tx("년 목장 기록이 이미 있습니다. 현재 편성 기준으로 덮어쓸까요?")}`
      )
    ) {
      return;
    }
    saveGroupYearSnapshot(yr);
    setShowSnapshotBox(false);
    onNotice(
      `${yr}${tx("년 목장 편성 기록(스냅샷)이 저장되었고, 각 성도의 '목장 이력'에도 자동 반영되었습니다.")}`
    );
  };

  // 표시 순서: 새가족팀은 맨 앞 고정, 일반 목장끼리 이동 → 즉시 저장
  const regularGroupIds = cellGroups.filter((g) => !isNewcomerTeamGroup(g)).map((g) => g.id);
  const moveGroup = (id: string, toIndex: number) => {
    const next = moveItem(regularGroupIds, regularGroupIds.indexOf(id), toIndex);
    if (!next) return;
    reorderCellGroups(next);
    markMoved(id);
  };

  // 새가족 전용 목장: 숨긴 상태여도 이 목록에는 흐리게 남겨 [수정]에서 다시 켤 수 있게 함
  //  예전 버전에서 삭제해 기록이 없는 교회만 [새가족팀 복원]으로 되살림
  const listedGroups = [...hiddenCellGroups.map((h) => h.group), ...cellGroups];
  const newcomerTeam = listedGroups.find((g) => isNewcomerTeamGroup(g));
  const handleRestoreNewcomerTeam = () => {
    restoreNewcomerTeam();
    onNotice(`새가족팀을 복원했습니다. [수정]에서 ${tx("리더를")} 지정해 주세요.`);
  };

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (listedGroups.some((g) => g.name.trim() === name)) {
      onNotice(`'${name}' 이름이 이미 있습니다. 다른 이름을 입력해 주세요.`);
      return;
    }
    if (name === DEFAULT_NEWCOMER_TEAM_NAME) {
      onNotice(
        newcomerTeam
          ? `새가족 전용 '${newcomerTeam.name}'${fixJosa(newcomerTeam.name, "이")} 이미 있습니다. 다른 이름을 입력해 주세요.`
          : "새가족팀은 위의 [+ 새가족팀 복원] 버튼으로 만들어 주세요."
      );
      return;
    }
    addCellGroup({
      name,
      leaderName: newLeader.trim() || "미정",
      leaderId: newLeader.trim() ? newLeaderId : undefined,
      color: newColor ?? pickAutoCellGroupColor(cellGroups),
    });
    setNewColor(null);
    setNewName("");
    setNewLeader("");
    setNewLeaderId(undefined);
  };

  /** 기존 목장 색을 한 번에 겹치지 않게 다시 배정 (누를 때마다 다음 조합) */
  const handleAutoAssignColors = () => {
    reassignCellGroupColors(cellGroups).forEach((color, id) => updateCellGroup(id, { color }));
    setEditingId(null);
    onNotice(tx("기존 목장 색상을 겹치지 않게 자동 배정했습니다"));
  };

  const handleDeleteGroup = (cg: CellGroup) => {
    const count = members.filter((m) => m.status === "출석" && m.cellGroupId === cg.id).length;
    const msg =
      count > 0
        ? `${cg.name}에 현재 ${count}${tx("명의 출석 성도가 소속되어 있습니다. 삭제하면 다른 목장으로 자동 이동됩니다. 계속할까요?")}`
        : `${cg.name}을(를) 삭제하시겠습니까?`;
    if (window.confirm(msg)) {
      deleteCellGroup(cg.id);
      setEditingId(null);
    }
  };

  return (
    <>
      <OrgCard
        icon={<Users className="w-4 h-4" />}
        iconClassName="bg-teal-50 text-teal-700"
        title={tx("목장 관리")}
        description={tx("순서는 출석 체크·교적·목장 편성·통계에 똑같이 쓰입니다.")}
        tools={
          <>
            {!newcomerTeam && (
              <button
                type="button"
                onClick={handleRestoreNewcomerTeam}
                className={`${TOOL_CLASS} bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900`}
              >
                <Plus className="w-3.5 h-3.5" />
                새가족팀 복원
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className={`${TOOL_CLASS} border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700`}
            >
              <History className="w-3.5 h-3.5" />
              지난 기록 ({groupSnapshots.length})
            </button>
            <button
              type="button"
              onClick={() => setShowSnapshotBox((v) => !v)}
              className={`${TOOL_CLASS} border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800`}
            >
              <Camera className="w-3.5 h-3.5" />
              {tx("연도별 목장 기록 저장(스냅샷)")}
            </button>
            <button
              type="button"
              onClick={() => setIsBulkOpen(true)}
              className={`${TOOL_CLASS} border-teal-700 bg-teal-700 hover:bg-teal-800 text-white`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              {tx("목장 편성")}
            </button>
            <OrderToggle
              ordering={ordering}
              onToggle={toggleOrdering}
              disabled={regularGroupIds.length < 2}
            />
          </>
        }
      >
        {showSnapshotBox && (
          <form
            onSubmit={handleSaveSnapshot}
            className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-indigo-950">
                {tx("현재 목장 편성 상태를 연도별 읽기 전용 기록으로 보존합니다")}
              </p>
              <p className="text-[13px] text-indigo-800">
                {tx("저장 시 모든 현역 성도의 '목장 이력'에도 해당 연도 목장이 자동 기록됩니다.")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min={2020}
                max={2099}
                value={snapshotYear}
                onChange={(e) => setSnapshotYear(Number(e.target.value))}
                aria-label="기록할 연도"
                className="w-24 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 text-center"
              />
              <span className="text-xs font-semibold text-indigo-900">년</span>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap"
              >
                스냅샷 저장
              </button>
              <button
                type="button"
                onClick={() => setShowSnapshotBox(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 whitespace-nowrap hover:bg-white"
              >
                취소
              </button>
            </div>
          </form>
        )}

        <OrgList
          listRef={listRef}
          emptyText={
            listedGroups.length === 0 && tx("등록된 목장이 없습니다. 아래에서 추가해 주세요.")
          }
        >
          {listedGroups.map((cg) => {
            const isNewcomerTeam = isNewcomerTeamGroup(cg);
            const hiddenInfo = hiddenCellGroups.find((h) => h.group.id === cg.id);
            const memberCount =
              hiddenInfo?.memberCount ??
              members.filter((m) => isCellRosterMember(m, cg.id, settings)).length;
            return (
              <OrgRow
                key={cg.id}
                id={cg.id}
                label={cg.name}
                index={regularGroupIds.indexOf(cg.id)}
                count={regularGroupIds.length}
                ordering={ordering}
                fixedText={isNewcomerTeam ? "맨 앞 고정" : undefined}
                onMove={(to) => moveGroup(cg.id, to)}
                onEdit={() => setEditingId(cg.id)}
                faded={Boolean(hiddenInfo)}
                editor={
                  editingId === cg.id && (
                    <GroupEditor
                      group={cg}
                      onClose={() => setEditingId(null)}
                      onDelete={() => handleDeleteGroup(cg)}
                      helperCount={memberCount}
                      deleteDisabledReason={
                        !isNewcomerTeam &&
                        regularGroupIds.length <= 1 &&
                        tx("마지막 남은 목장은 삭제할 수 없습니다.")
                      }
                      onNotice={onNotice}
                    />
                  )
                }
              >
                <span
                  aria-hidden
                  className={`w-3 h-3 rounded-full shrink-0 ${getSafeCellGroupStyle(cg.color).dot}`}
                />
                <span className="text-sm font-bold text-slate-900">{cg.name}</span>
                {hiddenInfo && <RowHiddenBadge />}
                {isNewcomerTeam && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                    {tx("전용 목장 · 섬김이")}
                  </span>
                )}
                <span className="text-xs text-slate-600">
                  {tx("리더")} {cg.leaderName || "-"}
                </span>
                <span className="text-xs text-slate-500">{getColorLabel(cg.color)}</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">
                  {memberCount}명
                </span>
              </OrgRow>
            );
          })}
        </OrgList>

        {/* 새 목장 추가 · 16색 */}
        <form
          onSubmit={handleAddGroup}
          className="rounded-xl bg-slate-50/70 border border-slate-300 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={tx("새 목장명 (예: 5목장)")}
              className={`${FIELD_CLASS} flex-1 min-w-[140px]`}
            />
            <LeaderPickerInput
              value={newLeader}
              onChange={(name, id) => {
                setNewLeader(name);
                setNewLeaderId(id);
              }}
              members={members}
              cellGroups={cellGroups}
              settings={settings}
              label={tx("새 목장 리더")}
              placeholder={tx("목장 리더 (이름·초성)")}
              className={`${FIELD_CLASS} w-44`}
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Plus className="w-4 h-4" />
              {tx("목장 추가")}
            </button>
          </div>
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
            <span className="shrink-0 text-[13px] font-semibold text-slate-500">색상 선택:</span>
            {/* 좁은 화면: 첫 줄에 이름·버튼, 다음 줄에 팔레트 */}
            <div className="order-last w-full lg:order-none lg:w-auto min-w-0">
              <GroupColorPicker
                value={newColor}
                onChange={setNewColor}
                emptyHint="미선택 시 미사용 색 자동 적용"
              />
            </div>
            <button
              type="button"
              onClick={handleAutoAssignColors}
              title={tx("기존 목장 색상을 겹치지 않게 자동 배정합니다")}
              className="ml-auto shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              자동 배정
            </button>
          </div>
        </form>
      </OrgCard>

      <BulkGroupAssignModal
        isOpen={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        onSaved={(changed) =>
          onNotice(`${changed}${tx("명의 성도 소속 목장이 일괄 변경되었습니다.")}`)
        }
      />
      <GroupHistoryModal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} />
    </>
  );
}
