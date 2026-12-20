import type { CellGroup, CellGroupColor } from "./types";

export * from "./types";
export { getLeaderNameTokens, isCellGroupLeader, putLeadersFirst } from "./leader";
export { BulkGroupAssignModal } from "./components/BulkGroupAssignModal";
export { GroupHistoryModal } from "./components/GroupHistoryModal";
export { GroupColorPicker } from "./components/GroupColorPicker";

export const NEWCOMER_TEAM_GROUP_ID = "cg-newcomer-team";

export function isNewcomerTeamGroup(
  group: Pick<CellGroup, "id" | "name" | "isNewcomerTeam"> | undefined | null
): boolean {
  if (!group) return false;
  return Boolean(
    group.isNewcomerTeam ||
      group.id === NEWCOMER_TEAM_GROUP_ID ||
      group.name.trim() === "새가족팀"
  );
}

/**
 * 16색 원형 컬러 팔레트 (교회 설정, 출석 체크, 교적, 대시보드 목장별 그래프 공통 사용)
 *  - 오렌지의 저장값은 "tangerine": 예전 데이터의 "orange"는 `주황`(amber)으로 읽어 왔으므로 그대로 둠
 */
export const CELL_GROUP_COLOR_OPTIONS: {
  value: CellGroupColor;
  label: string;
  swatch: string;
  hex: string;
}[] = [
  { value: "teal", label: "청록", swatch: "bg-teal-500", hex: "#14b8a6" },
  { value: "sky", label: "하늘", swatch: "bg-sky-500", hex: "#0ea5e9" },
  { value: "blue", label: "파랑", swatch: "bg-blue-500", hex: "#3b82f6" },
  { value: "indigo", label: "남색", swatch: "bg-indigo-500", hex: "#6366f1" },
  { value: "violet", label: "보라", swatch: "bg-violet-500", hex: "#8b5cf6" },
  { value: "rose", label: "분홍", swatch: "bg-rose-500", hex: "#f43f5e" },
  { value: "amber", label: "주황", swatch: "bg-amber-500", hex: "#f59e0b" },
  { value: "emerald", label: "초록", swatch: "bg-emerald-500", hex: "#10b981" },
  { value: "lime", label: "라임", swatch: "bg-lime-500", hex: "#84cc16" },
  { value: "slate", label: "슬레이트", swatch: "bg-slate-500", hex: "#64748b" },
  { value: "coral", label: "코랄", swatch: "bg-[#f8705a]", hex: "#f8705a" },
  { value: "tangerine", label: "오렌지", swatch: "bg-orange-500", hex: "#f97316" },
  { value: "gold", label: "골드", swatch: "bg-yellow-500", hex: "#eab308" },
  { value: "fuchsia", label: "자주", swatch: "bg-fuchsia-600", hex: "#c026d3" },
  { value: "pink", label: "핑크", swatch: "bg-pink-400", hex: "#f472b6" },
  { value: "mocha", label: "모카", swatch: "bg-[#8d6346]", hex: "#8d6346" },
];

export const CELL_GROUP_STYLES: Record<
  CellGroupColor,
  {
    bg: string;
    text: string;
    border: string;
    /** 출석 체크 목장 카드 외곽선 (border-[1.5px]와 함께, 한 단계 진한 300 톤) */
    frame: string;
    dot: string;
    bar: string;
  }
