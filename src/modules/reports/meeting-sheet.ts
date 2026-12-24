/**
 * 회의용 양식 — 공동의회 예산안 · 제직회 전반기 결산을 같은 표 양식으로 만드는 계산 모듈
 *
 * - buildMeetingSheet  : 설정(수입·지출 분류, 연도별 예산)과 장부에서 표에 들어갈 행·소계·합계를 계산
 * - layoutMeetingSheet : 항목 수·이름 길이가 바뀌어도 A4 가로 1장에 들어가도록 단 나누기·행 높이·글자 크기를 계산
 *
 * 화면·인쇄 그리기는 components/MeetingSheet.tsx, 선택 도구는 components/MeetingSheetTab.tsx 가 담당합니다.
 */
import { computeOperatingBalance } from "@/modules/finance/opening-balance";
import {
  getBudgetSource,
  getYearBudget,
  type BudgetKind,
  type BudgetSource,
} from "@/modules/settings/year-budgets";
import type { ChurchSettings } from "@/modules/settings/types";

export type MeetingDocKind = "budget" | "half";
/** 표의 금액 3칸 (null = 해당 없음 "–") */
export type Triple = [number | null, number | null, number | null];

interface LedgerRecord {
  date: string;
  amount: number;
  accountId: string;
  categoryId: string;
  categoryName: string;
}

export interface SheetRow {
  key: string;
  name: string;
  values: Triple;
  /** 수입부에서 항목 성격이 바뀌는 자리의 진한 줄 */
  breakAfter?: boolean;
}

export interface SheetGroup {
  key: string;
  name: string;
  tag?: string;
  sum: Triple;
  rows: SheetRow[];
}

export interface MeetingSheetData {
  /** 기본 제목 (직접 수정한 제목은 settings.meetingSheet.titles) */
  title: string;
  columns: { label: string; sub?: string }[];
  income: { rows: SheetRow[]; total: Triple };
  expense: { groups: SheetGroup[]; total: Triple };
  net: Triple;
  balance: {
    label: string;
    opening: number;
    income: number;
    expense: number;
    closing: number;
    /** 건축기금 통장 거래가 있어 총수입·총지출과 다를 때의 안내 */
    note?: string;
  };
  /** 세 번째 칸(예산안)의 예산 상태 — 미편성 안내용 */
  targetSource: BudgetSource;
}

const addTriple = (a: Triple, b: Triple): Triple =>
  a.map((v, i) =>
    v === null && b[i] === null ? null : (v ?? 0) + (b[i] ?? 0)
  ) as Triple;

const sumRows = (rows: { values: Triple }[]): Triple =>
  rows.reduce<Triple>((t, r) => addTriple(t, r.values), [0, 0, 0]);

const hasAmount = (v: Triple) => v.some((x) => x !== null && x !== 0);

const shortDate = (iso: string) =>
  `${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}`;

/** 예산안이면 전년도, 전반기 결산이면 그해가 예산·결산 기준 연도 */
export function getMeetingBaseYear(kind: MeetingDocKind, year: number): number {
  return kind === "budget" ? year - 1 : year;
}

/** 결산 기준일로 고를 수 있는 범위와 기본값 (기본 = 기간 말일, 아직 안 지났으면 오늘) */
export function getMeetingCutoffRange(
  kind: MeetingDocKind,
  year: number,
  todayISO: string
): { min: string; max: string; initial: string } {
  const base = getMeetingBaseYear(kind, year);
  const min = `${base}-01-01`;
  const max = kind === "budget" ? `${base}-12-31` : `${base}-06-30`;
  return { min, max, initial: todayISO >= min && todayISO < max ? todayISO : max };
}

