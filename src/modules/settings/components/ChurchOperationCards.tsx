"use client";

import React, { useEffect, useState } from "react";
import { BookOpenCheck, Check, Info, UsersRound } from "lucide-react";
import { useChurchStore } from "@/lib/mock-store";
import type { GroupLabelSet } from "../types";
import {
  createLabelText,
  DEFAULT_SECONDARY_SERVICE_NAME,
  fixJosa,
  getGroupLabels,
  getSecondaryServiceName,
  GROUP_LABEL_PRESETS,
  isProgramAttendanceSeparate,
  isSameGroupLabels,
  isSecondaryServiceEnabled,
  LABEL_MAX_LENGTH,
} from "../church-labels";

const SERVICE_NAME_EXAMPLES = [DEFAULT_SECONDARY_SERVICE_NAME, "주일 2부", "오후찬양예배"];

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-500";

function chipClass(active: boolean) {
  return `h-10 px-4 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
    active
      ? "bg-teal-700 border-teal-700 text-white"
      : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
  }`;
}

function Switch({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center shrink-0 h-7 w-[52px] rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? "bg-teal-700" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[27px]" : "translate-x-[4px]"
        }`}
      />
    </button>
  );
}

function CardHeader({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500 leading-relaxed break-keep">{children}</p>
      </div>
    </div>
  );
}

/** 소그룹 호칭 — 프리셋은 누르면 바로 저장, 직접 입력은 3칸을 채워 저장 */
function GroupLabelCard({ canEdit }: { canEdit: boolean }) {
  const { settings, updateSettings } = useChurchStore();
  const saved = getGroupLabels(settings);
  const isPreset = GROUP_LABEL_PRESETS.some((p) => isSameGroupLabels(p, saved));
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [draft, setDraft] = useState<GroupLabelSet>(saved);

  // 다른 기기에서 바뀐 호칭을 입력 칸에도 반영
  useEffect(() => {
    setDraft({ group: saved.group, leader: saved.leader, member: saved.member });
    if (!isPreset) setCustomOpen(true);
  }, [saved.group, saved.leader, saved.member, isPreset]);

  const clean = (v: string) => v.replace(/\s+/g, " ").trim();
  const next: GroupLabelSet = {
    group: clean(draft.group),
    leader: clean(draft.leader),
    member: clean(draft.member),
  };
  const canSave =
    Boolean(next.group && next.leader && next.member) && !isSameGroupLabels(next, saved);
  const preview = createLabelText({
    groupLabels: customOpen && next.group && next.leader && next.member ? next : saved,
  });

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
      <CardHeader icon={<UsersRound className="w-5 h-5" />} title="소그룹 호칭">
        우리 교회에서 부르는 이름을 고르면 홈, 출석 체크, 교적 관리, 통계, 권한 화면의 글자가 함께
        바뀝니다. <strong>1목장</strong>처럼 이미 지어 둔 조직 이름과 저장된 기록은 바뀌지 않습니다.
      </CardHeader>

      <div className="flex flex-wrap gap-2">
        {GROUP_LABEL_PRESETS.map((preset) => {
          const active = !customOpen && isSameGroupLabels(preset, saved);
          return (
            <button
              key={preset.group}
              type="button"
              disabled={!canEdit}
              aria-pressed={active}
              title={`${preset.group} / ${preset.leader} / ${preset.member}`}
              onClick={() => {
                setCustomOpen(false);
                setDraft(preset);
                updateSettings({ groupLabels: preset });
              }}
              className={chipClass(active)}
            >
              {preset.group}
            </button>
          );
        })}
        <button
          type="button"
          disabled={!canEdit}
          aria-pressed={customOpen}
          onClick={() => setCustomOpen(true)}
          className={chipClass(customOpen)}
        >
          직접 입력
        </button>
      </div>

      {customOpen && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                ["group", "그룹 이름", "예: 사랑방"],
                ["leader", "리더 호칭", "예: 방장"],
                ["member", "구성원 호칭", "예: 방원"],
              ] as const
            ).map(([key, label, placeholder]) => (
              <label key={key} className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">{label}</span>
                <input
                  type="text"
                  value={draft[key]}
                  maxLength={LABEL_MAX_LENGTH}
                  disabled={!canEdit}
                  placeholder={placeholder}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={!canEdit || !canSave}
            onClick={() => updateSettings({ groupLabels: next })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4" />이 호칭으로 저장
          </button>
        </div>
      )}

      <p className="rounded-xl bg-teal-50/60 border border-teal-200/80 px-3.5 py-2.5 text-xs text-slate-700 break-keep">
        <span className="font-bold text-teal-800 mr-1.5">화면 미리보기</span>
        {preview("내 목장 · 목장별 출석 · 목장 리더 보고 · 목원 명단 · 목장을 선택해 주세요")}
      </p>
      {!canEdit && (
        <p className="text-[12px] text-slate-400">담임목사만 변경할 수 있습니다.</p>
      )}
    </section>
  );
}

/** 보조 예배 · 양육 과정 운영 방식 */
function ServiceOperationCard({ canEdit }: { canEdit: boolean }) {
  const { settings, updateSettings } = useChurchStore();
  const enabled = isSecondaryServiceEnabled(settings);
  const separate = isProgramAttendanceSeparate(settings);
  const savedName = getSecondaryServiceName(settings);
  const [name, setName] = useState(savedName);
  useEffect(() => setName(savedName), [savedName]);
  const nextName = name.replace(/\s+/g, " ").trim();

  return (
    <section className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4">
      <CardHeader
        icon={<BookOpenCheck className="w-5 h-5" />}
        title="보조 예배 · 양육 과정 운영"
      >
        결석 주의와 대표 출석률은 어떤 설정에서도 항상 <strong>주일 오전예배</strong> 기준입니다.
      </CardHeader>

      <div className="rounded-xl border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">보조 예배 사용</h3>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              끄면 출석 탭, 홈 카드와 그래프, 보고서에서 보조 예배를 숨깁니다. 지금까지의 기록은
              지워지지 않고, 다시 켜면 그대로 보입니다.
            </p>
          </div>
          <Switch
            checked={enabled}
            label="보조 예배 사용"
            disabled={!canEdit}
            onChange={(next) => updateSettings({ secondaryServiceEnabled: next })}
          />
        </div>
        {enabled && (
          <div className="pt-3.5 border-t border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-700" htmlFor="service-name">
              보조 예배 이름
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="service-name"
                type="text"
                value={name}
                maxLength={LABEL_MAX_LENGTH}
                disabled={!canEdit}
                onChange={(e) => setName(e.target.value)}
                className={`${INPUT_CLASS} sm:max-w-xs`}
              />
              <button
                type="button"
                disabled={!canEdit || !nextName || nextName === savedName}
                onClick={() => updateSettings({ secondaryServiceName: nextName })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4" />
                이름 저장
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_NAME_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={!canEdit}
                  aria-pressed={savedName === example}
                  onClick={() => updateSettings({ secondaryServiceName: example })}
                  className={`h-9 px-3 rounded-full border text-[13px] font-semibold transition-colors disabled:opacity-60 ${
                    savedName === example
                      ? "bg-slate-800 border-slate-800 text-white"
                      : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">보조 예배와 양육 과정 분리 운영</h3>
            <p className="text-xs text-slate-500 mt-0.5 break-keep">
              {separate
                ? "출석 체크에 양육 과정 탭이 따로 생깁니다. 주일뿐 아니라 수·목·토 등 평일 날짜도 골라 성경공부·제자훈련 출석부로 쓸 수 있습니다."
                : `지금은 통합 운영입니다. 양육 과정을 체크하면 ${savedName} 출석과 과정 도장이 함께 기록됩니다.`}
            </p>
          </div>
          <Switch
            checked={separate}
            label="보조 예배와 양육 과정 분리 운영"
            disabled={!canEdit}
            onChange={(next) => updateSettings({ separateProgramAttendance: next })}
          />
        </div>
        <p className="flex items-start gap-1.5 text-[12.5px] text-slate-500 break-keep">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            {!enabled && !separate
              ? "보조 예배를 끈 상태에서 양육 과정 출석을 체크하려면 분리 운영을 켜 주세요."
              : !enabled
              ? "보조 예배를 꺼도 양육 과정 출석과 도장은 양육 과정 탭에서 계속 기록할 수 있습니다."
              : `통합으로 기록한 지난 출석과 도장은 바꿔도 그대로 남습니다. 분리 운영에서 새로 찍는 과정 출석은 ${savedName}${fixJosa(savedName, "과")} 별개로 집계됩니다.`}
          </span>
        </p>
      </div>
      {!canEdit && (
        <p className="text-[12px] text-slate-400">담임목사만 변경할 수 있습니다.</p>
      )}
    </section>
  );
}

/** 교회 설정 > 교회 정보 — 교회마다 다른 호칭·예배 운영 방식 (담임목사만 변경 · 누르면 바로 저장) */
export function ChurchOperationCards() {
  const { access } = useChurchStore();
  const canEdit = access.isAdmin;
  return (
    <>
      <GroupLabelCard canEdit={canEdit} />
      <ServiceOperationCard canEdit={canEdit} />
    </>
  );
}
