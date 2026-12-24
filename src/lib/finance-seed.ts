import type {
  ExternalDonor,
  OfferingRecord,
} from "@/modules/offerings/types";
import type {
  ExpenseRecord,
  RecurringExpenseTemplate,
} from "@/modules/expenses/types";
import type {
  BankAccount,
  ChurchSettings,
  ExpenseCategoryItem,
  OfferingCategoryItem,
} from "@/modules/settings/types";
import {
  CONFIRMED_EXPENSE_CATEGORIES,
  CONFIRMED_OFFERING_CATEGORIES,
} from "@/modules/settings/account-structure";
import { addDaysISO } from "./church-week";
import { nearestSunday, sampleSeasons, sampleShiftDays } from "./sample-calendar";

/** 새로 설치한 교회의 기본 통장 — 은행·계좌번호·이월금은 빈 값으로 시작 (재정 기준 설정에서 입력) */
export const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
  {
    id: "acc-main",
    name: "주통장 (헌금·운영 계좌)",
    bankName: "",
    accountNumber: "",
    initialBalance: 0,
    isDefault: true,
    isBuildingFund: false,
  },
  {
    id: "acc-building",
    name: "건축기금 통장",
    bankName: "",
    accountNumber: "",
    initialBalance: 0,
    isDefault: false,
    isBuildingFund: true,
  },
];

/** 로컬 체험 화면 전용 가상 통장 (클라우드 운영 장부에는 쓰이지 않음) */
export const DEMO_BANK_ACCOUNTS: BankAccount[] = [
  {
    ...INITIAL_BANK_ACCOUNTS[0],
    bankName: "예시은행",
    accountNumber: "000-00-000001",
    initialBalance: 18500000,
  },
  {
    ...INITIAL_BANK_ACCOUNTS[1],
    bankName: "예시은행",
    accountNumber: "000-00-000002",
    initialBalance: 100000000,
  },
];


// 기본 계정 구조(수입 20 · 지출 8관 60) — 새로 설치할 때의 기본값 (예산은 0원에서 시작)
// 아래 예산 숫자는 로컬 체험 화면 전용 가상 예산 (재적 30명 · 주일 출석 20~26명 교회 가정)
//  - 수입 예산 합계 89,600,000원 · 지출 예산 합계 79,800,000원
export const DEMO_OFFERING_BUDGETS: Record<string, number> = {
  "off-tithe": 48000000,
  "off-sunday": 18000000,
  "off-thanks": 10000000,
  "off-mission": 6000000,
  "off-building": 3000000,
  // 절기헌금 합계 4,400,000원
  "off-newyear": 900000,
  "off-easter": 1200000,
  "off-barley": 1000000,
  "off-harvest": 1300000,
  "off-interest": 200000,
};

export const DEMO_EXPENSE_BUDGETS: Record<string, number> = {
  // 목회비 39,600,000
  "exp-past-01": 33600000,
  "exp-past-05": 6000000,
  // 관리비 21,600,000
  "exp-mng-10": 13200000,
  "exp-mng-07": 2400000,
  "exp-mng-08": 1800000,
  "exp-mng-09": 600000,
  "exp-mng-02": 3600000,
  // 선교구제 9,000,000
  "exp-mis-03": 6300000,
  "exp-mis-02": 1100000,
  "exp-mis-01": 1000000,
  "exp-mis-05": 600000,
  // 행정운영비 7,200,000
  "exp-adm-01": 3600000,
  "exp-adm-02": 600000,
  "exp-adm-07": 1800000,
  "exp-adm-08": 1200000,
  // 교육비 2,400,000
  "exp-edu-07": 800000,
  "exp-edu-05": 1200000,
  "exp-edu-02": 400000,
};

export const INITIAL_OFFERING_CATEGORIES: OfferingCategoryItem[] =
  CONFIRMED_OFFERING_CATEGORIES.map((c) => ({ ...c }));

export const INITIAL_EXPENSE_CATEGORIES: ExpenseCategoryItem[] =
  CONFIRMED_EXPENSE_CATEGORIES.map((c) => ({ ...c }));

export const DEMO_OFFERING_CATEGORIES: OfferingCategoryItem[] =
  INITIAL_OFFERING_CATEGORIES.map((c) => ({
    ...c,
    annualBudget: DEMO_OFFERING_BUDGETS[c.id] ?? 0,
  }));

export const DEMO_EXPENSE_CATEGORIES: ExpenseCategoryItem[] =
  INITIAL_EXPENSE_CATEGORIES.map((c) => ({
    ...c,
    annualBudget: DEMO_EXPENSE_BUDGETS[c.id] ?? 0,
  }));

export const DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS: Record<string, number> = {
  "off-tithe": 45000000,
  "off-sunday": 17000000,
  "off-thanks": 9500000,
  "off-mission": 5500000,
  "off-building": 3000000,
  "off-newyear": 800000,
  "off-easter": 1100000,
  "off-barley": 900000,
  "off-harvest": 1200000,
  "off-interest": 150000,
};