export function buildMeetingSheet(args: {
  kind: MeetingDocKind;
  year: number;
  cutoffISO: string;
  settings: ChurchSettings;
  offerings: LedgerRecord[];
  expenses: (LedgerRecord & { groupName: string })[];
  initialBalance: number;
  buildingFundAccountId: string | null;
  /** 금액 3칸이 모두 0원인 항목(빈 대분류 포함)을 표에서 감춤 */
  hideZero?: boolean;
}): MeetingSheetData {
  const { kind, year, cutoffISO, settings } = args;
  const base = getMeetingBaseYear(kind, year);
  const startISO = `${base}-01-01`;
  const inRange = (r: LedgerRecord) => r.date >= startISO && r.date <= cutoffISO;
  const offerings = args.offerings.filter(inRange);
  const expenses = args.expenses.filter(inRange);

  // 기록 1건은 반드시 한 항목에만 집계 (ID 우선 → 이름) → 항목 합계 = 장부 합계
  const tally = (
    cats: { id: string; name: string }[],
    records: (LedgerRecord & { groupName?: string })[]
  ) => {
    const ids = new Set(cats.map((c) => c.id));
    const idByName = new Map<string, string>();
    for (const c of cats) if (!idByName.has(c.name)) idByName.set(c.name, c.id);
    const byId: Record<string, number> = {};
    // 설정에서 지워진 항목의 기록: 장부에 남은 대분류·이름 그대로
    const orphans = new Map<string, { name: string; groupName: string; amount: number }>();
    for (const r of records) {
      const id = ids.has(r.categoryId)
        ? r.categoryId
        : idByName.get(r.categoryName);
      if (id) byId[id] = (byId[id] ?? 0) + r.amount;
      else {
        const name = r.categoryName?.trim() || "분류 없음";
        const groupName = r.groupName?.trim() || name;
        const key = `${groupName}>${name}`;
        const prev = orphans.get(key);
        orphans.set(key, { name, groupName, amount: (prev?.amount ?? 0) + r.amount });
      }
    }
    return { byId, orphans };
  };

  const triple = (planned: number, actual: number, next: number): Triple =>
    kind === "half" ? [planned, actual, planned - actual] : [planned, actual, next];
  const valuesOf = (
    budgetKind: BudgetKind,
    cat: { id: string; annualBudget?: number; isHidden?: boolean },
    actual: number
  ): Triple =>
    triple(
      getYearBudget(settings, budgetKind, cat, base),
      actual,
      getYearBudget(settings, budgetKind, cat, year)
    );
  // 삭제된 항목의 예산이 연도별 보관본에만 남아 있으면 합계가 빠지지 않게 1줄로 표시
  const orphanBudget = (budgetKind: BudgetKind, ids: Set<string>): Triple => {
    const left = (y: number) =>
      getBudgetSource(settings, y) === "saved"
        ? Object.entries(settings.budgetsByYear?.[String(y)]?.[budgetKind] ?? {})
            .filter(([id]) => !ids.has(id))
            .reduce((s, [, v]) => s + v, 0)
        : 0;
    return triple(left(base), 0, left(year));
  };
  // 숨김 항목은 표의 금액 칸이 모두 0원이면 빼고, 하나라도 있으면 원래 자리에 그대로
  // `0원인 항목 숨기기`를 켜면 사용 중 항목에도 같은 규칙 적용
  const isShown = (values: Triple, hidden?: boolean) =>
    hasAmount(values) || (!hidden && !args.hideZero);

  // --- 수입부 (설정 순서 그대로) ---
  const offCats = settings.offeringCategories;
  const offTally = tally(offCats, offerings);
  const modeGroup = (m?: string) => (m === "lump_sum" ? "regular" : m ?? "regular");
  const income: { row: SheetRow; mode: string }[] = [];
  for (const c of offCats) {
    const values = valuesOf("offering", c, offTally.byId[c.id] ?? 0);
    if (!isShown(values, c.isHidden)) continue;
    income.push({ row: { key: c.id, name: c.name, values }, mode: modeGroup(c.inputMode) });
  }
  offTally.orphans.forEach(({ name, amount }, key) => {
    if (amount === 0) return;
    income.push({ row: { key: `x-${key}`, name, values: triple(0, amount, 0) }, mode: "deleted" });
  });
  const lostIncome = orphanBudget("offering", new Set(offCats.map((c) => c.id)));
  if (hasAmount(lostIncome))
    income.push({
      row: { key: "x-budget", name: "삭제된 항목", values: lostIncome },
      mode: "deleted",
    });
  const incomeRows = income.map(({ row, mode }, i) =>
    i < income.length - 1 && income[i + 1].mode !== mode ? { ...row, breakAfter: true } : row
  );
  const incomeTotal = sumRows(incomeRows);

  // --- 지출부 (대분류 > 중분류, 설정 순서 그대로 · 숨김 항목도 원래 대분류의 제자리) ---
  const expCats = settings.expenseCategories;
  const expTally = tally(expCats, expenses);
  const byGroup = new Map<string, SheetRow[]>();
  const pushRow = (groupName: string, row: SheetRow) => {
    const rows = byGroup.get(groupName);
    if (rows) rows.push(row);
    else byGroup.set(groupName, [row]);
  };
  for (const c of expCats) {
    const values = valuesOf("expense", c, expTally.byId[c.id] ?? 0);
    if (isShown(values, c.isHidden)) pushRow(c.groupName, { key: c.id, name: c.name, values });
  }
  expTally.orphans.forEach(({ name, groupName, amount }, key) => {
    if (amount !== 0) pushRow(groupName, { key: `x-${key}`, name, values: triple(0, amount, 0) });
  });
  const lostExpense = orphanBudget("expense", new Set(expCats.map((c) => c.id)));
  if (hasAmount(lostExpense))
    pushRow("삭제된 항목", { key: "x-budget", name: "삭제된 항목", values: lostExpense });
  const groups: SheetGroup[] = Array.from(byGroup, ([name, rows]) => {
    const sum = sumRows(rows);
    // 이름이 대분류와 같은 항목 하나뿐이면(예: 예비비) 한 줄로 합쳐 표시
    return rows.length === 1 && rows[0].name === name
      ? { key: `g-${name}`, name, sum, rows: [] }
      : { key: `g-${name}`, name, tag: "소계", sum, rows };
  });
  const expenseTotal = groups.reduce<Triple>((t, g) => addTriple(t, g.sum), [0, 0, 0]);

  // --- 총잔액 (주통장 · 건축기금 통장 거래 제외) ---
  const include = (accountId: string) => accountId !== args.buildingFundAccountId;
  const opening = computeOperatingBalance({
    initialBalance: args.initialBalance,
    yearlyOpeningBalances: settings.yearlyOpeningBalances,
    offerings: args.offerings,
    expenses: args.expenses,
    include,
    incomeBefore: startISO,
    anchorLimit: startISO,
  }).balance;
  const operating = (list: LedgerRecord[]) =>
    list.filter((r) => include(r.accountId)).reduce((s, r) => s + r.amount, 0);
  const opIncome = operating(offerings);
  const opExpense = operating(expenses);

  const cutoffLabel = shortDate(cutoffISO);
  const isYearEnd = cutoffISO.endsWith("-12-31");
  return {
    title:
      kind === "budget"
        ? `${year}년 예산안(공동의회용)`
        : `${year}년 전반기 결산(${cutoffLabel}일 기준)`,
    columns:
      kind === "budget"
        ? [
            { label: `${base} 예산` },
            { label: `${base} 결산`, ...(isYearEnd ? {} : { sub: `(${cutoffLabel})` }) },
            { label: `${year} 예산안` },
          ]
        : [{ label: `${year} 예산` }, { label: "전반기 결산" }, { label: "예산−결산" }],
    income: { rows: incomeRows, total: incomeTotal },
    expense: { groups, total: expenseTotal },
    net: incomeTotal.map((v, i) => (v ?? 0) - (expenseTotal[i] ?? 0)) as Triple,
    balance: {
      label: `${base}.${cutoffLabel} 기준`,
      opening,
      income: opIncome,
      expense: opExpense,
      closing: opening + opIncome - opExpense,
      ...(opIncome !== (incomeTotal[1] ?? 0) || opExpense !== (expenseTotal[1] ?? 0)
        ? { note: "주통장 기준 · 건축기금 통장 거래 제외" }
        : {}),
    },
    targetSource: getBudgetSource(settings, year),
  };
}

