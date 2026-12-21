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
// 아래 예산 숫자는 로컬 체험 화면 전용 가상 예산 (재적 55명 · 주일 출석 40~48명 규모 교회 가정)
//  - 수입 예산 합계 89,600,000원 · 지출 예산 합계 79,800,000원
const DEMO_OFFERING_BUDGETS: Record<string, number> = {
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

const DEMO_EXPENSE_BUDGETS: Record<string, number> = {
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
/* 체험용 가상 거래 — 2026-01-01 ~ 2026-12-20 (주일 51번) 1년치            */
/*  - 고정 시드 난수라 새로고침·재설치해도 항상 같은 숫자가 나옵니다.        */
/*  - 성도 ID(m-01 …)·외부 헌금자 ID(ext-01 …)는 체험용 가상 교적과 같습니다. */
/* ------------------------------------------------------------------ */

/**
 * 체험용 샘플 재정 자료 버전
 *  - 1: 10~12월 일부만 있던 첫 샘플 (연간 -14,827,600원으로 보이던 자료)
 *  - 2: 1월 1일 ~ 12월 20일 1년치 현실형 흑자 샘플
 * 샘플을 다시 바꿀 때는 숫자를 올리고, 지금 샘플의 지문(sampleFinanceFingerprint)을
 * LEGACY_SAMPLE_FINANCE 에 추가하면 손대지 않은 체험 장부가 새 샘플로 자동 교체됩니다.
 */
export const SAMPLE_FINANCE_VERSION = 2;

const SAMPLE_YEAR = 2026;
const SAMPLE_LAST_SUNDAY = "2026-12-20";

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
const isoOf = (month: number, day: number) => `${SAMPLE_YEAR}-${pad2(month)}-${pad2(day)}`;
const monthOf = (iso: string) => Number(iso.slice(5, 7));

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** 2026-01-04 ~ 2026-12-20 의 모든 주일 (51번) */
function listSampleSundays(): string[] {
  const out: string[] = [];
  for (let d = "2026-01-04"; d <= SAMPLE_LAST_SUNDAY; d = addDays(d, 7)) out.push(d);
  return out;
}

const SAMPLE_SUNDAYS = listSampleSundays();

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
};

/** 헌금할 수 있는 기간 (등록 · 이명 · 장기 결석 반영) */
const MEMBER_ACTIVE_RANGE: Record<string, { from?: string; to?: string }> = {
  "m-07": { to: "2026-11-22" }, // 11월 말 허리 시술 후 장기 결석
  "m-08": { from: "2026-11-22" }, // 새가족 등록
  "m-16": { from: "2026-11-29" }, // 새가족 등록
  "m-18": { to: "2026-08-31" }, // 9월 지방 이명
  "m-19": { from: "2026-10-04", to: "2026-10-11" }, // 2주 방문 후 정착 종료
};

function isMemberActive(memberId: string, date: string): boolean {
  const r = MEMBER_ACTIVE_RANGE[memberId];
  if (!r) return true;
  if (r.from && date < r.from) return false;
  if (r.to && date > r.to) return false;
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

function buildSampleOfferings(): OfferingRecord[] {
  const rand = createSeededRandom(20260104);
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
      id: `of-${date.slice(5, 7)}${date.slice(8, 10)}-${pad2(seq)}`,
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

  // 1) 송구영신예배 (2026-01-01, 12/31 밤 예배 헌금)
  const NEW_YEAR: [string, number, SampleMethod, string?][] = [
    ["m-05", 200000, "성전", "새해 첫 예배 감사"],
    ["m-01", 150000, "성전"],
    ["m-09", 100000, "계좌"],
    ["m-13", 100000, "성전"],
    ["m-03", 50000, "성전"],
    ["m-15", 50000, "계좌"],
    ["m-04", 30000, "성전"],
    ["m-12", 30000, "성전"],
    ["m-07", 30000, "성전"],
  ];
  for (const [id, amount, method, memo] of NEW_YEAR) {
    add("2026-01-01", member(id), "off-newyear", amount, method, { bulletin: true, memo });
  }
  add("2026-01-01", ANON, "off-newyear", 118000, "성전");

  // 2) 절기 주일 (부활절 4/5 · 맥추감사 7/5 · 추수감사 11/15)
  const SEASONAL: Record<
    string,
    { categoryId: string; gifts: [SampleDonor, number, SampleMethod, string?][]; anonymous: number }
  > = {
    "2026-04-05": {
      categoryId: "off-easter",
      gifts: [
        [member("m-05"), 200000, "성전"],
        [member("m-01"), 150000, "계좌"],
        [member("m-09"), 100000, "성전"],
        [member("m-13"), 100000, "계좌"],
        [member("m-15"), 100000, "성전", "부활주일 세례 감사"],
        [member("m-03"), 70000, "성전"],
        [member("m-07"), 50000, "성전"],
        [member("m-11"), 50000, "계좌"],
        [member("m-04"), 30000, "성전"],
        [member("m-12"), 30000, "성전"],
        [member("m-18"), 30000, "계좌"],
        [external("ext-01"), 100000, "계좌", "부활절 감사 후원"],
      ],
      anonymous: 136000,
    },
    "2026-07-05": {
      categoryId: "off-barley",
      gifts: [
        [member("m-05"), 200000, "성전"],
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
      anonymous: 192000,
    },
    "2026-11-15": {
      categoryId: "off-harvest",
      gifts: [
        [member("m-05"), 200000, "성전", "한 해 결실에 감사"],
        [member("m-01"), 150000, "계좌"],
        [member("m-13"), 150000, "계좌"],
        [member("m-09"), 100000, "성전"],
        [member("m-03"), 100000, "계좌"],
        [member("m-15"), 50000, "성전"],
        [member("m-07"), 50000, "성전"],
        [member("m-04"), 50000, "성전"],
        [member("m-12"), 30000, "성전"],
        [external("ext-01"), 100000, "계좌"],
        [external("ext-03"), 50000, "성전", "추수감사절 방문 감사"],
      ],
      anonymous: 204000,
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
    // 십일조 — 네 가정은 부부 공동명의
    { donor: member("m-05"), categoryId: "off-tithe", monthly: 600000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-01"), categoryId: "off-tithe", monthly: 520000, week: 1, method: "계좌", bulletin: true, bonus: { 2: 1.6, 9: 1.6 } },
    { donor: member("m-13"), categoryId: "off-tithe", monthly: 470000, week: 1, method: "계좌", bulletin: true, variable: 0.12 },
    { donor: member("m-09"), categoryId: "off-tithe", monthly: 450000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-12"), categoryId: "off-tithe", monthly: 200000, week: 2, method: "계좌", variable: 0.15 },
    { donor: member("m-07"), categoryId: "off-tithe", monthly: 250000, week: 2, method: "성전" },
    { donor: member("m-03"), categoryId: "off-tithe", monthly: 400000, week: 3, method: "계좌", bonus: { 7: 1.5 } },
    { donor: member("m-15"), categoryId: "off-tithe", monthly: 330000, week: 3, method: "계좌" },
    { donor: member("m-11"), categoryId: "off-tithe", monthly: 200000, week: 3, method: "계좌", months: [1, 2, 3, 5, 6, 8, 9, 10, 12] },
    { donor: member("m-08"), categoryId: "off-tithe", monthly: 150000, week: 3, method: "성전" },
    { donor: member("m-16"), categoryId: "off-tithe", monthly: 120000, week: 3, method: "성전" },
    { donor: member("m-04"), categoryId: "off-tithe", monthly: 260000, week: 4, method: "번갈아" },
    { donor: member("m-18"), categoryId: "off-tithe", monthly: 200000, week: 4, method: "계좌" },
    // 선교헌금
    { donor: member("m-14"), categoryId: "off-mission", monthly: 100000, week: 1, method: "계좌" },
    { donor: member("m-10"), categoryId: "off-mission", monthly: 20000, week: 1, method: "계좌" },
    { donor: member("m-06"), categoryId: "off-mission", monthly: 50000, week: 2, method: "성전" },
    { donor: member("m-07"), categoryId: "off-mission", monthly: 30000, week: 2, method: "성전", memo: "라면사역 후원" },
    { donor: member("m-02"), categoryId: "off-mission", monthly: 50000, week: 3, method: "성전" },
    { donor: external("ext-01"), categoryId: "off-mission", monthly: 200000, week: 3, method: "계좌", from: "2026-03-15", memo: "선교 정기 후원" },
    { donor: external("ext-02"), categoryId: "off-mission", monthly: 100000, week: 2, method: "계좌", from: "2026-09-20", memo: "지역 라면사역 후원" },
    // 건축헌금 (모든 헌금은 주통장으로 합산)
    { donor: member("m-05"), categoryId: "off-building", monthly: 100000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-01"), categoryId: "off-building", monthly: 50000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-13"), categoryId: "off-building", monthly: 40000, week: 1, method: "계좌", bulletin: true },
    { donor: member("m-09"), categoryId: "off-building", monthly: 30000, week: 2, method: "계좌", bulletin: true },
    { donor: member("m-03"), categoryId: "off-building", monthly: 20000, week: 3, method: "계좌" },
  ];

  // 4) 감사헌금 — 매주 2~4가정 + 생일 감사 + 가끔 무명
  const THANKS_POOL = ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-12", "m-13", "m-14", "m-15", "m-18", "m-08", "m-16"];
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
  };

  // 5) 주정헌금(주일 총액 · 성전) — 명절 · 휴가철 리듬
  const SUNDAY_FACTOR: Record<string, number> = {
    "2026-01-04": 1.05,
    "2026-02-15": 0.78, // 설 연휴
    "2026-04-05": 1.15, // 부활주일
    "2026-07-05": 1.1, // 맥추감사주일
    "2026-07-26": 0.9,
    "2026-08-02": 0.86,
    "2026-08-09": 0.88,
    "2026-08-16": 0.9,
    "2026-09-27": 0.84, // 추석 연휴 다음 주일
    "2026-11-15": 1.15, // 추수감사주일
    "2026-12-20": 1.08, // 성탄 앞 주일
  };

  for (const sunday of SAMPLE_SUNDAYS) {
    const month = monthOf(sunday);
    const weekOfMonth = SAMPLE_SUNDAYS.filter((d) => monthOf(d) === month).indexOf(sunday) + 1;
    const weekStart = addDays(sunday, -6);

    // 주정헌금 총액
    add(sunday, ANON, "off-sunday", vary(336000 * (SUNDAY_FACTOR[sunday] ?? 1), 0.08, 1000), "성전");

    // 절기헌금
    const season = SEASONAL[sunday];
    if (season) {
      for (const [donor, amount, method, memo] of season.gifts) {
        add(sunday, donor, season.categoryId, amount, method, { bulletin: true, memo });
      }
      add(sunday, ANON, season.categoryId, season.anonymous, "성전");
    }

    // 정기 헌금
    for (const plan of MONTHLY) {
      if (plan.week !== weekOfMonth) continue;
      if (plan.months && !plan.months.includes(month)) continue;
      if (plan.from && sunday < plan.from) continue;
      if (plan.donor.kind === "member" && !isMemberActive(plan.donor.id, sunday)) continue;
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
      const birthday = `${SAMPLE_YEAR}-${mmdd}`;
      if (birthday < weekStart || birthday > sunday || !isMemberActive(id, sunday)) continue;
      add(sunday, member(id), "off-thanks", id === "m-01" || id === "m-09" ? 100000 : 50000, rand() < 0.5 ? "계좌" : "성전", {
        memo: "생일 감사",
      });
    }

    // 감사헌금 2~4가정
    const count = 2 + (rand() < 0.4 ? 1 : 0) + (rand() < 0.1 ? 1 : 0);
    const pool = THANKS_POOL.filter((id) => isMemberActive(id, sunday));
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
  add("2026-04-05", member("m-06"), "off-sacred", 0, "성전", { memo: "부활절 강단 백합 화분 (헌물 봉헌)" });
  add("2026-06-14", member("m-12"), "off-mission", 50000, "계좌", { memo: "여름 단기선교 후원" });
  add("2026-09-20", external("ext-02"), "off-mission", 100000, "계좌", { memo: "지역 라면사역 첫 후원" });
  add("2026-10-04", member("m-19"), "off-thanks", 30000, "성전", { memo: "첫 방문 감사" });
  add("2026-11-15", external("ext-01"), "off-mission", 300000, "계좌", { memo: "추수감사 선교 특별 후원", highlight: true });
  add("2026-11-15", external("ext-03"), "off-thanks", 100000, "성전", { memo: "방문 감사" });
  add("2026-12-13", member("m-02"), "off-sacred", 0, "성전", { memo: "강단 꽃꽂이 (헌물 봉헌)" });

  // 7) 예금 결산이자 (기타 수입 · 영수증 제외)
  add("2026-03-20", BANK, "off-interest", 38700, "계좌", { memo: "1분기 주통장 예금 결산이자" });
  add("2026-06-19", BANK, "off-interest", 41200, "계좌", { memo: "2분기 주통장 예금 결산이자" });
  add("2026-09-18", BANK, "off-interest", 45900, "계좌", { memo: "3분기 주통장 예금 결산이자" });
  add("2026-12-18", BANK, "off-interest", 47600, "계좌", { memo: "4분기 주통장 예금 결산이자" });

  return list.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

function buildSampleExpenses(): ExpenseRecord[] {
  const rand = createSeededRandom(20261220);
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
      id: `ex-${date.slice(5, 7)}${date.slice(8, 10)}-${pad2(seq)}`,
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
    const sundays = SAMPLE_SUNDAYS.filter((d) => monthOf(d) === m);
    const heating = m <= 2 || m === 12;
    // 목회비 (매월 25일 — 12월분은 25일 지급 예정이라 아직 없음)
    if (m <= 11) {
      add(isoOf(m, 25), "exp-past-01", 2800000, `${m}월 담임목사 사례비 지급`);
      add(isoOf(m, 25), "exp-past-05", 500000, `${m}월 심방·도서·목회활동비`);
    }
    // 관리비
    add(isoOf(m, 5), "exp-mng-10", 1100000, `${m}월 예배당 임대료·건물 관리비`);
    add(isoOf(m, 10), "exp-mng-08", WATER_GAS[m - 1], `${m}월 수도·도시가스 요금${heating ? " (난방)" : ""}`);
    add(
      isoOf(m, 17),
      "exp-mng-07",
      ELECTRIC[m - 1],
      `${m}월 예배당 전기요금${m === 7 || m === 8 ? " (냉방)" : heating ? " (난방)" : ""}`
    );
    if (m <= 11) add(isoOf(m, 23), "exp-mng-09", 49500, `${m}월 인터넷·전화 요금`);
    // 선교구제 — 매월 정기 선교 송금 (미자립교회 10일 · 협력 선교사 15일)
    add(isoOf(m, 10), "exp-mis-03", 200000, `${m}월 미자립교회 정기 후원`);
    add(isoOf(m, 15), "exp-mis-03", 300000, `${m}월 협력 선교사 정기 후원`);
    // 행정운영비 — 주보 인쇄 (월말 정산, 12월은 성탄·송구영신 특별호 포함 미리 결제)
    if (m <= 11) {
      add(isoOf(m, 27), "exp-adm-07", sundays.length * BULLETIN_PER_WEEK, `${m}월 주보 인쇄 (${sundays.length}주분)`);
    } else {
      add("2026-12-18", "exp-adm-07", 132000, "12월 주보 인쇄 (성탄·송구영신 특별호 포함)");
    }
    // 친교실 커피 · 다과 (둘째 주일)
    add(sundays[1], "exp-adm-02", vary(46000, 0.25, 100), "친교실 커피 원두·다과 구입");
    // 교회 승합차 주유
    add(isoOf(m, 12), "exp-adm-08", vary(70000, 0.15, 100), "교회 승합차 주유 (심방·차량 운행)");
    // 주일학교 간식 (1월 · 수련회 달 8월 제외)
    if (m !== 1 && m !== 8) {
      const day = m === 12 ? "2026-12-13" : sundays[sundays.length - 1];
      add(day, "exp-edu-02", vary(31000, 0.2, 100), m === 12 ? "주일학교 성탄 발표회 연습 간식" : "주일학교 간식");
    }
  }

  // 주일 점심 식사비 (매주)
  const MEAL_SPECIAL: Record<string, [number, string]> = {
    "2026-01-04": [98500, "신년 첫 주일 떡국 식재료"],
    "2026-04-05": [176800, "부활주일 공동 애찬 식재료·떡"],
    "2026-07-05": [142300, "맥추감사주일 애찬 식재료·수박"],
    "2026-11-15": [198500, "추수감사주일 공동 애찬 및 과일·떡 준비"],
    "2026-12-20": [86400, "주일 점심 식재료 (성탄 앞 주일)"],
  };
  for (const sunday of SAMPLE_SUNDAYS) {
    const special = MEAL_SPECIAL[sunday];
    if (special) add(sunday, "exp-adm-01", special[0], special[1]);
    else add(sunday, "exp-adm-01", vary(58000, 0.2, 100), "주일 점심 식재료 구입");
  }

  // 사무비 (복사지 · 토너)
  add("2026-02-24", "exp-adm-07", 52000, "복사지 A4 2박스");
  add("2026-03-17", "exp-adm-07", 98000, "복사기 토너 교체");
  add("2026-06-23", "exp-adm-07", 52000, "복사지 A4 2박스");
  add("2026-07-14", "exp-adm-07", 98000, "복사기 토너 교체");
  add("2026-10-20", "exp-adm-07", 52000, "복사지 A4 2박스");
  add("2026-11-17", "exp-adm-07", 98000, "복사기 토너 교체");
  // 업무상경비 (노회 · 차량 점검)
  add("2026-04-14", "exp-adm-08", 58000, "봄 노회 정기회 참석 교통비");
  add("2026-06-09", "exp-adm-08", 148000, "교회 승합차 정기점검·엔진오일 교환");
  add("2026-10-13", "exp-adm-08", 62000, "가을 노회 정기회 참석 교통비");

  // 관리비 — 비품 · 수리 (고액)
  add("2026-03-24", "exp-mng-02", 164000, "본당 LED 조명 4개 교체");
  add("2026-06-16", "exp-mng-02", 1380000, "예배당 냉난방기 점검 및 수리 (실외기 2대 냉매 충전·부품 교체)", true);
  add("2026-11-22", "exp-mng-02", 680000, "예배당 무선 마이크 2채널 교체 (노후 장비 교체)", true);

  // 선교구제 — 라면사역 · 구제 · 애경사
  add("2026-01-24", "exp-mis-02", 150000, "지역 독거어르신 라면·생필품 전달 (겨울)");
  add("2026-03-28", "exp-mis-02", 140000, "지역 라면사역 라면 8박스 구입");
  add("2026-05-30", "exp-mis-02", 130000, "지역 라면사역 라면·음료 구입");
  add("2026-07-25", "exp-mis-02", 120000, "여름 무더위 이웃 라면·생수 나눔");
  add("2026-09-19", "exp-mis-02", 130000, "추석 맞이 지역 라면사역 물품");
  add("2026-11-29", "exp-mis-02", 160000, "지역 독거어르신 라면 10박스 및 생필품 전달");
  add("2026-12-10", "exp-mis-02", 220000, "성탄 맞이 지역 이웃 라면·김장 나눔 물품 구입");
  add("2026-02-12", "exp-mis-01", 220000, "설 명절 독거어르신 쌀·생필품 지원");
  add("2026-09-22", "exp-mis-01", 240000, "추석 명절 이웃 생필품 나눔");
  add("2026-12-16", "exp-mis-01", 500000, "성탄 맞이 지역 한부모 가정 긴급 생계 특별지원", true);
  add("2026-03-09", "exp-mis-05", 100000, "교우 부친상 조화");
  add("2026-05-16", "exp-mis-05", 100000, "교우 자녀 결혼 축의");
  add("2026-08-21", "exp-mis-05", 100000, "협력교회 목사님 모친상 조의");
  add("2026-10-24", "exp-mis-05", 100000, "교우 자녀 결혼 축의");
  add("2026-11-06", "exp-mis-05", 80000, "지역 협력교회 임직식 축하 화환");

  // 교육비 — 교재 · 여름 수련회
  add("2026-01-11", "exp-edu-07", 120000, "성경통독 30일 과정 교재 15권");
  add("2026-03-08", "exp-edu-07", 96000, "새가족 양육 교재 (4주 과정) 10권");
  add("2026-09-06", "exp-edu-07", 180000, "제자훈련 교재 12권");
  add("2026-11-08", "exp-edu-07", 240000, "기독교 세계관 10주 과정 교재 20권 구입");
  add("2026-07-24", "exp-edu-05", 880000, "여름 성경학교·수련회 숙박비 (수련원 1박 2일, 28명)", true);
  add("2026-07-25", "exp-edu-05", 186400, "여름 수련회 식재료·간식");

  return list.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export const INITIAL_OFFERINGS: OfferingRecord[] = buildSampleOfferings();
export const INITIAL_EXPENSES: ExpenseRecord[] = buildSampleExpenses();

/* ------------------------------------------------------------------ */
/* 이전 버전 체험 샘플 → 새 샘플 자동 교체 (로컬 체험 모드 전용)           */
/* ------------------------------------------------------------------ */

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** 기록 목록의 지문 `건수:해시` — ID · 날짜 · 금액만 비교 (이름·메모 정리와 무관) */
export function sampleFinanceFingerprint(
  list: readonly { id: string; date: string; amount: number }[]
): string {
  const rows = list.map((r) => `${r.id}|${r.date}|${r.amount}`).sort();
  return `${rows.length}:${fnv1a(rows.join("\n"))}`;
}

/** 이전 버전 체험 샘플의 지문과 예산 — 그대로 남아 있으면 손대지 않은 체험 장부로 판단 */
const LEGACY_SAMPLE_FINANCE: {
  version: number;
  offerings: string;
  expenses: string;
  templates: string;
  offeringBudgets: Record<string, number>;
  expenseBudgets: Record<string, number>;
  previousOfferingBudgets: Record<string, number>;
  previousExpenseBudgets: Record<string, number>;
}[] = [
  {
    version: 1,
    offerings: "39:09b64472",
    expenses: "34:5fe67290",
    templates: "4:372f98e1",
    offeringBudgets: {
      "off-tithe": 48000000,
      "off-sunday": 18000000,
      "off-thanks": 10000000,
      "off-mission": 6000000,
      "off-building": 3000000,
      "off-interest": 800000,
    },
    expenseBudgets: {
      "exp-past-01": 33600000,
      "exp-past-05": 6000000,
      "exp-mng-10": 18000000,
      "exp-mis-03": 6000000,
      "exp-mis-02": 3000000,
      "exp-adm-01": 7200000,
      "exp-mng-02": 3600000,
      "exp-edu-07": 2400000,
    },
    previousOfferingBudgets: {
      "off-tithe": 45000000,
      "off-sunday": 17000000,
      "off-thanks": 9500000,
      "off-mission": 5500000,
      "off-harvest": 4800000,
      "off-building": 3000000,
    },
    previousExpenseBudgets: {
      "exp-mng-02": 3200000,
      "exp-edu-07": 2200000,
      "exp-mis-03": 5600000,
      "exp-mis-02": 2800000,
      "exp-mng-10": 17400000,
      "exp-past-01": 32400000,
      "exp-past-05": 6000000,
      "exp-adm-01": 6800000,
    },
  },
];

const templateFingerprint = (list: readonly RecurringExpenseTemplate[]) =>
  sampleFinanceFingerprint(
    list.map((t) => ({ id: t.id, date: String(t.dayOfMonth), amount: t.amount }))
  );

function sameBudgetMap(a: Record<string, number> | undefined, b: Record<string, number>): boolean {
  const entries = (m: Record<string, number> | undefined) =>
    Object.entries(m ?? {})
      .filter(([, v]) => v)
      .sort(([x], [y]) => x.localeCompare(y));
  return JSON.stringify(entries(a)) === JSON.stringify(entries(b));
}

function categoryBudgetMap(list: readonly { id: string; annualBudget?: number }[]) {
  return Object.fromEntries(list.map((c) => [c.id, c.annualBudget ?? 0]));
}

export interface SampleFinanceState {
  offerings: OfferingRecord[];
  expenses: ExpenseRecord[];
  recurringExpenseTemplates: RecurringExpenseTemplate[];
  settings: ChurchSettings;
}

/**
 * 이전 버전 체험 샘플이 손대지 않은 채 남아 있으면 새 샘플로 바꾼 값을, 아니면 null 을 돌려줍니다.
 *  - 헌금·지출 기록의 ID·날짜·금액이 이전 샘플과 완전히 같을 때만 교체 (한 건이라도 추가·수정·삭제했으면 그대로 둠)
 *  - 예산 · 전년도 예산 · 고정 지출 템플릿도 이전 샘플 값 그대로일 때만 새 값으로 바꿈
 *  - 로컬 체험 모드에서만 부릅니다 (클라우드 장부에는 쓰지 않음)
 */
export function upgradeLegacySampleFinance(state: SampleFinanceState): SampleFinanceState | null {
  const offeringFp = sampleFinanceFingerprint(state.offerings);
  const expenseFp = sampleFinanceFingerprint(state.expenses);
  const legacy = LEGACY_SAMPLE_FINANCE.find(
    (l) => l.offerings === offeringFp && l.expenses === expenseFp
  );
  if (!legacy) return null;

  let settings = state.settings;
  if (
    sameBudgetMap(categoryBudgetMap(settings.offeringCategories), legacy.offeringBudgets) &&
    sameBudgetMap(categoryBudgetMap(settings.expenseCategories), legacy.expenseBudgets)
  ) {
    settings = {
      ...settings,
      offeringCategories: settings.offeringCategories.map((c) => ({
        ...c,
        annualBudget: DEMO_OFFERING_BUDGETS[c.id] ?? 0,
      })),
      expenseCategories: settings.expenseCategories.map((c) => ({
        ...c,
        annualBudget: DEMO_EXPENSE_BUDGETS[c.id] ?? 0,
      })),
    };
  }
  const isLegacyPrevious = (o?: Record<string, number>, e?: Record<string, number>) =>
    sameBudgetMap(o, legacy.previousOfferingBudgets) &&
    sameBudgetMap(e, legacy.previousExpenseBudgets);
  if (isLegacyPrevious(settings.previousYearOfferingBudgets, settings.previousYearExpenseBudgets)) {
    settings = {
      ...settings,
      previousYearOfferingBudgets: { ...DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS },
      previousYearExpenseBudgets: { ...DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS },
    };
  }
  if (settings.budgetsByYear) {
    const next = { ...settings.budgetsByYear };
    let changed = false;
    for (const [year, b] of Object.entries(next)) {
      if (!isLegacyPrevious(b.offering, b.expense)) continue;
      next[year] = {
        ...b,
        offering: { ...DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS },
        expense: { ...DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS },
      };
      changed = true;
    }
    if (changed) settings = { ...settings, budgetsByYear: next };
  }

  return {
    offerings: INITIAL_OFFERINGS,
    expenses: INITIAL_EXPENSES,
    recurringExpenseTemplates:
      templateFingerprint(state.recurringExpenseTemplates) === legacy.templates
        ? INITIAL_RECURRING_TEMPLATES
        : state.recurringExpenseTemplates,
    settings,
  };
}