export const DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS: Record<string, number> = {
  "exp-past-01": 32400000,
  "exp-past-05": 6000000,
  "exp-mng-10": 12600000,
  "exp-mng-07": 2200000,
  "exp-mng-08": 1800000,
  "exp-mng-09": 600000,
  "exp-mng-02": 3200000,
  "exp-mis-03": 6000000,
  "exp-mis-02": 1000000,
  "exp-mis-01": 900000,
  "exp-mis-05": 600000,
  "exp-adm-01": 3400000,
  "exp-adm-02": 600000,
  "exp-adm-07": 1700000,
  "exp-adm-08": 1100000,
  "exp-edu-07": 700000,
  "exp-edu-05": 1100000,
  "exp-edu-02": 400000,
};

export const INITIAL_EXTERNAL_DONORS: ExternalDonor[] = [
  {
    id: "ext-01",
    name: "최영수",
    phone: "010-0000-8001",
    email: "youngsu.choi@example.com",
    address: "서울 ○○구 ○○동",
    memo: "타교회 장로 · 라면사역 및 선교 정기 후원",
    createdAt: "2026-03-15",
  },
  {
    id: "ext-02",
    name: "박지영",
    phone: "010-0000-8002",
    email: "jiyoung.park@example.com",
    address: "서울 ○○구 ○○동",
    memo: "김민수 집사 지인 · 지역 라면사역 후원",
    createdAt: "2026-09-20",
  },
  {
    id: "ext-03",
    name: "이현진",
    phone: "010-0000-8003",
    email: "",
    address: "경기 ○○시 ○○구",
    memo: "추수감사절 방문 성도",
    createdAt: "2026-11-15",
  },
];

export const INITIAL_RECURRING_TEMPLATES: RecurringExpenseTemplate[] = [
  {
    id: "rec-salary",
    title: "담임목사 사례비 (과세)",
    dayOfMonth: 25,
    categoryId: "exp-past-01",
    accountId: "acc-main",
    amount: 2800000,
    memo: "담임목사 월정 사례비 지급",
  },
  {
    id: "rec-ministry",
    title: "목회활동비 (비과세)",
    dayOfMonth: 25,
    categoryId: "exp-past-05",
    accountId: "acc-main",
    amount: 500000,
    memo: "심방·도서·목회활동비 지급",
  },
  {
    id: "rec-rent",
    title: "예배당 임대료·관리비",
    dayOfMonth: 5,
    categoryId: "exp-mng-10",
    accountId: "acc-main",
    amount: 1100000,
    memo: "예배당 월 임대료 및 건물 관리비",
  },
  {
    id: "rec-mission",
    title: "협력 선교사·미자립교회 정기 후원",
    dayOfMonth: 15,
    categoryId: "exp-mis-03",
    accountId: "acc-main",
    amount: 500000,
    memo: "협력 선교사 300,000 · 미자립교회 200,000 정기 송금",
  },
];

/* ------------------------------------------------------------------ */
/* 체험용 가상 거래 — 지난해 1월 1일부터 가장 최근 주일까지 (2026년이 첫 해)  */
/*  - 고정 시드 난수라 같은 주간에는 새로고침·재설치해도 같은 숫자가 나옵니다. */
/*  - 성도 ID(m-01 …)·외부 헌금자 ID(ext-01 …)는 체험용 가상 교적과 같습니다. */
/* ------------------------------------------------------------------ */

const SAMPLE_FIRST_YEAR = 2026;

/** 자료를 만들 해 — 지난해와 올해 (지난해 귀속 기부금 영수증도 볼 수 있게) */
function sampleYears(lastSunday: string): number[] {
  const year = Number(lastSunday.slice(0, 4));
  return year > SAMPLE_FIRST_YEAR ? [year - 1, year] : [SAMPLE_FIRST_YEAR];
}

/** 고정 시드 난수 (mulberry32) — 같은 시드면 항상 같은 순서의 값 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const monthOf = (iso: string) => Number(iso.slice(5, 7));
const byDate = (a: { date: string; createdAt: string }, b: { date: string; createdAt: string }) =>
  a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

/** 거래 ID — 2026년은 `of-1220-01`, 그 뒤로는 `of-270103-01` (실제 장부의 ID와 겹치지 않는 꼴) */
const sampleId = (prefix: "of" | "ex", date: string, seq: number) =>
  `${prefix}-${date.startsWith(String(SAMPLE_FIRST_YEAR)) ? "" : date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}-${pad2(seq)}`;

/** 체험용 헌금 ID인지 (실제 교회 장부에 올라가지 않게 막을 때 씀) */
export const isSampleOfferingId = (id: string) => /^of-(\d{2})?\d{4}-\d{2}$/.test(id);

const MEMBER_NAMES: Record<string, string> = {
  "m-01": "김민수",
  "m-02": "이은정",
  "m-03": "박도현",
  "m-04": "최하은",
  "m-05": "정성훈",
  "m-06": "한미숙",
  "m-07": "오재현",
  "m-08": "강수빈",
  "m-09": "윤태영",
  "m-10": "서지혜",
  "m-11": "임준호",
  "m-12": "송예린",
  "m-13": "조현우",
  "m-14": "배소연",
  "m-15": "신동민",
  "m-16": "유나영",
  "m-18": "한지훈",
  "m-19": "김서준",
  "m-20": "강요한",
  "m-21": "문사라",
  "m-22": "백승호",
  "m-23": "노은숙",
  "m-24": "고순자",
  "m-25": "황인철",
  "m-26": "양지영",
  "m-31": "권태호",
  "m-32": "홍정애",
};

const EXTERNAL_NAMES: Record<string, string> = {
  "ext-01": "최영수",
  "ext-02": "박지영",
  "ext-03": "이현진",
};

