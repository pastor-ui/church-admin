/**
 * 지출 소항목 자동 분류 — 활성(숨김 아닌) 중분류만 대상, 3단계 매칭
 *
 *  1순위 history : 교회 실제 지출 기록에서 같은·비슷한 소항목이 가장 많이 분류된 중분류
 *  2순위 keyword : 설정의 자동분류 키워드 · 중분류 이름 · 대분류 이름 (공백·괄호 무시 부분 일치)
 *  3순위 synonym : 교회 회계 기본 유의어 (현재 교회의 활성 중분류 이름에 연결되는 것만)
 */
import type { ExpenseCategoryItem } from "@/modules/settings/types";
import { coreExpenseText, normalizeExpenseText } from "./memo";

export type AutoMatchSource = "history" | "keyword" | "synonym";

export const AUTO_MATCH_SOURCE_LABELS: Record<AutoMatchSource, string> = {
  history: "과거 지출 내역",
  keyword: "항목 이름·키워드",
  synonym: "기본 유의어",
};

export interface AutoMatchResult {
  category: ExpenseCategoryItem;
  source: AutoMatchSource;
}

interface HistoryEntry {
  key: string;
  counts: Map<string, number>;
}

export interface ExpenseHistoryIndex {
  entries: HistoryEntry[];
  byKey: Map<string, HistoryEntry>;
}

/** 과거 지출 기록 학습 색인: 정규화 소항목 → 중분류별 건수 (활성 중분류만) */
export function buildExpenseHistoryIndex(
  expenses: ReadonlyArray<{ memo?: string; categoryId: string }>,
  activeCategoryIds: ReadonlySet<string>
): ExpenseHistoryIndex {
  const byKey = new Map<string, HistoryEntry>();
  for (const ex of expenses) {
    if (!activeCategoryIds.has(ex.categoryId)) continue;
    const key = normalizeExpenseText(ex.memo);
    if (key.length < 2) continue;
    let entry = byKey.get(key);
    if (!entry) {
      entry = { key, counts: new Map() };
      byKey.set(key, entry);
    }
    entry.counts.set(ex.categoryId, (entry.counts.get(ex.categoryId) ?? 0) + 1);
  }
  return { entries: Array.from(byKey.values()), byKey };
}

function pickTop(counts: Map<string, number>): string | null {
  let best: string | null = null;
  let bestCount = 0;
  for (const [id, n] of counts) {
    if (n > bestCount) {
      best = id;
      bestCount = n;
    }
  }
  return best;
}

function matchHistory(q: string, index: ExpenseHistoryIndex): string | null {
  const exact = index.byKey.get(q);
  if (exact) return pickTop(exact.counts);
  if (q.length < 2) return null;
  const agg = new Map<string, number>();
  for (const entry of index.entries) {
    const hit =
      entry.key.includes(q) || (entry.key.length >= 2 && q.includes(entry.key));
    if (!hit) continue;
    entry.counts.forEach((n, id) => agg.set(id, (agg.get(id) ?? 0) + n));
  }
  return agg.size ? pickTop(agg) : null;
}

function matchKeywordAndName(
  q: string,
  qCore: string,
  categories: ExpenseCategoryItem[]
): ExpenseCategoryItem | null {
  let best: ExpenseCategoryItem | null = null;
  let bestScore = 0;
  for (const cat of categories) {
    let score = 0;
    for (const raw of cat.autoKeywords ?? []) {
      const kw = normalizeExpenseText(raw);
      if (!kw) continue;
      if (q.includes(kw)) score = Math.max(score, 300 + kw.length);
      // 앞 글자만 친 경우(키워드가 입력을 포함): 두 글자는 여러 항목에 걸려 3글자부터
      else if (q.length >= 3 && kw.includes(q)) score = Math.max(score, 150 + q.length);
    }
    const name = coreExpenseText(cat.name);
    if (name) {
      if (qCore.includes(name)) score = Math.max(score, 280 + name.length);
      else if (qCore.length >= 3 && name.includes(qCore))
        score = Math.max(score, 140 + qCore.length);
    }
    const group = coreExpenseText(cat.groupName);
    if (group && group.length >= 2 && qCore.includes(group)) {
      score = Math.max(score, 50 + group.length);
    }
    if (score > bestScore) {
      best = cat;
      bestScore = score;
    }
  }
  return best;
}

interface SynonymRule {
  /** 소항목에 포함되면 걸리는 낱말 (정규화 후 부분 일치) */
  words: string[];
  /** 영문 약어(낱말 단위 일치): KT·SK·LG 등 */
  latin?: string[];
  /** 이 낱말이 함께 있으면 규칙 건너뜀 (예: 책상 ≠ 도서) */
  except?: string[];
  /** 연결할 활성 중분류 이름 조각 (핵심형 부분 일치, 앞쪽 우선) */
  targets: string[];
}