/* ------------------------------------------------------------------ */
/* 항목 설명 · 특이사항                                                  */
/* ------------------------------------------------------------------ */

/** 기본 항목 설명 (기존 공동의회 자료 2쪽 설명) — 지금 표에 있는 항목만 자동으로 나옴 */
const DEFAULT_NOTES: [match: string, text: string][] = [
  ["사무비", "복사기 임대료, 주보·복사용지, 문구류, 은행 수수료 등"],
  ["행사식대", "절기·특별 행사 식대, 식수 대금"],
  ["손님접대비", "노회 임원, 시찰회원, 목회자 등 교회 손님 접대"],
  ["애경사비", "교우(장례·결혼·돌·입원 위로 등)와 대외(노회·시찰) 애경사"],
  ["기타공과금", "적십자회비 등"],
  ["예비비", "예산이 없거나 부족할 때 부득이 사용하는 경비"],
];

export function getDefaultMeetingNotes(data: MeetingSheetData): string {
  const names = data.expense.groups.flatMap((g) => [g.name, ...g.rows.map((r) => r.name)]);
  return DEFAULT_NOTES.filter(([match]) => names.some((n) => n.startsWith(match)))
    .map(([match, text]) => `${match}: ${text}`)
    .join("\n");
}

export interface NoteLine {
  label?: string;
  text: string;
}