/** 부부 공동명의(주보 표기) */
const COUPLE_BULLETIN: Record<string, string> = {
  "m-01": "김민수·이은정",
  "m-02": "김민수·이은정",
  "m-05": "정성훈·한미숙",
  "m-06": "정성훈·한미숙",
  "m-09": "윤태영·서지혜",
  "m-10": "윤태영·서지혜",
  "m-13": "조현우·배소연",
  "m-14": "조현우·배소연",
  "m-20": "강요한·문사라",
  "m-21": "강요한·문사라",
  "m-22": "백승호·노은숙",
  "m-23": "백승호·노은숙",
  "m-25": "황인철·양지영",
  "m-26": "황인철·양지영",
};

/** 헌금할 수 있는 기간 (등록 · 이명 · 장기 결석 반영) — 기준 주일에 맞춘 날짜라 교적과 함께 옮겨 씀 */
const MEMBER_ACTIVE_RANGE: Record<string, { from?: string; to?: string }> = {
  "m-07": { to: "2026-11-22" }, // 허리 시술 후 장기 결석
  "m-08": { from: "2026-11-22" }, // 새가족 등록
  "m-16": { from: "2026-11-29" }, // 새가족 등록
  "m-18": { to: "2026-08-31" }, // 지방 이명
  "m-19": { from: "2026-10-04", to: "2026-10-11" }, // 2주 방문 후 정착 종료
};

function isMemberActive(memberId: string, date: string, shiftDays: number): boolean {
  const r = MEMBER_ACTIVE_RANGE[memberId];
  if (!r) return true;
  if (r.from && date < addDaysISO(r.from, shiftDays)) return false;
  if (r.to && date > addDaysISO(r.to, shiftDays)) return false;
  return true;
}

type SampleDonor =
  | { kind: "member"; id: string }
  | { kind: "external"; id: string }
  | { kind: "bank" }
  | { kind: "anonymous" };

type SampleMethod = "성전" | "계좌";

const OFFERING_CATEGORY_NAME = new Map(
  INITIAL_OFFERING_CATEGORIES.map((c) => [c.id, c.name])
);
const EXPENSE_CATEGORY_BY_ID = new Map(
  INITIAL_EXPENSE_CATEGORIES.map((c) => [c.id, c])
);

