export type CellGroupColor =
  | "teal"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "rose"
  | "amber"
  | "emerald"
  | "lime"
  | "slate"
  | "coral"
  | "tangerine"
  | "gold"
  | "fuchsia"
  | "pink"
  | "mocha";

export interface CellGroup {
  id: string;
  name: string;
  leaderName: string;
  /** 리더를 성도 목록에서 고른 경우 그 성도 ID (직접 입력·미정이면 없음) */
  leaderId?: string;
  color: CellGroupColor;
  description?: string;
  isNewcomerTeam?: boolean; // 새가족팀 전용 목장 여부
  /** 표시 순서 (교회 설정 > 목장 관리 ▲▼) — 클라우드는 id순으로 불러오므로 이 값으로 정렬 */
  sortOrder?: number;
}

export interface CellGroupSnapshotEntry {
  groupId: string;
  groupName: string;
  leaderName: string;
  color: CellGroupColor;
  isNewcomerTeam?: boolean;
  memberIds: string[];
  memberNames: string[];
}

export interface CellGroupYearSnapshot {
  id: string;
  year: number; // 예: 2025, 2026
  savedAt: string; // YYYY-MM-DD
  groups: CellGroupSnapshotEntry[];
}

export interface MinistryTeam {
  id: string;
  name: string;
  /** 분야 — 기본 분야(MINISTRY_TEAM_CATEGORY_PRESETS) 또는 직접 입력한 이름 */
  category: string;
  /** 표시 순서 (교회 설정 > 사역팀 관리에서 정한 순서, 작을수록 앞) */
  sortOrder?: number;
}

/** 사역팀 기본 분야 선택지 (직접 입력도 허용) */
export const MINISTRY_TEAM_CATEGORY_PRESETS: string[] = [
  "예배",
  "기도",
  "미디어",
  "섬김",
  "전도·선교",
  "교육",
  "양육",
  "행정",
];
