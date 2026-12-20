"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, PencilLine, Printer, SlidersHorizontal } from "lucide-react";
import {
  getOperatingBalanceInfo,
  getTodayISO,
  useChurchStore,
} from "@/lib/mock-store";
import { useIsMobile } from "@/lib/use-is-mobile";
import { useRememberedState } from "@/lib/view-memory";
import {
  UI_SEGMENT_GROUP,
  UI_SEGMENT_ITEM,
  UI_TOOLBAR_BTN,
  UI_TOOLBAR_ICON,
  UI_TOOLBAR_INPUT,
  UI_TOOLBAR_SELECT,
} from "@/lib/ui-tokens";
import { useAuth } from "@/modules/auth/AuthProvider";
import { canWritePath } from "@/modules/auth/permissions";
import { collectBudgetYears, getBudgetYear } from "@/modules/settings/year-budgets";
import type { MeetingSheetSettings } from "@/modules/settings/types";
import {
  SHEET_MM,
  buildMeetingSheet,
  getDefaultMeetingNotes,
  getMeetingBaseYear,
  getMeetingCutoffRange,
  layoutMeetingSheet,
  parseMeetingNotes,
  type MeetingDocKind,
  type Triple,
} from "../meeting-sheet";
import { MeetingSheet } from "./MeetingSheet";
import { NextYearBudgetModal } from "./NextYearBudgetModal";

const DOC_TABS: { key: MeetingDocKind; label: string }[] = [
  { key: "budget", label: "예산안 (공동의회용)" },
  { key: "half", label: "전반기 결산 (제직회용)" },
];

const MM_TO_PX = 96 / 25.4;
/** 모바일(< md) 미리보기 최소 배율 — 폭에 맞춰 줄이면 글자를 읽을 수 없어 좌우로 밀어 봄 */
const MOBILE_MIN_SCALE = 0.85;

/**
 * 재정 보고서 > 회의용 양식
 *  - 공동의회 예산안 · 제직회 전반기 결산을 A4 가로 1장으로 미리보고 그대로 인쇄/PDF 저장
 *  - 기존 결산·예산 보고서와 완전히 분리된 추가 양식 (보고서 계산·인쇄 규칙은 건드리지 않음)
 */
