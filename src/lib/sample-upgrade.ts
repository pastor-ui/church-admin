import type { ChurchStoreData } from "./mock-store";
import type { ChurchSettings } from "@/modules/settings/types";
import {
  DEMO_EXPENSE_BUDGETS,
  DEMO_OFFERING_BUDGETS,
  DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS,
  DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS,
} from "./finance-seed";

/* ------------------------------------------------------------------ */
/* 저장된 체험 샘플 → 오늘 날짜에 맞춘 새 샘플 자동 교체 (로컬 체험 모드 전용)  */
/*  - 체험 화면을 한 번 열어 본 기기에는 그때의 샘플이 저장되어 있습니다.       */
/*  - 샘플을 넣을 때 지문(`sampleMark`)을 함께 저장해 두고, 다음에 열 때         */
/*    저장된 자료의 지문이 그대로면 손대지 않은 것으로 보고 새 샘플로 바꿉니다.   */
/*  - 그래서 샘플(`people-seed.ts` · `finance-seed.ts`)을 바꿔도 따로 할 일이   */
/*    없습니다. 아래 LEGACY 목록은 지문을 저장하지 않던 2026.12.24-5 이전용입니다. */
/* ------------------------------------------------------------------ */

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function fingerprint(rows: string[]): string {
  return `${rows.length}:${fnv1a([...rows].sort().join("\n"))}`;
}

const MARKED_LISTS = [
  "cellGroups",
  "groupSnapshots",
  "ministryTeams",
  "members",
  "visitations",
  "programs",
  "attendanceVisitors",
  "externalDonors",
  "offerings",
  "deletedOfferings",
  "expenses",
  "deletedExpenses",
  "recurringExpenseTemplates",
  "receiptIssuances",
  "leaderReports",
  "attendanceLocks",
  "financeMonthLocks",
] as const satisfies readonly (keyof ChurchStoreData)[];

/** 교회 설정을 뺀 모든 기록의 지문 (체크한 사람이 없는 출석 날짜는 화면을 열기만 해도 생기므로 세지 않음) */
export function sampleMark(data: ChurchStoreData): string {
  const checked = (list: readonly { memberIds: string[] }[] | undefined) =>
    (list ?? []).filter((r) => r.memberIds?.length);
  return fnv1a(
    JSON.stringify([
      ...MARKED_LISTS.map((key) => data[key] ?? []),
      checked(data.sundayMorningAttendance),
      checked(data.afternoonSessions),
      data.verifiedOfferingDates ?? {},
    ])
  );
}

/** 기록 목록의 지문 `건수:해시` — ID · 날짜 · 금액만 비교 (이름·메모 정리와 무관) */
export function financeFingerprint(
  list: readonly { id: string; date: string; amount: number }[]
): string {
  return fingerprint(list.map((r) => `${r.id}|${r.date}|${r.amount}`));
}

/** 교인 · 소그룹 · 사역팀 · 과정 · 심방 · 출석 · 외부 헌금자 지문 (체크한 사람이 없는 출석 날짜는 세지 않음) */
export function peopleFingerprint(
  data: Pick<
    ChurchStoreData,
    | "members"
    | "cellGroups"
    | "ministryTeams"
    | "visitations"
    | "sundayMorningAttendance"
    | "afternoonSessions"
    | "groupSnapshots"
    | "programs"
    | "externalDonors"
  >
): string {
  const join = (...values: unknown[]) => JSON.stringify(values.map((v) => v ?? ""));
  const sorted = (list: readonly string[]) => [...list].sort();
  return fingerprint([
    ...data.members.map((m) =>
      join(
        "member", m.id, m.name, m.gender, m.role, m.phone, m.status, m.newcomerStage,
        m.cellGroupId, m.previousGroupId, sorted(m.ministryTeamIds), m.registeredDate,
        m.birthDate, m.email, m.address, m.photoDataUrl, m.baptismDate, m.household,
        sorted(m.familyLinks.map((f) => `${f.memberId}:${f.relation}`)),
        m.manualTrainings.length, m.pastoralNote
      )
    ),
    ...data.cellGroups.map((g) => join("group", g.id, g.name, g.leaderName)),
    ...data.ministryTeams.map((t) => join("team", t.id, t.name)),
    ...data.visitations.map((v) => join("visit", v.id, v.memberId, v.date, v.memo, v.pinned)),
    ...data.sundayMorningAttendance
      .filter((r) => r.memberIds.length > 0)
      .map((r) => join("morning", r.date, sorted(r.memberIds))),
    ...data.afternoonSessions
      .filter((s) => s.memberIds.length > 0)
      .map((s) => join("afternoon", s.id, s.date, sorted(s.memberIds))),
    ...data.groupSnapshots.map((s) => join("snapshot", s.id, s.year, s.groups.length)),
    ...data.programs.map((p) => join("program", p.id, p.title, p.status, p.lessons.length)),
    ...data.externalDonors.map((d) => join("donor", d.id, d.name, d.phone, d.email, d.memo)),
  ]);
}

