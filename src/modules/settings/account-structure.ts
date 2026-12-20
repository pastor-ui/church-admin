import type {
  ChurchSettings,
  ExpenseCategoryItem,
  ExpenseTaxType,
  OfferingCategoryItem,
  OfferingCategoryKind,
  OfferingInputMode,
} from "./types";

/**
 * 확정 계정 구조 (기존 교적 프로그램에서 옮겨 온 자료와도 호환)
 *  - 수입 20개: 상단 총액 2 · 상시 8 · 절기 5 · 특별 3 · 비헌금 2
 *  - 지출 8관 60개: 사용 중 52 + 숨김 8
 *
 * 이 파일은 타입만 import 합니다 (mock-store ↔ 설정 모듈 순환 참조 방지).
 */

export const ACCOUNT_STRUCTURE_VERSION = 1;

/* ------------------------------------------------------------------ */
/* 수입 20개                                                            */
/* ------------------------------------------------------------------ */

type OfferingSeed = {
  id: string;
  name: string;
  inputMode: OfferingInputMode;
  seasonMonths?: number[];
  kind?: OfferingCategoryKind;
  aliases?: string[]; // 기존 저장 항목과 이름으로 맞출 때 함께 인정하는 이름
};

const OFFERING_SEEDS: OfferingSeed[] = [
  // 1) 상단 총액 1건 전용
  { id: "off-sunday", name: "주정헌금", inputMode: "lump_sum", aliases: ["주일헌금"] },
  { id: "off-school", name: "교회학교", inputMode: "lump_sum", aliases: ["교회학교헌금"] },
  // 2) 개인별 상시 노출 8개
  { id: "off-tithe", name: "십일조", inputMode: "regular" },
  { id: "off-thanks", name: "감사헌금", inputMode: "regular" },
  { id: "off-relief", name: "구제헌금", inputMode: "regular" },
  { id: "off-mission", name: "선교헌금", inputMode: "regular" },
  { id: "off-building", name: "건축헌금", inputMode: "regular" },
  { id: "off-scholarship", name: "장학헌금", inputMode: "regular" },
  { id: "off-birthday", name: "생일감사", inputMode: "regular", aliases: ["생일감사헌금"] },
  { id: "off-etc", name: "기타헌금", inputMode: "regular" },
  // 3) 절기헌금 5개 (입력 날짜의 월에 맞춰 1개만 자동 노출)
  { id: "off-newyear", name: "송구영신", inputMode: "seasonal", seasonMonths: [12, 1], aliases: ["송구영신헌금"] },
  { id: "off-easter", name: "부활감사", inputMode: "seasonal", seasonMonths: [3, 4], aliases: ["부활절헌금", "부활감사헌금"] },
  { id: "off-barley", name: "맥추감사", inputMode: "seasonal", seasonMonths: [6, 7], aliases: ["맥추감사헌금"] },
  { id: "off-harvest", name: "추수감사", inputMode: "seasonal", seasonMonths: [11], aliases: ["추수감사헌금"] },
  { id: "off-christmas", name: "성탄감사", inputMode: "seasonal", seasonMonths: [12], aliases: ["성탄헌금", "성탄감사헌금"] },
  // 4) 비정기 특별헌금 3개 (`+ 특별헌금` 펼치기)
  { id: "off-officer", name: "제직헌신", inputMode: "more", aliases: ["제직헌신헌금"] },
  { id: "off-assembly", name: "총회주일", inputMode: "more", aliases: ["총회주일헌금"] },
  { id: "off-sacred", name: "성물헌금", inputMode: "more", kind: "sacred_item" },
  // 5) 비헌금 수입 2개 (기타 수입 입력 탭 · 기부금 영수증 자동 제외) — 설정에서 자유롭게 수정·추가 가능
  { id: "off-interest", name: "이자·기타수입", inputMode: "non_offering", aliases: ["이자수입"] },
  { id: "off-dues", name: "회비수입", inputMode: "non_offering" },
];

function kindForSeed(seed: OfferingSeed): OfferingCategoryKind {
  if (seed.inputMode === "non_offering") return "non_donation";
  return seed.kind ?? "general";
}

export const CONFIRMED_OFFERING_CATEGORIES: OfferingCategoryItem[] =
  OFFERING_SEEDS.map((s) => {
    const kind = kindForSeed(s);
    return {
      id: s.id,
      name: s.name,
      kind,
      includeInReceipt: kind !== "non_donation",
      annualBudget: 0,
      inputMode: s.inputMode,
      ...(s.seasonMonths ? { seasonMonths: [...s.seasonMonths] } : {}),
    };
  });