/** "항목: 설명" 줄은 항목 이름을 굵게 나눠 표시 */
export function parseMeetingNotes(raw: string): NoteLine[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^([^:：]{1,10})[:：]\s*(.+)$/.exec(line);
      return m ? { label: m[1].trim(), text: m[2] } : { text: line };
    });
}

/* ------------------------------------------------------------------ */
/* A4 가로 1장 맞춤                                                      */
/* ------------------------------------------------------------------ */

/** 치수(mm). 인쇄 영역 281×194 안에서 반올림 오차로 2장이 되지 않게 높이는 193.4 */
export const SHEET_MM = {
  width: 281,
  height: 193.4,
  header: 14.1,
  bar: 5.4,
  cols: 4.8,
  gap: 2.4,
  footer: 20.4,
  incomeWidth: 84,
  expenseWidth: 95,
  incomeName: 23.4,
  expenseName: 35,
} as const;

const BODY_MM =
  SHEET_MM.height -
  SHEET_MM.header -
  SHEET_MM.bar -
  SHEET_MM.cols -
  SHEET_MM.gap -
  SHEET_MM.footer;
/** 기준 디자인(32줄)의 행 높이 — 글자 크기 배율 1.0 */
const BASE_ROW_MM = BODY_MM / 32;
const MAX_ROW_MM = 5.4;
const PT_MM = 0.3528;

/** 글자 폭 추정(mm) — 이름·설명이 칸을 넘을 때만 글자를 줄이기 위한 값 */
export function estimateTextMm(text: string, pt: number, bold = false): number {
  let em = 0;
  for (const ch of text) {
    if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) em += 0.9;
    else if (/[0-9−–%]/.test(ch)) em += 0.62;
    else if (/[A-Z]/.test(ch)) em += 0.68;
    else if (/[a-z]/.test(ch)) em += 0.56;
    else em += 0.33;
  }
  return em * pt * PT_MM * (bold ? 1.04 : 1);
}

/** 칸 폭에 맞추는 글자 배율 (넘지 않으면 1, 최소 0.62) */
export function fitScale(
  text: string,
  pt: number,
  widthMm: number,
  bold = false,
  min = 0.62
): number {
  const w = estimateTextMm(text, pt, bold);
  return w <= widthMm ? 1 : Math.max(min, widthMm / w);
}

export type ExpenseLine =
  | { type: "group"; key: string; group: SheetGroup; continued?: boolean }
  | { type: "row"; key: string; row: SheetRow };

export interface MeetingSheetLayout {
  rowMm: number;
  bodyMm: number;
  fontScale: number;
  numberScale: number;
  left: ExpenseLine[];
  right: ExpenseLine[];
  incomeTotalMm: number;
  expenseTotalMm: number;
  noteScale: number;
  notesMm: number;
  /** 화면 안내: 항목이 매우 많아 글자가 작아짐 / 설명이 길어 일부가 잘림 */
  warnings: { dense: boolean; notesCut: boolean };
}

const NOTE_LABEL_MM = 18;
const NOTE_WIDTH_MM = SHEET_MM.incomeWidth - 2.5;