> = {
  teal: {
    bg: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-200",
    frame: "border-teal-300",
    dot: "bg-teal-500",
    bar: "bg-teal-500",
  },
  sky: {
    bg: "bg-sky-50",
    text: "text-sky-700",
    border: "border-sky-200",
    frame: "border-sky-300",
    dot: "bg-sky-500",
    bar: "bg-sky-500",
  },
  blue: {
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    frame: "border-blue-300",
    dot: "bg-blue-500",
    bar: "bg-blue-500",
  },
  indigo: {
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
    frame: "border-indigo-300",
    dot: "bg-indigo-500",
    bar: "bg-indigo-500",
  },
  violet: {
    bg: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-200",
    frame: "border-violet-300",
    dot: "bg-violet-500",
    bar: "bg-violet-500",
  },
  rose: {
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    frame: "border-rose-300",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
  },
  amber: {
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    frame: "border-amber-300",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
  },
  emerald: {
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    frame: "border-emerald-300",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
  },
  lime: {
    bg: "bg-lime-50",
    text: "text-lime-800",
    border: "border-lime-200",
    frame: "border-lime-300",
    dot: "bg-lime-500",
    bar: "bg-lime-500",
  },
  slate: {
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-300",
    frame: "border-slate-400",
    dot: "bg-slate-500",
    bar: "bg-slate-500",
  },
  coral: {
    bg: "bg-[#fff2ef]",
    text: "text-[#b23a24]",
    border: "border-[#fbcfc5]",
    frame: "border-[#f8ae9f]",
    dot: "bg-[#f8705a]",
    bar: "bg-[#f8705a]",
  },
  tangerine: {
    bg: "bg-orange-50",
    text: "text-orange-700",
    border: "border-orange-200",
    frame: "border-orange-300",
    dot: "bg-orange-500",
    bar: "bg-orange-500",
  },
  gold: {
    bg: "bg-yellow-50",
    text: "text-yellow-800",
    border: "border-yellow-300",
    frame: "border-yellow-400",
    dot: "bg-yellow-500",
    bar: "bg-yellow-500",
  },
  fuchsia: {
    bg: "bg-fuchsia-50",
    text: "text-fuchsia-800",
    border: "border-fuchsia-200",
    frame: "border-fuchsia-300",
    dot: "bg-fuchsia-600",
    bar: "bg-fuchsia-600",
  },
  pink: {
    bg: "bg-pink-50",
    text: "text-pink-700",
    border: "border-pink-200",
    frame: "border-pink-300",
    dot: "bg-pink-400",
    bar: "bg-pink-400",
  },
  mocha: {
    bg: "bg-[#f7f1ea]",
    text: "text-[#6f4a2f]",
    border: "border-[#e2d0bf]",
    frame: "border-[#cdb299]",
    dot: "bg-[#8d6346]",
    bar: "bg-[#8d6346]",
  },
};

export function normalizeCellGroupColor(
  color: string | undefined
): CellGroupColor {
  if (color === "orange") return "amber";
  if (color && color in CELL_GROUP_STYLES) {
    return color as CellGroupColor;
  }
  return "teal";
}

export function getSafeCellGroupStyle(color: string | undefined) {
  return CELL_GROUP_STYLES[normalizeCellGroupColor(color)];
}

/**
 * 자동 배정용 색 조합: 앞에서부터 몇 개를 쓰든 서로 잘 구분되도록 정한 순서
 *  - `주황`(amber)은 새가족팀 고유 색이라 빠져 있고, 어두운 슬레이트·모카는 항상 맨 뒤
 */
const AUTO_COLOR_SETS: CellGroupColor[][] = (
  [
    ["teal", "fuchsia", "blue", "rose", "lime", "pink", "violet", "sky", "tangerine", "indigo", "emerald", "coral", "gold"],
    ["rose", "blue", "emerald", "fuchsia", "lime", "pink", "violet", "sky", "tangerine", "indigo", "teal", "coral", "gold"],
    ["violet", "teal", "pink", "lime", "fuchsia", "sky", "rose", "blue", "tangerine", "indigo", "emerald", "coral", "gold"],
    ["sky", "fuchsia", "rose", "lime", "indigo", "emerald", "pink", "tangerine", "blue", "violet", "teal", "coral", "gold"],
    ["coral", "blue", "fuchsia", "emerald", "lime", "pink", "violet", "sky", "rose", "indigo", "teal", "tangerine", "gold"],
  ] as CellGroupColor[][]
).map((set) => [...set, "slate", "mocha"]);

/** 새 목장 색: 다른 목장이 가장 적게 쓴 색 중 조합 순서가 빠른 색 */
export function pickAutoCellGroupColor(groups: Pick<CellGroup, "color">[]): CellGroupColor {
  const used = groups.map((g) => normalizeCellGroupColor(g.color));
  const count = (c: CellGroupColor) => used.filter((u) => u === c).length;
  return AUTO_COLOR_SETS[0].reduce((best, c) => (count(c) < count(best) ? c : best));
}

/**
 * 목장 전체 색을 겹치지 않게 다시 배정 (일반 목장 15개까지 중복 없음)
 *  - 새가족팀은 주황 고정, 지금 색이 어떤 조합과 같으면 그다음 조합으로 넘어감
 */
export function reassignCellGroupColors(groups: CellGroup[]): Map<string, CellGroupColor> {
  const regular = groups.filter((g) => !isNewcomerTeamGroup(g));
  const colorAt = (set: CellGroupColor[], i: number) => set[i % set.length];
  const current = AUTO_COLOR_SETS.findIndex((set) =>
    regular.every((g, i) => normalizeCellGroupColor(g.color) === colorAt(set, i))
  );
  const next = AUTO_COLOR_SETS[(current + 1) % AUTO_COLOR_SETS.length];
  return new Map<string, CellGroupColor>([
    ...groups.filter((g) => isNewcomerTeamGroup(g)).map((g) => [g.id, "amber"] as const),
    ...regular.map((g, i) => [g.id, colorAt(next, i)] as const),
  ]);
}