/* ------------------------------------------------------------------ */
/* 지출 8관 60개 (사용 중 52 + 숨김 8)                          */
/* ------------------------------------------------------------------ */

type ExpenseSeed = [
  id: string,
  name: string,
  taxType: ExpenseTaxType,
  keywords: string[],
  isHidden?: boolean,
];

const EXPENSE_SEED_GROUPS: { groupName: string; items: ExpenseSeed[] }[] = [
  {
    groupName: "목회비",
    items: [
      ["exp-past-01", "목사님 사례", "과세", ["사례비", "목사 사례", "담임목사", "월급", "급여", "상여"]],
      ["exp-past-02", "퇴직금", "일반", ["퇴직금", "퇴직적립", "퇴직연금"]],
      ["exp-past-03", "전도사 사례", "일반", ["전도사", "교육전도사"]],
      ["exp-past-04", "목회자 의료,휴가비", "과세", ["의료비", "건강검진", "병원", "휴가비", "목회자 휴가"]],
      ["exp-past-05", "도서구입비", "비과세", ["도서", "서적", "책 구입", "주석", "전자책"]],
      ["exp-past-06", "목회자 수련회비", "비과세", ["목회자 수련회", "세미나", "컨퍼런스", "연수"]],
      ["exp-past-07", "직원명절 휴가", "일반", ["명절", "설 선물", "추석", "직원 선물"]],
      ["exp-past-08", "목회연구비", "일반", ["목회연구"], true],
      ["exp-past-09", "원로사모님지원비", "일반", ["원로사모"], true],
      ["exp-past-10", "은퇴목사 위로금", "일반", ["은퇴목사", "위로금"], true],
    ],
  },
  {
    groupName: "예배비",
    items: [
      ["exp-wor-01", "반주자 사례", "일반", ["반주자", "반주 사례", "피아노 반주", "오르간"]],
      ["exp-wor-02", "찬양대 운영비", "일반", ["찬양대", "성가대", "악보", "가운"]],
      ["exp-wor-03", "찬양팀 운영비", "일반", ["찬양팀", "악기", "기타줄", "드럼", "앰프"]],
      ["exp-wor-04", "AI사역팀(영상팀)", "일반", ["영상팀", "영상", "방송", "카메라", "유튜브", "송출", "자막", "프로젝터"]],
      ["exp-wor-05", "특수사역팀", "일반", ["특수사역", "수어", "농인"]],
      ["exp-wor-06", "성찬비", "일반", ["성찬", "포도주", "포도즙", "성찬떡", "성찬기"]],
      ["exp-wor-07", "외부강사비", "일반", ["강사", "강사비", "초청", "부흥회", "설교 사례"]],
      ["exp-wor-08", "지휘자 사례", "일반", ["지휘자"], true],
    ],
  },
  {
    groupName: "교육비",
    items: [
      ["exp-edu-01", "유치부", "일반", ["유치부", "영아부", "유아부"]],
      ["exp-edu-02", "유초등부", "일반", ["유초등부", "초등부", "어린이", "주일학교"]],
      ["exp-edu-03", "중고등부", "일반", ["중고등부", "중등부", "고등부", "청소년"]],
      ["exp-edu-04", "청년부", "일반", ["청년부", "청년"]],
      ["exp-edu-05", "교육부서수련회", "일반", ["교육부서 수련회", "성경학교", "어린이 캠프", "청소년 캠프", "캠프"]],
      ["exp-edu-06", "목장교육비", "일반", ["목장교육", "목자 교육", "리더 교육", "목장 교재"]],
      ["exp-edu-07", "영성훈련지원비", "일반", ["영성훈련", "제자훈련", "양육", "세계관", "성경통독", "큐티"]],
      ["exp-edu-08", "교육교재비", "일반", ["교재", "공과"], true],
    ],
  },
  {
    groupName: "사역비",
    items: [
      ["exp-min-01", "수련회·야유회", "일반", ["수련회", "야유회", "수양회", "전교인", "버스 대절", "펜션"]],
      ["exp-min-02", "전도비", "일반", ["전도", "전도지", "전도용품", "노방"]],
      ["exp-min-03", "행사비(절기행사비)", "일반", ["행사", "절기", "부활절", "추수감사", "성탄", "맥추", "현수막", "장식"]],
      ["exp-min-04", "심방비", "일반", ["심방", "병문안", "위로 방문"]],
      ["exp-min-05", "총회·노회·시찰비", "일반", ["총회", "노회", "시찰", "상회비"]],
      ["exp-min-06", "목장활동지원비", "일반", ["목장 모임", "목장활동", "목장 식사", "목장 지원"]],
      ["exp-min-07", "등록·방문자선물", "일반", ["새가족 선물", "방문자", "등록 선물", "환영 선물", "새신자"]],
      ["exp-min-08", "행사기념품", "일반", ["기념품"], true],
    ],
  },
  {
    groupName: "선교구제",
    items: [
      ["exp-mis-01", "구제비", "일반", ["구제", "이웃돕기", "생필품", "쌀", "긴급지원", "독거"]],
      ["exp-mis-02", "라면사역비", "일반", ["라면", "라면사역"]],
      ["exp-mis-03", "선교비", "일반", ["선교", "선교사", "선교 후원", "개척교회", "미자립"]],
      ["exp-mis-04", "장학금", "일반", ["장학", "장학금", "등록금"]],
      ["exp-mis-05", "애경사비(대외,교우)", "일반", ["경조사", "조의", "부의", "축의", "화환", "조화", "결혼", "장례"]],
    ],
  },
  {
    groupName: "관리비",
    items: [
      ["exp-mng-01", "교회사택보수", "일반", ["사택 보수", "사택 수리", "도배", "장판", "보일러 수리"]],
      ["exp-mng-02", "성물·비품구입(수리포함)", "일반", ["비품", "성물", "마이크", "음향", "의자", "수리", "가전", "컴퓨터", "프린터"]],
      ["exp-mng-03", "청소관리비", "일반", ["청소", "청소용품", "세제", "방역", "소독"]],
      ["exp-mng-04", "방범관리비", "일반", ["방범", "보안", "CCTV", "세콤", "캡스"]],
      ["exp-mng-05", "차량관리비", "일반", ["주유", "기름값", "차량", "자동차보험", "정비", "세차", "통행료", "하이패스"]],
      ["exp-mng-06", "외부주차비", "일반", ["주차", "주차비", "주차장"]],
      ["exp-mng-07", "교회사택전기", "일반", ["전기", "전기요금", "전기세", "한전"]],
      ["exp-mng-08", "교회사택수도가스", "일반", ["수도", "수도요금", "가스", "가스비", "도시가스", "난방"]],
      ["exp-mng-09", "인터넷(전화)", "일반", ["인터넷", "전화", "통신비", "휴대폰", "와이파이"]],
      ["exp-mng-10", "기타공과금", "일반", ["공과금", "관리비", "임대료", "월세", "재산세", "정화조"]],
      ["exp-mng-11", "기금 및 시설관리비", "일반", ["시설관리"], true],
      ["exp-mng-12", "차량구입비", "일반", ["차량 구입"], true],
    ],
  },
  {
    groupName: "행정운영비",
    items: [
      ["exp-adm-01", "주일식사비", "일반", ["주일식사", "주일 식사", "애찬", "식재료", "장보기", "반찬"]],
      ["exp-adm-02", "손님접대비", "일반", ["접대", "손님", "다과", "커피", "식사 대접"]],
      ["exp-adm-03", "행사식대", "일반", ["행사 식대", "도시락", "출장뷔페", "케이터링"]],
      ["exp-adm-04", "주방용품(김장포함)", "일반", ["주방", "김장", "그릇", "식기", "고무장갑"]],
      ["exp-adm-05", "환경미화비", "일반", ["꽃", "화분", "꽃꽂이", "조경", "환경미화"]],
      ["exp-adm-06", "웹구독(카렌다)비", "일반", ["구독", "카렌다", "캘린더", "달력", "도메인", "호스팅", "클라우드", "zoom"]],
      ["exp-adm-07", "사무비", "일반", ["사무용품", "복사지", "토너", "잉크", "문구", "주보", "인쇄", "우편", "택배"]],
      ["exp-adm-08", "업무상경비", "일반", ["업무", "교통비", "출장", "택시", "회의비"]],
    ],
  },
  {
    groupName: "예비비",
    items: [["exp-rsv-01", "예비비", "일반", ["예비비", "긴급"]]],
  },
];