function notesHeight(notes: NoteLine[], scale: number): number {
  if (notes.length === 0) return 0;
  const lines = notes.reduce((n, l) => {
    const width = l.label ? NOTE_WIDTH_MM - NOTE_LABEL_MM * scale : NOTE_WIDTH_MM;
    return n + Math.max(1, Math.ceil((estimateTextMm(l.text, 7.6 * scale) * 1.04) / width));
  }, 0);
  return 2 + 5 * scale + lines * 4.05 * scale;
}

export function layoutMeetingSheet(
  data: MeetingSheetData,
  notes: NoteLine[]
): MeetingSheetLayout {
  // 1) 지출부를 두 단으로 — 대분류 경계 우선, 한 대분류가 너무 길면 중간에서 나누고 `계속` 머리줄 추가
  const lines: ExpenseLine[] = data.expense.groups.flatMap((g) => [
    { type: "group" as const, key: g.key, group: g },
    ...g.rows.map((row) => ({ type: "row" as const, key: row.key, row })),
  ]);
  const TOTAL_ROWS = 2;
  let best = { cost: Infinity, at: lines.length, continued: null as SheetGroup | null };
  let current: SheetGroup | null = null;
  for (let at = 1; at <= lines.length; at += 1) {
    const prev = lines[at - 1];
    if (prev.type === "group") current = prev.group;
    const next = lines[at];
    const splits = next?.type === "row";
    if (splits && prev.type === "group") continue; // 대분류 줄만 단 끝에 남지 않게
    const height = Math.max(at, lines.length - at + TOTAL_ROWS + (splits ? 1 : 0));
    const cost = height + (splits ? 2.5 : 0);
    if (cost < best.cost) best = { cost, at, continued: splits ? current : null };
  }
  const left = lines.slice(0, best.at);
  const right = lines.slice(best.at);
  if (best.continued) {
    right.unshift({
      type: "group",
      key: `${best.continued.key}-continued`,
      group: best.continued,
      continued: true,
    });
  }

  // 2) 줄 수에 맞춰 행 높이 결정, 수입부 아래에 설명이 들어갈 자리까지 확보
  const incomeRows = data.income.rows.length + TOTAL_ROWS;
  const minRows = Math.max(left.length, right.length + TOTAL_ROWS, incomeRows, 1);
  const rowFor = (count: number) => Math.min(MAX_ROW_MM, BODY_MM / count);
  const spaceFor = (count: number) => BODY_MM - incomeRows * rowFor(count);
  let count = minRows;
  let noteScale = 1;
  let notesCut = false;
  if (notes.length > 0) {
    const scales = [1, 0.95, 0.9, 0.85];
    const found = scales.find((s) => notesHeight(notes, s) <= spaceFor(minRows));
    if (found) noteScale = found;
    else {
      noteScale = 0.85;
      while (count < minRows + 8 && notesHeight(notes, noteScale) > spaceFor(count)) count += 1;
      notesCut = notesHeight(notes, noteScale) > spaceFor(count);
    }
  }
  const rowMm = rowFor(count);
  const fontScale = Math.min(1.05, Math.max(0.5, rowMm / BASE_ROW_MM));

  // 3) 가장 긴 금액이 칸(20mm)을 넘지 않게 숫자 배율 조정
  const amounts = [
    data.income.total,
    data.expense.total,
    data.net,
    ...data.income.rows.map((r) => r.values),
    ...data.expense.groups.flatMap((g) => [g.sum, ...g.rows.map((r) => r.values)]),
  ].flat();
  const numberScale = Math.min(
    ...amounts.map((v) => fitScale(formatSheetAmount(v), 9 * fontScale, 18.2, true, 0.4))
  );

  return {
    rowMm,
    bodyMm: BODY_MM,
    fontScale,
    numberScale,
    left,
    right,
    incomeTotalMm: rowMm * TOTAL_ROWS,
    expenseTotalMm: Math.min(
      rowMm * 3,
      Math.max(rowMm * TOTAL_ROWS, (count - right.length) * rowMm)
    ),
    noteScale,
    notesMm: Math.max(0, spaceFor(count)),
    warnings: { dense: fontScale < 0.75, notesCut },
  };
}

/** 금액 표기: 음수는 마이너스(−), 해당 없음은 – */
export function formatSheetAmount(v: number | null): string {
  if (v === null) return "–";
  return `${v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ko-KR")}`;
}