/** 2026.12.24-5 버전까지의 가상 교적 (19명) */
const LEGACY_SAMPLE_PEOPLE = ["66:757a0e52"];

/** 이전 버전 재정 샘플 (1: 10~12월 일부 · 2: 1월 1일 ~ 12월 20일, 교인 19명 기준) */
const LEGACY_SAMPLE_FINANCE = [
  { offerings: "39:09b64472", expenses: "34:5fe67290" },
  { offerings: "517:934f4041", expenses: "223:9d15e342" },
];

/** 이전 버전 고정 지출 템플릿 (1번 · 2번 재정 샘플) */
const LEGACY_SAMPLE_TEMPLATES = ["4:372f98e1", "4:91dd5224"];

/** 저장된 체험 자료가 이전 버전 샘플 그대로인지 (한 건이라도 추가·수정·삭제했으면 false) */
export function isLegacySample(data: ChurchStoreData): boolean {
  if (
    data.deletedOfferings.length > 0 ||
    data.deletedExpenses.length > 0 ||
    data.financeMonthLocks.length > 0 ||
    data.attendanceLocks.length > 0 ||
    data.attendanceVisitors.length > 0 ||
    data.leaderReports.length > 0 ||
    data.receiptIssuances.length > 0 ||
    Object.keys(data.verifiedOfferingDates).length > 0
  ) {
    return false;
  }
  const offerings = financeFingerprint(data.offerings);
  const expenses = financeFingerprint(data.expenses);
  const templates = financeFingerprint(
    data.recurringExpenseTemplates.map((t) => ({
      id: t.id,
      date: String(t.dayOfMonth),
      amount: t.amount,
    }))
  );
  return (
    LEGACY_SAMPLE_FINANCE.some((l) => l.offerings === offerings && l.expenses === expenses) &&
    LEGACY_SAMPLE_TEMPLATES.includes(templates) &&
    LEGACY_SAMPLE_PEOPLE.includes(peopleFingerprint(data))
  );
}

type BudgetMap = Record<string, number>;

/** 1번 재정 샘플의 예산 (2번 샘플은 지금과 같은 예산) */
const LEGACY_BUDGETS: Record<"offering" | "expense" | "previousOffering" | "previousExpense", BudgetMap> = {
  offering: {
    "off-tithe": 48000000,
    "off-sunday": 18000000,
    "off-thanks": 10000000,
    "off-mission": 6000000,
    "off-building": 3000000,
    "off-interest": 800000,
  },
  expense: {
    "exp-past-01": 33600000,
    "exp-past-05": 6000000,
    "exp-mng-10": 18000000,
    "exp-mis-03": 6000000,
    "exp-mis-02": 3000000,
    "exp-adm-01": 7200000,
    "exp-mng-02": 3600000,
    "exp-edu-07": 2400000,
  },
  previousOffering: {
    "off-tithe": 45000000,
    "off-sunday": 17000000,
    "off-thanks": 9500000,
    "off-mission": 5500000,
    "off-harvest": 4800000,
    "off-building": 3000000,
  },
  previousExpense: {
    "exp-mng-02": 3200000,
    "exp-edu-07": 2200000,
    "exp-mis-03": 5600000,
    "exp-mis-02": 2800000,
    "exp-mng-10": 17400000,
    "exp-past-01": 32400000,
    "exp-past-05": 6000000,
    "exp-adm-01": 6800000,
  },
};