/** 교회 회계 기본 유의어 — 구체적인 규칙을 앞에 둠 (같은 길이면 앞 규칙 우선) */
const SYNONYM_RULES: SynonymRule[] = [
  { words: ["전도사"], targets: ["전도사사례", "전도사"] },
  { words: ["퇴직"], targets: ["퇴직"] },
  { words: ["반주"], targets: ["반주"] },
  { words: ["지휘"], targets: ["지휘"] },
  { words: ["찬양대", "성가대"], targets: ["찬양대"] },
  { words: ["찬양팀"], targets: ["찬양팀"] },
  {
    words: ["영상", "유튜브", "방송", "송출", "자막"],
    latin: ["ai"],
    targets: ["영상", "ai사역"],
  },
  { words: ["성찬"], targets: ["성찬"] },
  { words: ["강사"], targets: ["강사"] },
  { words: ["사례", "담임목사", "목사"], targets: ["목사사례", "담임목사"] },
  {
    words: ["병원", "약국", "의료", "휴가", "검진", "진료"],
    targets: ["의료", "휴가"],
  },
  { words: ["도서", "책", "서점", "서적"], except: ["책상", "책장"], targets: ["도서"] },
  { words: ["떡", "다과", "간식", "도시락"], targets: ["행사식대"] },
  { words: ["식사", "쌀", "식자재", "반찬", "장보기"], targets: ["주일식사"] },
  { words: ["주차"], targets: ["외부주차", "주차"] },
  {
    words: ["주유", "기름", "하이패스", "보험", "수리", "정비", "세차", "통행료"],
    except: ["화재보험"],
    targets: ["차량관리", "차량"],
  },
  { words: ["전기", "한전"], targets: ["사택전기", "전기"] },
  { words: ["수도", "가스", "도시가스"], targets: ["수도가스", "수도", "가스"] },
  {
    words: ["인터넷", "전화", "통신", "와이파이"],
    latin: ["kt", "sk", "skt", "lg", "lgu"],
    targets: ["인터넷", "전화", "통신"],
  },
  { words: ["라면"], targets: ["라면"] },
  {
    words: ["화환", "조화", "장례", "결혼", "부의", "축의", "조의", "경조"],
    targets: ["애경사", "경조"],
  },
  {
    words: ["인쇄", "복사", "토너", "a4", "주보", "프린트", "잉크"],
    targets: ["사무비", "사무"],
  },
];

function hasLatinToken(rawLower: string, token: string): boolean {
  const re = new RegExp(`(^|[^a-z])${token}([^a-z]|$)`);
  return re.test(rawLower);
}

function matchSynonym(
  raw: string,
  q: string,
  categories: ExpenseCategoryItem[]
): ExpenseCategoryItem | null {
  const rawLower = raw.toLowerCase();
  let best: ExpenseCategoryItem | null = null;
  let bestScore = 0;
  for (const rule of SYNONYM_RULES) {
    if (rule.except?.some((x) => q.includes(normalizeExpenseText(x)))) continue;
    let score = 0;
    for (const w of rule.words) {
      const nw = normalizeExpenseText(w);
      if (nw && q.includes(nw)) score = Math.max(score, nw.length);
    }
    for (const t of rule.latin ?? []) {
      if (hasLatinToken(rawLower, t)) score = Math.max(score, t.length + 1);
    }
    if (score <= bestScore) continue;
    let target: ExpenseCategoryItem | null = null;
    for (const frag of rule.targets) {
      const f = coreExpenseText(frag);
      target = categories.find((c) => coreExpenseText(c.name).includes(f)) ?? null;
      if (target) break;
    }
    if (target) {
      best = target;
      bestScore = score;
    }
  }
  return best;
}

export interface AutoClassifyOptions {
  /** 이 단계까지만 사용 (예: 직접 고른 분류를 덮어쓸 때는 기본 유의어 제외) */
  maxSource?: AutoMatchSource;
}

/** 소항목 텍스트로 활성 중분류 추천 */
export function classifyExpenseMemo(
  memoText: string,
  activeCategories: ExpenseCategoryItem[],
  index: ExpenseHistoryIndex,
  options: AutoClassifyOptions = {}
): AutoMatchResult | null {
  const q = normalizeExpenseText(memoText);
  if (!q) return null;
  const byId = new Map(activeCategories.map((c) => [c.id, c] as const));

  const histId = matchHistory(q, index);
  const hist = histId ? byId.get(histId) : undefined;
  if (hist) return { category: hist, source: "history" };
  if (options.maxSource === "history") return null;

  const kw = matchKeywordAndName(q, coreExpenseText(memoText), activeCategories);
  if (kw) return { category: kw, source: "keyword" };

  if (options.maxSource === "keyword") return null;
  const syn = matchSynonym(memoText, q, activeCategories);
  if (syn) return { category: syn, source: "synonym" };
  return null;
}