export const CONFIRMED_EXPENSE_CATEGORIES: ExpenseCategoryItem[] =
  EXPENSE_SEED_GROUPS.flatMap((g) =>
    g.items.map(([id, name, taxType, keywords, isHidden]) => ({
      id,
      groupName: g.groupName,
      name,
      taxType,
      annualBudget: 0,
      autoKeywords: [...keywords],
      ...(isHidden ? { isHidden: true } : {}),
    }))
  );

/* ------------------------------------------------------------------ */
/* 공통 판정 헬퍼                                                        */
/* ------------------------------------------------------------------ */

const compact = (s: string | undefined) => (s ?? "").replace(/\s+/g, "");

const SEASONAL_NAME_HINTS: { hint: string; months: number[] }[] = [
  { hint: "송구영신", months: [12, 1] },
  { hint: "부활", months: [3, 4] },
  { hint: "맥추", months: [6, 7] },
  { hint: "추수", months: [11] },
  { hint: "성탄", months: [12] },
];

/** 노출 방식이 지정되지 않은 항목(사용자 추가·구버전 데이터)의 노출 방식 자동 추정 */
export function inferOfferingInputMode(
  cat: Pick<OfferingCategoryItem, "name" | "kind" | "inputMode">,
  kind: OfferingCategoryKind
): OfferingInputMode {
  if (kind === "non_donation") return "non_offering";
  const valid: OfferingInputMode[] = [
    "lump_sum",
    "regular",
    "seasonal",
    "more",
    "non_offering",
  ];
  if (cat.inputMode && valid.includes(cat.inputMode)) {
    // 헌금(영수증 대상)인데 비헌금으로 표시된 모순은 상시 버튼으로 보정
    return cat.inputMode === "non_offering" ? "regular" : cat.inputMode;
  }
  const n = compact(cat.name);
  if (n === "주정헌금" || n === "주일헌금" || n.startsWith("교회학교")) return "lump_sum";
  if (SEASONAL_NAME_HINTS.some((h) => n.includes(h.hint))) return "seasonal";
  if (kind === "sacred_item") return "more";
  return "regular";
}