function sameBudgetMap(a: BudgetMap | undefined, b: BudgetMap): boolean {
  const entries = (m: BudgetMap | undefined) =>
    Object.entries(m ?? {})
      .filter(([, v]) => v)
      .sort(([x], [y]) => x.localeCompare(y));
  return JSON.stringify(entries(a)) === JSON.stringify(entries(b));
}

const categoryBudgets = (list: readonly { id: string; annualBudget?: number }[]): BudgetMap =>
  Object.fromEntries(list.map((c) => [c.id, c.annualBudget ?? 0]));

/** 예산을 고치지 않았으면 올해 예산으로 맞춤 (그 밖의 교회 설정은 그대로) */
export function upgradeSampleBudgets(
  settings: ChurchSettings,
  fresh: Pick<ChurchSettings, "budgetYear" | "budgetsByYear">
): ChurchSettings {
  const next = upgradeFirstSampleBudgets(settings);
  const untouched =
    sameBudgetMap(categoryBudgets(next.offeringCategories), DEMO_OFFERING_BUDGETS) &&
    sameBudgetMap(categoryBudgets(next.expenseCategories), DEMO_EXPENSE_BUDGETS) &&
    sameBudgetMap(next.previousYearOfferingBudgets, DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS) &&
    sameBudgetMap(next.previousYearExpenseBudgets, DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS) &&
    Object.values(next.budgetsByYear ?? {}).every(
      (b) =>
        sameBudgetMap(b.offering, DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS) &&
        sameBudgetMap(b.expense, DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS)
    );
  return untouched
    ? { ...next, budgetYear: fresh.budgetYear, budgetsByYear: fresh.budgetsByYear }
    : next;
}

/** 예산과 전년도 예산이 1번 샘플 값 그대로일 때만 지금 샘플 값으로 바꿈 */
function upgradeFirstSampleBudgets(settings: ChurchSettings): ChurchSettings {
  let next = settings;
  if (
    sameBudgetMap(categoryBudgets(next.offeringCategories), LEGACY_BUDGETS.offering) &&
    sameBudgetMap(categoryBudgets(next.expenseCategories), LEGACY_BUDGETS.expense)
  ) {
    next = {
      ...next,
      offeringCategories: next.offeringCategories.map((c) => ({
        ...c,
        annualBudget: DEMO_OFFERING_BUDGETS[c.id] ?? 0,
      })),
      expenseCategories: next.expenseCategories.map((c) => ({
        ...c,
        annualBudget: DEMO_EXPENSE_BUDGETS[c.id] ?? 0,
      })),
    };
  }
  const isLegacyPrevious = (offering?: BudgetMap, expense?: BudgetMap) =>
    sameBudgetMap(offering, LEGACY_BUDGETS.previousOffering) &&
    sameBudgetMap(expense, LEGACY_BUDGETS.previousExpense);
  if (isLegacyPrevious(next.previousYearOfferingBudgets, next.previousYearExpenseBudgets)) {
    next = {
      ...next,
      previousYearOfferingBudgets: { ...DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS },
      previousYearExpenseBudgets: { ...DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS },
    };
  }
  if (next.budgetsByYear) {
    next = {
      ...next,
      budgetsByYear: Object.fromEntries(
        Object.entries(next.budgetsByYear).map(([year, b]) => [
          year,
          isLegacyPrevious(b.offering, b.expense)
            ? {
                ...b,
                offering: { ...DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS },
                expense: { ...DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS },
              }
            : b,
        ])
      ),
    };
  }
  return next;
}