function buildYearOfferings(year: number, lastSunday: string): OfferingRecord[] {
  const rand = createSeededRandom(20260104 + (year - SAMPLE_FIRST_YEAR));
  const shiftDays = sampleShiftDays(lastSunday);
  const isActive = (id: string, date: string) => isMemberActive(id, date, shiftDays);
  const isFirstYear = year === SAMPLE_FIRST_YEAR;
  const season = sampleSeasons(year);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
  const vary = (base: number, spread: number, unit: number) =>
    Math.round((base * (1 + (rand() * 2 - 1) * spread)) / unit) * unit;

  const list: OfferingRecord[] = [];
  const perDay = new Map<string, number>();

  const add = (
    date: string,
    donor: SampleDonor,
    categoryId: string,
    amount: number,
    method: SampleMethod,
    opts: { memo?: string; bulletin?: boolean; highlight?: boolean } = {}
  ) => {
    const seq = (perDay.get(date) ?? 0) + 1;
    perDay.set(date, seq);
    const minutes = 9 * 60 + 20 + seq * 3;
    const base = {
      id: sampleId("of", date, seq),
      date,
      categoryId,
      categoryName: OFFERING_CATEGORY_NAME.get(categoryId) ?? categoryId,
      method,
      accountId: "acc-main",
      amount,
      ...(opts.memo ? { memo: opts.memo } : {}),
      ...(opts.highlight ? { reportHighlight: true } : {}),
      createdAt: `${date}T${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`,
    };
    if (donor.kind === "member") {
      const bulletin = opts.bulletin ? COUPLE_BULLETIN[donor.id] : undefined;
      list.push({
        ...base,
        donorType: "member",
        memberId: donor.id,
        donorName: MEMBER_NAMES[donor.id],
        ...(bulletin ? { bulletinName: bulletin } : {}),
      });
    } else if (donor.kind === "external") {
      list.push({
        ...base,
        donorType: "external",
        externalDonorId: donor.id,
        donorName: EXTERNAL_NAMES[donor.id],
      });
    } else if (donor.kind === "bank") {
      // 예금이자 등 기타 수입 — 기부금 영수증에서 자동 제외
      list.push({ ...base, donorType: "external", donorName: "예시은행" });
    } else {
      list.push({ ...base, donorType: "anonymous", donorName: "무명" });
    }
  };
  const member = (id: string): SampleDonor => ({ kind: "member", id });
  const external = (id: string): SampleDonor => ({ kind: "external", id });
  const ANON: SampleDonor = { kind: "anonymous" };
  const BANK: SampleDonor = { kind: "bank" };

  // 1) 송구영신예배 (1월 1일, 12/31 밤 예배 헌금)
  const NEW_YEAR: [string, number, SampleMethod, string?][] = [
    ["m-05", 150000, "성전", "새해 첫 예배 감사"],
    ["m-01", 100000, "성전"],
    ["m-09", 100000, "계좌"],
    ["m-13", 100000, "성전"],
    ["m-03", 50000, "성전"],
    ["m-15", 50000, "계좌"],
    ["m-04", 30000, "성전"],
    ["m-12", 30000, "성전"],
    ["m-07", 30000, "성전"],
    ["m-20", 50000, "성전"],
    ["m-22", 50000, "성전"],
    ["m-25", 50000, "계좌"],
    ["m-32", 30000, "성전"],
  ];
  for (const [id, amount, method, memo] of NEW_YEAR) {
    if (!isActive(id, `${year}-01-01`)) continue;
    add(`${year}-01-01`, member(id), "off-newyear", amount, method, { bulletin: true, memo });
  }
  add(`${year}-01-01`, ANON, "off-newyear", 68000, "성전");

  // 2) 절기 주일 (부활절 · 맥추감사 7월 첫 주일 · 추수감사 11월 셋째 주일)
  const SEASONAL: Record<
    string,
    { categoryId: string; gifts: [SampleDonor, number, SampleMethod, string?][]; anonymous: number }
  > = {
    [season.easter]: {
      categoryId: "off-easter",
      gifts: [
        [member("m-05"), 150000, "성전"],
        [member("m-01"), 100000, "계좌"],
        [member("m-20"), 100000, "성전"],
        [member("m-22"), 100000, "성전"],
        [member("m-09"), 70000, "성전"],
        [member("m-13"), 50000, "계좌"],
        [member("m-25"), 50000, "계좌"],
        [member("m-24"), 30000, "성전"],
        [member("m-31"), 30000, "계좌"],
        [member("m-32"), 30000, "성전"],
        [member("m-15"), 100000, "성전", isFirstYear ? "부활주일 세례 감사" : undefined],
        [member("m-03"), 70000, "성전"],
        [member("m-07"), 50000, "성전"],
        [member("m-11"), 50000, "계좌"],
        [member("m-04"), 30000, "성전"],
        [member("m-12"), 30000, "성전"],
        [member("m-18"), 30000, "계좌"],
        [external("ext-01"), 100000, "계좌", "부활절 감사 후원"],
      ],
      anonymous: 76000,
    },
    [season.barley]: {
      categoryId: "off-barley",
      gifts: [
        [member("m-05"), 150000, "성전"],
        [member("m-20"), 50000, "성전"],
        [member("m-22"), 50000, "성전"],
        [member("m-25"), 50000, "계좌"],
        [member("m-32"), 30000, "성전"],
        [member("m-24"), 20000, "성전"],
        [member("m-31"), 20000, "계좌"],
        [member("m-01"), 100000, "계좌"],
        [member("m-09"), 100000, "성전"],
        [member("m-13"), 100000, "계좌"],
        [member("m-03"), 50000, "성전"],
        [member("m-15"), 50000, "계좌"],
        [member("m-04"), 30000, "성전"],
        [member("m-12"), 30000, "성전"],
        [member("m-07"), 30000, "성전"],
        [member("m-18"), 30000, "계좌"],
        [external("ext-01"), 50000, "계좌"],
      ],
      anonymous: 102000,
    },
    [season.harvest]: {
      categoryId: "off-harvest",
      gifts: [
        [member("m-05"), 150000, "성전", "한 해 결실에 감사"],
        [member("m-01"), 100000, "계좌"],
        [member("m-13"), 100000, "계좌"],
        [member("m-20"), 100000, "성전"],
        [member("m-22"), 100000, "성전"],
        [member("m-25"), 100000, "계좌"],
        [member("m-09"), 100000, "성전"],
        [member("m-03"), 70000, "계좌"],
        [member("m-32"), 50000, "성전"],
        [member("m-24"), 30000, "성전"],
        [member("m-31"), 30000, "계좌"],
        [member("m-15"), 50000, "성전"],
        [member("m-07"), 50000, "성전"],
        [member("m-04"), 50000, "성전"],
        [member("m-12"), 30000, "성전"],
        [external("ext-01"), 100000, "계좌"],
        [external("ext-03"), 50000, "성전", "추수감사절 방문 감사"],
      ],
      anonymous: 84000,
    },
  };

  // 3) 매월 정기 헌금 (몇째 주일에 드리는지) — 십일조 · 선교 · 건축
  type MonthlyPlan = {
    donor: SampleDonor;
    categoryId: string;
    monthly: number;
    week: number;
    method: SampleMethod | "번갈아";
    bulletin?: boolean;
    variable?: number; // 수입이 일정하지 않은 성도 (±비율)
    bonus?: Record<number, number>; // 상여금 달 배수
    months?: number[]; // 드린 달 (장기 결석 등 불규칙)
    from?: string;
    memo?: string;
  };
  const MONTHLY: MonthlyPlan[] = [
    // 십일조 — 일곱 가정은 부부 공동명의
    { donor: member("m-05"), categoryId: "off-tithe", monthly: 480000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-01"), categoryId: "off-tithe", monthly: 400000, week: 1, method: "계좌", bulletin: true, bonus: { 2: 1.6, 9: 1.6 } },
    { donor: member("m-13"), categoryId: "off-tithe", monthly: 360000, week: 1, method: "계좌", bulletin: true, variable: 0.12 },
    { donor: member("m-09"), categoryId: "off-tithe", monthly: 360000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-12"), categoryId: "off-tithe", monthly: 150000, week: 2, method: "계좌", variable: 0.15 },
    { donor: member("m-07"), categoryId: "off-tithe", monthly: 180000, week: 2, method: "성전" },
    { donor: member("m-03"), categoryId: "off-tithe", monthly: 300000, week: 3, method: "계좌", bonus: { 7: 1.5 } },
    { donor: member("m-15"), categoryId: "off-tithe", monthly: 250000, week: 3, method: "계좌" },
    { donor: member("m-11"), categoryId: "off-tithe", monthly: 150000, week: 3, method: "계좌", months: [1, 2, 3, 5, 6, 8, 9, 10, 12] },
    { donor: member("m-08"), categoryId: "off-tithe", monthly: 150000, week: 3, method: "성전" },
    { donor: member("m-16"), categoryId: "off-tithe", monthly: 120000, week: 3, method: "성전" },
    { donor: member("m-04"), categoryId: "off-tithe", monthly: 200000, week: 4, method: "번갈아" },
    { donor: member("m-18"), categoryId: "off-tithe", monthly: 150000, week: 4, method: "계좌" },
    { donor: member("m-20"), categoryId: "off-tithe", monthly: 250000, week: 1, method: "성전", bulletin: true },
    { donor: member("m-24"), categoryId: "off-tithe", monthly: 50000, week: 1, method: "성전" },
    { donor: member("m-22"), categoryId: "off-tithe", monthly: 300000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-32"), categoryId: "off-tithe", monthly: 80000, week: 2, method: "성전" },
    { donor: member("m-25"), categoryId: "off-tithe", monthly: 260000, week: 3, method: "계좌", bulletin: true },
    { donor: member("m-31"), categoryId: "off-tithe", monthly: 130000, week: 4, method: "계좌" },
    // 선교헌금
    { donor: member("m-14"), categoryId: "off-mission", monthly: 70000, week: 1, method: "계좌" },
    { donor: member("m-10"), categoryId: "off-mission", monthly: 20000, week: 1, method: "계좌" },
    { donor: member("m-06"), categoryId: "off-mission", monthly: 50000, week: 2, method: "성전" },
    { donor: member("m-07"), categoryId: "off-mission", monthly: 30000, week: 2, method: "성전", memo: "라면사역 후원" },
    { donor: member("m-02"), categoryId: "off-mission", monthly: 50000, week: 3, method: "성전" },
    { donor: member("m-23"), categoryId: "off-mission", monthly: 30000, week: 2, method: "성전" },
    { donor: external("ext-01"), categoryId: "off-mission", monthly: 200000, week: 3, method: "계좌", from: "2026-03-15", memo: "선교 정기 후원" },
    { donor: external("ext-02"), categoryId: "off-mission", monthly: 100000, week: 2, method: "계좌", from: "2026-09-20", memo: "지역 라면사역 후원" },
    // 건축헌금 (모든 헌금은 주통장으로 합산)
    { donor: member("m-05"), categoryId: "off-building", monthly: 80000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-01"), categoryId: "off-building", monthly: 40000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-13"), categoryId: "off-building", monthly: 40000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-09"), categoryId: "off-building", monthly: 30000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-22"), categoryId: "off-building", monthly: 30000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-03"), categoryId: "off-building", monthly: 20000, week: 3, method: "계좌" },
  ];

  // 4) 감사헌금 — 매주 2~4가정 + 생일 감사 + 가끔 무명
  const THANKS_POOL = ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-12", "m-13", "m-14", "m-15", "m-18", "m-08", "m-16", "m-20", "m-21", "m-22", "m-23", "m-24", "m-25", "m-26", "m-31", "m-32"];
  const THANKS_AMOUNTS = [20000, 30000, 30000, 50000, 50000, 50000, 50000, 100000, 100000, 100000] as const;
  const THANKS_MEMOS = [
    "가정 평안 감사",
    "건강 회복 감사",
    "자녀 진학 감사",
    "이사 감사",
    "직장 승진 감사",
    "결혼기념일 감사",
    "수술 잘 마침 감사",
    "취업 감사",
    "부모님 칠순 감사",
    "한 주간 지켜주심 감사",
    "새 일터 감사",
    "여행 무사히 다녀옴 감사",
  ] as const;
  // 양력 생일 (음력 생일 성도는 제외)
  const BIRTHDAYS: Record<string, string> = {
    "m-13": "01-29",
    "m-10": "02-18",
    "m-07": "03-19",
    "m-14": "04-07",
    "m-18": "04-28",
    "m-01": "05-14",
    "m-12": "06-15",
    "m-03": "08-03",
    "m-15": "10-11",
    "m-11": "10-25",
    "m-09": "11-02",
    "m-04": "12-16",
    "m-22": "01-11",
    "m-31": "02-14",
    "m-25": "03-27",
    "m-20": "06-03",
    "m-26": "07-05",
    "m-21": "09-17",
    "m-23": "10-02",
  };

  // 5) 주정헌금(주일 총액 · 성전) — 명절 · 휴가철 리듬
  const SUNDAY_FACTOR: Record<string, number> = {
    [season.firstSunday]: 1.05,
    [nearestSunday(season.seollal)]: 0.78, // 설 연휴
    [season.easter]: 1.15, // 부활주일
    [season.barley]: 1.1, // 맥추감사주일
    [nearestSunday(`${year}-07-26`)]: 0.9,
    [nearestSunday(`${year}-08-02`)]: 0.86,
    [nearestSunday(`${year}-08-09`)]: 0.88,
    [nearestSunday(`${year}-08-16`)]: 0.9,
    [nearestSunday(season.chuseok)]: 0.84, // 추석 연휴
    [season.harvest]: 1.15, // 추수감사주일
    [season.beforeChristmas]: 1.08, // 성탄 앞 주일
  };

  for (const sunday of season.sundays) {
    const month = monthOf(sunday);
    const weekOfMonth = season.sundays.filter((d) => monthOf(d) === month).indexOf(sunday) + 1;
    const weekStart = addDaysISO(sunday, -6);

    // 주정헌금 총액
    add(sunday, ANON, "off-sunday", vary(336000 * (SUNDAY_FACTOR[sunday] ?? 1), 0.08, 1000), "성전");

    // 절기헌금
    const seasonal = SEASONAL[sunday];
    if (seasonal) {
      for (const [donor, amount, method, memo] of seasonal.gifts) {
        if (donor.kind === "member" && !isActive(donor.id, sunday)) continue;
        add(sunday, donor, seasonal.categoryId, amount, method, { bulletin: true, memo });
      }
      add(sunday, ANON, seasonal.categoryId, seasonal.anonymous, "성전");
    }

    // 정기 헌금
    for (const plan of MONTHLY) {
      if (plan.week !== weekOfMonth) continue;
      if (plan.months && !plan.months.includes(month)) continue;
      if (plan.from && sunday < plan.from) continue;
      if (plan.donor.kind === "member" && !isActive(plan.donor.id, sunday)) continue;
      let amount = plan.monthly * (plan.bonus?.[month] ?? 1);
      if (plan.variable) amount = vary(amount, plan.variable, 1000);
      const method: SampleMethod =
        plan.method === "번갈아" ? (month % 2 === 0 ? "계좌" : "성전") : plan.method;
      add(sunday, plan.donor, plan.categoryId, amount, method, {
        bulletin: plan.bulletin,
        memo: plan.memo,
      });
    }

    // 생일 감사 (생일이 든 주간의 주일)
    for (const [id, mmdd] of Object.entries(BIRTHDAYS)) {
      const birthday = `${year}-${mmdd}`;
      if (birthday < weekStart || birthday > sunday || !isActive(id, sunday)) continue;
      add(sunday, member(id), "off-thanks", id === "m-01" || id === "m-09" ? 100000 : 50000, rand() < 0.5 ? "계좌" : "성전", {
        memo: "생일 감사",
      });
    }

    // 감사헌금 2~4가정
    const count = 2 + (rand() < 0.4 ? 1 : 0) + (rand() < 0.1 ? 1 : 0);
    const pool = THANKS_POOL.filter((id) => isActive(id, sunday));
    const chosen = new Set<string>();
    while (chosen.size < count && chosen.size < pool.length) chosen.add(pick(pool));
    for (const id of chosen) {
      const withMemo = rand() < 0.45;
      add(sunday, member(id), "off-thanks", pick(THANKS_AMOUNTS), rand() < 0.4 ? "계좌" : "성전", {
        bulletin: Boolean(COUPLE_BULLETIN[id]) && rand() < 0.35,
        memo: withMemo ? pick(THANKS_MEMOS) : undefined,
      });
    }
    if (rand() < 0.3) add(sunday, ANON, "off-thanks", pick([10000, 20000, 30000, 50000] as const), "성전");
  }

  // 6) 개별 특별 헌금 · 헌물 · 방문자
  add(season.easter, member("m-06"), "off-sacred", 0, "성전", { memo: "부활절 강단 백합 화분 (헌물 봉헌)" });
  add(nearestSunday(`${year}-06-14`), member("m-12"), "off-mission", 50000, "계좌", { memo: "여름 단기선교 후원" });
  if (isFirstYear) add("2026-09-20", external("ext-02"), "off-mission", 100000, "계좌", { memo: "지역 라면사역 첫 후원" });
  const firstVisit = addDaysISO("2026-10-04", shiftDays);
  if (firstVisit.startsWith(String(year))) add(firstVisit, member("m-19"), "off-thanks", 30000, "성전", { memo: "첫 방문 감사" });
  add(season.harvest, external("ext-01"), "off-mission", 300000, "계좌", { memo: "추수감사 선교 특별 후원", highlight: true });
  add(season.harvest, external("ext-03"), "off-thanks", 100000, "성전", { memo: "방문 감사" });
  add(nearestSunday(`${year}-12-13`), member("m-02"), "off-sacred", 0, "성전", { memo: "강단 꽃꽂이 (헌물 봉헌)" });

  // 7) 예금 결산이자 (기타 수입 · 영수증 제외)
  add(`${year}-03-20`, BANK, "off-interest", 38700, "계좌", { memo: "1분기 주통장 예금 결산이자" });
  add(`${year}-06-19`, BANK, "off-interest", 41200, "계좌", { memo: "2분기 주통장 예금 결산이자" });
  add(`${year}-09-18`, BANK, "off-interest", 45900, "계좌", { memo: "3분기 주통장 예금 결산이자" });
  add(`${year}-12-18`, BANK, "off-interest", 47600, "계좌", { memo: "4분기 주통장 예금 결산이자" });

  return list;
}

function buildYearExpenses(year: number, lastSunday: string): ExpenseRecord[] {
  const rand = createSeededRandom(20261220 + (year - SAMPLE_FIRST_YEAR));
  const season = sampleSeasons(year);
  const isoOf = (month: number, day: number) => `${year}-${pad2(month)}-${pad2(day)}`;
  const vary = (base: number, spread: number, unit: number) =>
    Math.round((base * (1 + (rand() * 2 - 1) * spread)) / unit) * unit;
  const list: ExpenseRecord[] = [];
  const perDay = new Map<string, number>();

  const add = (date: string, categoryId: string, amount: number, memo: string, highlight = false) => {
    const cat = EXPENSE_CATEGORY_BY_ID.get(categoryId);
    if (!cat) return;
    const seq = (perDay.get(date) ?? 0) + 1;
    perDay.set(date, seq);
    const minutes = 10 * 60 + seq * 7;
    list.push({
      id: sampleId("ex", date, seq),
      date,
      categoryId: cat.id,
      groupName: cat.groupName,
      categoryName: cat.name,
      taxType: cat.taxType,
      accountId: "acc-main",
      amount,
      memo,
      ...(highlight ? { reportHighlight: true } : {}),
      createdAt: `${date}T${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`,
    });
  };

  // 계절에 따라 달라지는 공과금 (여름 냉방 · 겨울 난방)
  const ELECTRIC = [238400, 221700, 164300, 128900, 119600, 158200, 318600, 346200, 198400, 131700, 167900, 226300];
  const WATER_GAS = [268000, 241500, 158300, 72400, 48600, 41200, 43800, 45100, 46300, 63700, 142800, 236900];
  const BULLETIN_PER_WEEK = 22000;

  for (let m = 1; m <= 12; m++) {
    const sundays = season.sundays.filter((d) => monthOf(d) === m);
    const heating = m <= 2 || m === 12;
    // 목회비 (매월 25일)
    add(isoOf(m, 25), "exp-past-01", 2800000, `${m}월 담임목사 사례비 지급`);
    add(isoOf(m, 25), "exp-past-05", 500000, `${m}월 심방·도서·목회활동비`);
    // 관리비
    add(isoOf(m, 5), "exp-mng-10", 1100000, `${m}월 예배당 임대료·건물 관리비`);
    add(isoOf(m, 10), "exp-mng-08", WATER_GAS[m - 1], `${m}월 수도·도시가스 요금${heating ? " (난방)" : ""}`);
    add(
      isoOf(m, 17),
      "exp-mng-07",
      ELECTRIC[m - 1],
      `${m}월 예배당 전기요금${m === 7 || m === 8 ? " (냉방)" : heating ? " (난방)" : ""}`
    );
    add(isoOf(m, 23), "exp-mng-09", 49500, `${m}월 인터넷·전화 요금`);
    // 선교구제 — 매월 정기 선교 송금 (미자립교회 10일 · 협력 선교사 15일)
    add(isoOf(m, 10), "exp-mis-03", 200000, `${m}월 미자립교회 정기 후원`);
    add(isoOf(m, 15), "exp-mis-03", 300000, `${m}월 협력 선교사 정기 후원`);
    // 행정운영비 — 주보 인쇄 (월말 정산, 12월은 성탄·송구영신 특별호 포함 미리 결제)
    if (m <= 11) {
      add(isoOf(m, 27), "exp-adm-07", sundays.length * BULLETIN_PER_WEEK, `${m}월 주보 인쇄 (${sundays.length}주분)`);
    } else {
      add(isoOf(12, 18), "exp-adm-07", 132000, "12월 주보 인쇄 (성탄·송구영신 특별호 포함)");
    }
    // 친교실 커피 · 다과 (둘째 주일)
    add(sundays[1], "exp-adm-02", vary(46000, 0.25, 100), "친교실 커피 원두·다과 구입");
    // 교회 승합차 주유
    add(isoOf(m, 12), "exp-adm-08", vary(70000, 0.15, 100), "교회 승합차 주유 (심방·차량 운행)");
    // 주일학교 간식 (1월 · 수련회 달 8월 제외)
    if (m !== 1 && m !== 8) {
      const day = m === 12 ? nearestSunday(isoOf(12, 13)) : sundays[sundays.length - 1];
      add(day, "exp-edu-02", vary(31000, 0.2, 100), m === 12 ? "주일학교 성탄 발표회 연습 간식" : "주일학교 간식");
    }
  }

  // 주일 점심 식사비 (매주)
  const MEAL_SPECIAL: Record<string, [number, string]> = {
    [season.firstSunday]: [98500, "신년 첫 주일 떡국 식재료"],
    [season.easter]: [176800, "부활주일 공동 애찬 식재료·떡"],
    [season.barley]: [142300, "맥추감사주일 애찬 식재료·수박"],
    [season.harvest]: [198500, "추수감사주일 공동 애찬 및 과일·떡 준비"],
    [season.beforeChristmas]: [86400, "주일 점심 식재료 (성탄 앞 주일)"],
  };
  for (const sunday of season.sundays) {
    const special = MEAL_SPECIAL[sunday];
    if (special) add(sunday, "exp-adm-01", special[0], special[1]);
    else add(sunday, "exp-adm-01", vary(58000, 0.2, 100), "주일 점심 식재료 구입");
  }

  // 사무비 (복사지 · 토너)
  add(isoOf(2, 24), "exp-adm-07", 52000, "복사지 A4 2박스");
  add(isoOf(3, 17), "exp-adm-07", 98000, "복사기 토너 교체");
  add(isoOf(6, 23), "exp-adm-07", 52000, "복사지 A4 2박스");
  add(isoOf(7, 14), "exp-adm-07", 98000, "복사기 토너 교체");
  add(isoOf(10, 20), "exp-adm-07", 52000, "복사지 A4 2박스");
  add(isoOf(11, 17), "exp-adm-07", 98000, "복사기 토너 교체");
  // 업무상경비 (노회 · 차량 점검)
  add(isoOf(4, 14), "exp-adm-08", 58000, "봄 노회 정기회 참석 교통비");
  add(isoOf(6, 9), "exp-adm-08", 148000, "교회 승합차 정기점검·엔진오일 교환");
  add(isoOf(10, 13), "exp-adm-08", 62000, "가을 노회 정기회 참석 교통비");

  // 관리비 — 비품 · 수리 (고액, 두 해가 번갈아 나옴)
  if (year % 2 === 0) {
    add(isoOf(3, 24), "exp-mng-02", 164000, "본당 LED 조명 4개 교체");
    add(isoOf(6, 16), "exp-mng-02", 1380000, "예배당 냉난방기 점검 및 수리 (실외기 2대 냉매 충전·부품 교체)", true);
    add(nearestSunday(isoOf(11, 22)), "exp-mng-02", 680000, "예배당 무선 마이크 2채널 교체 (노후 장비 교체)", true);
  } else {
    add(isoOf(3, 23), "exp-mng-02", 186000, "교육관 출입문 잠금장치 교체");
    add(isoOf(5, 18), "exp-mng-02", 1240000, "예배당 옥상 방수 보수 공사", true);
    add(isoOf(10, 19), "exp-mng-02", 790000, "본당 빔프로젝터 교체 (노후 장비 교체)", true);
  }

  // 선교구제 — 라면사역 · 구제 · 애경사
  add(isoOf(1, 24), "exp-mis-02", 150000, "지역 독거어르신 라면·생필품 전달 (겨울)");
  add(isoOf(3, 28), "exp-mis-02", 140000, "지역 라면사역 라면 8박스 구입");
  add(isoOf(5, 30), "exp-mis-02", 130000, "지역 라면사역 라면·음료 구입");
  add(isoOf(7, 25), "exp-mis-02", 120000, "여름 무더위 이웃 라면·생수 나눔");
  add(addDaysISO(season.chuseok, -6), "exp-mis-02", 130000, "추석 맞이 지역 라면사역 물품");
  add(isoOf(11, 29), "exp-mis-02", 160000, "지역 독거어르신 라면 10박스 및 생필품 전달");
  add(isoOf(12, 10), "exp-mis-02", 220000, "성탄 맞이 지역 이웃 라면·김장 나눔 물품 구입");
  add(addDaysISO(season.seollal, -5), "exp-mis-01", 220000, "설 명절 독거어르신 쌀·생필품 지원");
  add(addDaysISO(season.chuseok, -3), "exp-mis-01", 240000, "추석 명절 이웃 생필품 나눔");
  add(isoOf(12, 16), "exp-mis-01", 500000, "성탄 맞이 지역 한부모 가정 긴급 생계 특별지원", true);
  add(isoOf(3, 9), "exp-mis-05", 100000, "교우 부친상 조화");
  add(isoOf(5, 16), "exp-mis-05", 100000, "교우 자녀 결혼 축의");
  add(isoOf(8, 21), "exp-mis-05", 100000, "협력교회 목사님 모친상 조의");
  add(isoOf(10, 24), "exp-mis-05", 100000, "교우 자녀 결혼 축의");
  add(isoOf(11, 6), "exp-mis-05", 80000, "지역 협력교회 임직식 축하 화환");

  // 교육비 — 교재 · 여름 수련회
  add(isoOf(1, 11), "exp-edu-07", 120000, "성경통독 30일 과정 교재 15권");
  add(isoOf(3, 8), "exp-edu-07", 96000, "새가족 양육 교재 (4주 과정) 10권");
  add(isoOf(9, 6), "exp-edu-07", 180000, "제자훈련 교재 12권");
  // 세계관 과정 교재는 1강이 있던 주일에 (교적의 오후 과정 날짜와 함께 옮겨 감)
  const lessonOne = addDaysISO("2026-11-08", sampleShiftDays(lastSunday));
  if (lessonOne.startsWith(String(year))) {
    add(lessonOne, "exp-edu-07", 240000, "기독교 세계관 10주 과정 교재 20권 구입");
  }
  add(isoOf(7, 24), "exp-edu-05", 880000, "여름 성경학교·수련회 숙박비 (수련원 1박 2일, 28명)", true);
  add(isoOf(7, 25), "exp-edu-05", 186400, "여름 수련회 식재료·간식");

  return list;
}

/** 지난해 1월 1일부터 마지막 주일(`lastSunday`)까지의 체험용 헌금 · 지출 */
export function buildSampleFinance(lastSunday: string): {
  offerings: OfferingRecord[];
  expenses: ExpenseRecord[];
} {
  const years = sampleYears(lastSunday);
  const untilLast = (r: { date: string }) => r.date <= lastSunday;
  return {
    offerings: years.flatMap((y) => buildYearOfferings(y, lastSunday)).filter(untilLast).sort(byDate),
    expenses: years.flatMap((y) => buildYearExpenses(y, lastSunday)).filter(untilLast).sort(byDate),
  };
}