export function inferSeasonMonths(name: string): number[] | undefined {
  const n = compact(name);
  return SEASONAL_NAME_HINTS.find((h) => n.includes(h.hint))?.months;
}

/** 숨김 항목은 예산 0원으로 취급 — 아직 편성하지 않은 새해로 예산을 이어받을 때만 사용 */
export function getEffectiveBudget(
  cat: { annualBudget?: number; isHidden?: boolean } | undefined | null
): number {
  if (!cat || cat.isHidden) return 0;
  return cat.annualBudget ?? 0;
}

export function isActiveCategory(cat: { isHidden?: boolean }): boolean {
  return !cat.isHidden;
}

/**
 * 입력 날짜(YYYY-MM-DD)의 월에 맞는 절기 1개
 *  - 12월은 성탄감사(25일까지) → 송구영신(26일부터) 순으로 기본 선택
 *  - 해당 월 절기가 없으면 null (절기 변경 선택기로만 선택)
 */
export function pickSeasonalForDate<
  T extends Pick<OfferingCategoryItem, "id" | "name" | "seasonMonths">,
>(seasonals: T[], isoDate: string): T | null {
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  const inMonth = seasonals.filter((c) =>
    (c.seasonMonths ?? inferSeasonMonths(c.name) ?? []).includes(month)
  );
  if (inMonth.length === 0) return null;
  if (month === 12 && inMonth.length > 1) {
    // 기본 절기는 ID로 먼저 찾음 → 이름을 바꿔도 날짜별 자동 선택 유지
    const christmas = inMonth.find(
      (c) => c.id === "off-christmas" || compact(c.name).includes("성탄")
    );
    const newYear = inMonth.find(
      (c) => c.id === "off-newyear" || compact(c.name).includes("송구영신")
    );
    if (christmas && newYear) return day >= 26 ? newYear : christmas;
  }
  return inMonth[0];
}

/** 같은 날짜 월에 함께 해당하는 다른 절기 (12월: 성탄감사 ↔ 송구영신 빠른 전환) */
export function getSeasonalSiblingsForDate<
  T extends Pick<OfferingCategoryItem, "id" | "name" | "seasonMonths">,
>(seasonals: T[], isoDate: string): T[] {
  const month = Number(isoDate.slice(5, 7));
  return seasonals.filter((c) =>
    (c.seasonMonths ?? inferSeasonMonths(c.name) ?? []).includes(month)
  );
}

/* ------------------------------------------------------------------ */
/* 기존 저장 설정 → 확정 구조 1회 이관 (사용자 데이터 보존)                  */
/* ------------------------------------------------------------------ */

function normalizeSeasonMonths(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const months = Array.from(
    new Set(
      raw
        .map((m) => Number(m))
        .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
    )
  );
  return months.length > 0 ? months : undefined;
}