export function MeetingSheetTab() {
  const { settings, offerings, expenses, updateSettings } = useChurchStore();
  const { effectiveRoles } = useAuth();
  const canEdit = canWritePath(effectiveRoles, "/finance-reports");
  const today = getTodayISO();
  const thisYear = Number(today.slice(0, 4));

  const [kind, setKind] = useRememberedState<MeetingDocKind>("meeting:kind", "budget");
  // 예산안 기본 연도: 하반기엔 내년, 상반기엔 올해 / 전반기 결산: 올해
  const [years, setYears] = useRememberedState<Record<MeetingDocKind, number>>(
    "meeting:years",
    () => ({
      budget: Math.max(
        Number(today.slice(5, 7)) >= 7 ? thisYear + 1 : thisYear,
        getBudgetYear(settings)
      ),
      half: thisYear,
    })
  );
  const [cutoffs, setCutoffs] = useRememberedState<Record<string, string>>(
    "meeting:cutoffs",
    {}
  );
  const [hideZero, setHideZero] = useRememberedState<boolean>("meeting:hideZero", false);
  const year = years[kind];
  const docKey = `${kind}:${year}`;
  const range = getMeetingCutoffRange(kind, year, today);
  const picked = cutoffs[docKey];
  const cutoffISO =
    picked && picked >= range.min && picked <= range.max ? picked : range.initial;

  const yearOptions = useMemo(() => {
    const list = new Set(
      collectBudgetYears(settings, [
        ...offerings.map((o) => o.date),
        ...expenses.map((e) => e.date),
      ])
    );
    list.add(year);
    return Array.from(list).sort((a, b) => b - a);
  }, [settings, offerings, expenses, year]);

  const accounts = useMemo(
    () =>
      getOperatingBalanceInfo(
        settings.bankAccounts,
        offerings,
        expenses,
        settings.yearlyOpeningBalances
      ),
    [settings.bankAccounts, settings.yearlyOpeningBalances, offerings, expenses]
  );

  const data = useMemo(
    () =>
      buildMeetingSheet({
        kind,
        year,
        cutoffISO,
        settings,
        offerings,
        expenses,
        initialBalance: accounts.primaryAccount?.account.initialBalance ?? 0,
        buildingFundAccountId: accounts.buildingFundAccount?.account.id ?? null,
        hideZero,
      }),
    [kind, year, cutoffISO, settings, offerings, expenses, accounts, hideZero]
  );

  // 제목 · 보고자 · 설명: 입력 중인 값(draft)이 없으면 저장된 값 사용
  const saved = settings.meetingSheet ?? {};
  const [reporterDraft, setReporterDraft] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const save = (patch: Partial<MeetingSheetSettings>) => {
    if (!canEdit) return;
    const next: MeetingSheetSettings = { ...saved, ...patch };
    if (!next.reporter) delete next.reporter;
    updateSettings({ meetingSheet: next });
  };

  // 제목은 양식·연도별로 따로 저장 (기본 제목 그대로면 저장하지 않음)
  const title = saved.titles?.[docKey] || data.title;
  const saveTitle = (value: string) => {
    if (value === title) return;
    const titles = { ...(saved.titles ?? {}) };
    if (!value || value === data.title) delete titles[docKey];
    else titles[docKey] = value;
    save({ titles });
  };

  const reporter = reporterDraft ?? saved.reporter ?? "";
  // 건축기금: 교회 설정 > 통장 관리의 건축기금 통장 잔액을 자동 표시 (통장이 없거나 0원이면 칸 숨김)
  const buildingFund =
    accounts.buildingFundAccount && accounts.buildingFundBalance > 0
      ? accounts.buildingFundBalance
      : null;

  const notesKey = kind === "budget" ? "budget" : `half:${year}`;
  const defaultNotes = saved.notes?.budget ?? getDefaultMeetingNotes(data);
  const savedNotes =
    saved.notes?.[notesKey] ??
    (kind === "budget" ? getDefaultMeetingNotes(data) : defaultNotes);
  const notesText = notesDraft[notesKey] ?? savedNotes;
  const noteTitle = kind === "budget" ? "항목 설명" : "항목 설명 · 특이사항";
  const notes = useMemo(() => parseMeetingNotes(notesText), [notesText]);
  const layout = useMemo(() => layoutMeetingSheet(data, notes), [data, notes]);

  const clearNotesDraft = () =>
    setNotesDraft((p) => {
      const next = { ...p };
      delete next[notesKey];
      return next;
    });
  const commitNotes = () => {
    const draft = notesDraft[notesKey];
    if (!canEdit || draft === undefined) return;
    if (draft !== savedNotes) save({ notes: { ...(saved.notes ?? {}), [notesKey]: draft.trim() } });
    clearNotesDraft();
  };
  const resetNotes = () => {
    const next = { ...(saved.notes ?? {}) };
    delete next[notesKey];
    save({ notes: next });
    clearNotesDraft();
  };

  // 미리보기: 카드 폭에 맞춰 축소·확대 (인쇄 때는 globals.css가 실제 크기로 되돌림)
  const isMobile = useIsMobile();
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) {
        const fit = Math.min(1.2, el.clientWidth / (SHEET_MM.width * MM_TO_PX));
        setScale(isMobile ? Math.max(MOBILE_MIN_SCALE, fit) : fit);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);

  const handleExportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const line = (...v: (string | number)[]) => v.map(esc).join(",");
    const amounts = (t: Triple) => t.map((v) => (v === null ? "" : v));
    const heads = data.columns.map((c) => `${c.label}${c.sub ?? ""}`);
    const out = [
      line(title, settings.officialName),
      "",
      line("구분", "항목", ...heads),
      ...data.income.rows.map((r) => line("수입부", r.name, ...amounts(r.values))),
      line("수입부", "수입계", ...amounts(data.income.total)),
      ...data.expense.groups.flatMap((g) =>
        g.rows.length === 0
          ? [line(g.name, g.name, ...amounts(g.sum))]
          : [
              ...g.rows.map((r) => line(g.name, r.name, ...amounts(r.values))),
              line(g.name, "소계", ...amounts(g.sum)),
            ]
      ),
      line("지출부", "지출계", ...amounts(data.expense.total)),
      line("총괄", "수입 - 지출", ...amounts(data.net)),
      "",
      line("총잔액", data.balance.label),
      line("이월금", "총수입", "총지출", "최종잔액", "건축기금 적립금"),
      line(
        data.balance.opening,
        data.balance.income,
        data.balance.expense,
        data.balance.closing,
        buildingFund ?? ""
      ),
    ];
    const blob = new Blob(["\uFEFF" + out.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[()\s\\/:*?"<>|]+/g, "_").replace(/_$/, "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const baseYear = getMeetingBaseYear(kind, year);
  const budgetMissing =
    data.targetSource === "carryover" || data.targetSource === "none";

  return (
    <div className="space-y-5">
      {/* 이 탭이 열려 있을 때만 A4 가로 · 여백 8mm */}
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } }`}</style>

      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-sm px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className={`${UI_SEGMENT_GROUP} max-md:grid max-md:grid-cols-2 max-md:w-full`}>
            {DOC_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={kind === t.key}
                onClick={() => {
                  commitNotes();
                  setKind(t.key);
                }}
                className={`${UI_SEGMENT_ITEM} max-md:px-0 max-md:text-[12px] max-md:tracking-tight ${
                  kind === t.key
                    ? "bg-teal-700 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-2 max-md:w-full">
            <button
              type="button"
              onClick={handleExportCsv}
              className={`${UI_TOOLBAR_BTN} max-md:h-[40px] max-md:px-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
            >
              <Download className={UI_TOOLBAR_ICON} />
              엑셀(CSV)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="A4 가로 1장 인쇄 또는 PDF 저장"
              className={`${UI_TOOLBAR_BTN} max-md:h-[40px] max-md:px-2 bg-slate-900 hover:bg-slate-800 text-white`}
            >
              <Printer className={UI_TOOLBAR_ICON} />
              인쇄 / PDF 저장
            </button>
          </div>
        </div>

        <div className="flex flex-wrap min-[1180px]:flex-nowrap items-center gap-x-3 min-[1400px]:gap-x-5 gap-y-2 pt-2.5 border-t border-slate-200 text-sm font-semibold text-slate-600 whitespace-nowrap max-md:grid max-md:grid-cols-2 max-md:text-[13px]">
          <label className="inline-flex items-center gap-2 max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0.5 max-md:min-w-0">
            연도
            <select
              value={year}
              onChange={(e) => {
                commitNotes();
                const next = Number(e.target.value);
                setYears((p) => ({ ...p, [kind]: next }));
              }}
              className={`${UI_TOOLBAR_SELECT} max-md:h-[40px] max-md:w-full max-md:px-2.5`}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0.5 max-md:min-w-0">
            결산 기준일
            <input
              type="date"
              value={cutoffISO}
              min={range.min}
              max={range.max}
              onChange={(e) => {
                const v = e.target.value;
                if (v) setCutoffs((p) => ({ ...p, [docKey]: v }));
              }}
              className={`${UI_TOOLBAR_INPUT} max-md:h-[40px] max-md:w-full max-md:min-w-0 max-md:px-2.5`}
            />
          </label>
          <label className="inline-flex items-center gap-2 max-md:min-w-0 min-[1180px]:min-w-0 min-[1180px]:flex-1 min-[1180px]:max-w-56">
            <span className="shrink-0">보고자</span>
            <input
              type="text"
              value={reporter}
              maxLength={20}
              placeholder="예: ○○○ 장로"
              onChange={(e) => setReporterDraft(e.target.value)}
              onBlur={() => {
                if (!canEdit || reporterDraft === null) return;
                if (reporterDraft.trim() !== (saved.reporter ?? ""))
                  save({ reporter: reporterDraft.trim() });
                setReporterDraft(null);
              }}
              className={`${UI_TOOLBAR_INPUT} w-36 max-md:h-[40px] max-md:w-full max-md:min-w-0 max-md:px-2 max-md:text-[12.5px] min-[1180px]:w-full min-[1180px]:min-w-0`}
            />
          </label>
          <label
            title="예산과 결산이 모두 0원인 항목을 표에서 뺍니다"
            className="inline-flex items-center gap-2 cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={hideZero}
              onChange={(e) => setHideZero(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 accent-teal-700"
            />
            0원 항목 숨기기
          </label>
          {canEdit && (
            <button
              type="button"
              aria-expanded={editorOpen}
              onClick={() => setEditorOpen((v) => !v)}
              className={`${UI_TOOLBAR_BTN} max-md:col-span-2 max-md:h-[40px] shrink-0 lg:ml-auto border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
            >
              <PencilLine className={UI_TOOLBAR_ICON} />
              항목 설명 수정
            </button>
          )}
        </div>

        {canEdit && editorOpen && (
          <div className="pt-2.5 border-t border-slate-200 space-y-2">
            <p className="text-xs text-slate-600">
              한 줄에 하나씩 적습니다. <b>항목: 설명</b>으로 적으면 항목 이름이 굵게 나옵니다.
              {kind === "half" && " 이 내용은 선택한 연도의 전반기 결산에만 적용됩니다."}
            </p>
            <textarea
              value={notesText}
              rows={8}
              onChange={(e) => {
                const v = e.target.value;
                setNotesDraft((p) => ({ ...p, [notesKey]: v }));
              }}
              onBlur={commitNotes}
              aria-label={noteTitle}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 focus:outline-none focus:border-teal-600"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={resetNotes}
                className={`${UI_TOOLBAR_BTN} border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
              >
                기본 설명으로 되돌리기
              </button>
              <button
                type="button"
                onClick={() => {
                  commitNotes();
                  setEditorOpen(false);
                }}
                className={`${UI_TOOLBAR_BTN} bg-teal-700 hover:bg-teal-800 text-white`}
              >
                저장
              </button>
            </div>
          </div>
        )}
      </div>

      {budgetMissing && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {data.targetSource === "carryover"
              ? `${year}년 예산이 아직 편성되지 않아 ${getBudgetYear(settings)}년 예산을 그대로 표시하고 있습니다.`
              : `${year}년 예산 기록이 없어 0원으로 표시됩니다.`}
          </span>
          {canEdit && kind === "budget" && data.targetSource === "carryover" && (
            <button
              type="button"
              onClick={() => setIsSimulatorOpen(true)}
              className={`${UI_TOOLBAR_BTN} bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800`}
            >
              <SlidersHorizontal className={UI_TOOLBAR_ICON} />
              {year}년 예산안 편성
            </button>
          )}
        </div>
      )}
      {(layout.warnings.dense || layout.warnings.notesCut) && (
        <p className="no-print rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900">
          {layout.warnings.notesCut
            ? `${noteTitle}이 길어 일부가 인쇄되지 않습니다. 내용을 조금 줄여 주세요.`
            : "항목이 많아 한 장에 맞추느라 글자가 작아졌습니다."}
        </p>
      )}

      <div className="meeting-sheet-card bg-white rounded-2xl border border-slate-300 shadow-sm p-3 sm:p-6">
        <p className="md:hidden no-print mb-2 text-[12px] leading-snug font-semibold text-slate-600 break-keep">
          📱 모바일에서는 표를 좌우로 밀어 보거나, 위 [인쇄 / PDF 저장]으로 확인하세요
        </p>
        <div ref={frameRef} className="max-md:overflow-x-auto print:overflow-visible">
          <div
            className="meeting-sheet-frame"
            style={{
              height: `${SHEET_MM.height * MM_TO_PX * scale}px`,
              // 모바일만 축소된 양식의 실제 폭을 잡아 가로 스크롤 (PC는 카드 폭 그대로)
              width: isMobile ? `${SHEET_MM.width * MM_TO_PX * scale}px` : undefined,
            }}
          >
            <div
              className="meeting-sheet-scaler"
              style={{ transform: `scale(${scale})`, width: `${SHEET_MM.width}mm` }}
            >
              <MeetingSheet
                data={data}
                layout={layout}
                title={title}
                onTitleSave={canEdit ? saveTitle : undefined}
                churchName={settings.officialName}
                reporter={reporter.trim()}
                noteTitle={noteTitle}
                notes={notes}
                buildingFund={buildingFund}
              />
            </div>
          </div>
        </div>
      </div>

      <NextYearBudgetModal
        isOpen={isSimulatorOpen}
        baseYear={baseYear}
        onClose={() => setIsSimulatorOpen(false)}
        onApplied={(msg) => {
          setToast(msg);
          setTimeout(() => setToast(null), 4000);
        }}
      />
      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