/** 수입 항목 1개 정규화: 성격(kind) ↔ 노출 방식(inputMode) 일관성 유지 */
export function normalizeOfferingCategory(
  cat: OfferingCategoryItem,
  kind: OfferingCategoryKind
): OfferingCategoryItem {
  const inputMode = inferOfferingInputMode(cat, kind);
  const seasonMonths =
    inputMode === "seasonal"
      ? normalizeSeasonMonths(cat.seasonMonths) ?? inferSeasonMonths(cat.name)
      : undefined;
  const next: OfferingCategoryItem = {
    ...cat,
    kind,
    includeInReceipt: kind !== "non_donation",
    inputMode,
  };
  if (seasonMonths) next.seasonMonths = seasonMonths;
  else delete next.seasonMonths;
  if (!cat.isHidden) delete next.isHidden;
  return next;
}

/**
 * 확정 계정 구조 1회 이관 (accountStructureVersion 미만인 저장 설정에만 적용 · 결정적·멱등)
 *  - 확정 항목은 기존 항목과 id 또는 이름이 같으면 기존 id·예산·키워드를 그대로 이어받음
 *    (기존 헌금·지출 기록의 categoryId 연결 유지)
 *  - 확정 목록에 없는 기존 항목은 지우지 않고 `숨김`으로 남겨
 *    과거 결산·지출 검색에서 원래 이름 그대로 집계되게 함
 */
export function migrateCategoriesToConfirmedStructure(
  offeringCats: OfferingCategoryItem[],
  expenseCats: ExpenseCategoryItem[],
  resolveKind: (cat: OfferingCategoryItem) => OfferingCategoryKind
): {
  offeringCategories: OfferingCategoryItem[];
  expenseCategories: ExpenseCategoryItem[];
} {
  // --- 수입 ---
  const usedOff = new Set<string>();
  const nextOffering: OfferingCategoryItem[] = CONFIRMED_OFFERING_CATEGORIES.map(
    (confirmed) => {
      const seed = OFFERING_SEEDS.find((s) => s.id === confirmed.id);
      const names = [confirmed.name, ...(seed?.aliases ?? [])].map(compact);
      const existing =
        offeringCats.find((c) => !usedOff.has(c.id) && c.id === confirmed.id) ??
        offeringCats.find(
          (c) => !usedOff.has(c.id) && names.includes(compact(c.name))
        );
      if (!existing) return { ...confirmed };
      usedOff.add(existing.id);
      return {
        ...confirmed,
        id: existing.id,
        annualBudget: existing.annualBudget ?? 0,
      };
    }
  );
  for (const legacy of offeringCats) {
    if (usedOff.has(legacy.id)) continue;
    if (nextOffering.some((c) => c.id === legacy.id)) continue;
    nextOffering.push(
      normalizeOfferingCategory({ ...legacy, isHidden: true }, resolveKind(legacy))
    );
  }

  // --- 지출 ---
  const usedExp = new Set<string>();
  const nextExpense: ExpenseCategoryItem[] = CONFIRMED_EXPENSE_CATEGORIES.map(
    (confirmed) => {
      const existing =
        expenseCats.find((c) => !usedExp.has(c.id) && c.id === confirmed.id) ??
        expenseCats.find(
          (c) =>
            !usedExp.has(c.id) &&
            compact(c.groupName) === compact(confirmed.groupName) &&
            compact(c.name) === compact(confirmed.name)
        ) ??
        expenseCats.find(
          (c) => !usedExp.has(c.id) && compact(c.name) === compact(confirmed.name)
        );
      if (!existing) return { ...confirmed };
      usedExp.add(existing.id);
      const keywords = Array.from(
        new Set([...(existing.autoKeywords ?? []), ...(confirmed.autoKeywords ?? [])])
      );
      return {
        ...confirmed,
        id: existing.id,
        annualBudget: existing.annualBudget ?? 0,
        autoKeywords: keywords,
      };
    }
  );
  for (const legacy of expenseCats) {
    if (usedExp.has(legacy.id)) continue;
    if (nextExpense.some((c) => c.id === legacy.id)) continue;
    nextExpense.push({ ...legacy, isHidden: true });
  }

  return { offeringCategories: nextOffering, expenseCategories: nextExpense };
}

/** 설정 화면 등에서 쓰는 확정 구조 요약 */
export function summarizeAccountStructure(settings: Pick<
  ChurchSettings,
  "offeringCategories" | "expenseCategories"
>) {
  const exp = settings.expenseCategories;
  return {
    offeringTotal: settings.offeringCategories.filter((c) => !c.isHidden).length,
    expenseActive: exp.filter((c) => !c.isHidden).length,
    expenseHidden: exp.filter((c) => c.isHidden).length,
    expenseGroups: new Set(exp.filter((c) => !c.isHidden).map((c) => c.groupName))
      .size,
  };
}
