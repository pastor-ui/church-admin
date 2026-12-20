import type { ChurchSettings, GroupLabelSet } from "./types";

/**
 * 교회마다 다른 호칭을 화면 글자에만 반영하는 공통 도우미
 *  - 소그룹 호칭(목장·구역·셀…)과 보조 예배 이름(오후예배·주일 2부…)
 *  - 저장된 조직 이름(`1목장` 등)·출석 기록은 절대 바꾸지 않음. 화면 문구(메뉴·제목·역할 이름)만 치환
 *  - 설정이 없으면 기본값(목장 / 목장 리더 / 목원 · 오후예배) → 문구를 그대로 돌려줌
 */

export const DEFAULT_GROUP_LABELS: GroupLabelSet = {
  group: "목장",
  leader: "목장 리더",
  member: "목원",
};

export const GROUP_LABEL_PRESETS: GroupLabelSet[] = [
  DEFAULT_GROUP_LABELS,
  { group: "구역", leader: "구역장", member: "구역원" },
  { group: "셀", leader: "셀리더", member: "셀원" },
  { group: "순", leader: "순장", member: "순원" },
  { group: "다락방", leader: "순장", member: "다락방원" },
  { group: "속", leader: "속장", member: "속회원" },
];

export const DEFAULT_SECONDARY_SERVICE_NAME = "오후예배";
export const LABEL_MAX_LENGTH = 12;

export type LabelSettings = Pick<
  ChurchSettings,
  "groupLabels" | "secondaryServiceName"
>;

function cleanLabel(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/\s+/g, " ").trim().slice(0, LABEL_MAX_LENGTH) || fallback;
}

export function getGroupLabels(settings: LabelSettings): GroupLabelSet {
  const raw = settings.groupLabels;
  return {
    group: cleanLabel(raw?.group, DEFAULT_GROUP_LABELS.group),
    leader: cleanLabel(raw?.leader, DEFAULT_GROUP_LABELS.leader),
    member: cleanLabel(raw?.member, DEFAULT_GROUP_LABELS.member),
  };
}

export function isSameGroupLabels(a: GroupLabelSet, b: GroupLabelSet): boolean {
  return a.group === b.group && a.leader === b.leader && a.member === b.member;
}

/** 보조 예배 이름 (기본 `오후예배`) */
export function getSecondaryServiceName(
  settings: Pick<ChurchSettings, "secondaryServiceName">
): string {
  return cleanLabel(settings.secondaryServiceName, DEFAULT_SECONDARY_SERVICE_NAME);
}

/** 보조 예배(오후예배) 사용 여부 — 설정이 없으면 사용 */
export function isSecondaryServiceEnabled(
  settings: Pick<ChurchSettings, "secondaryServiceEnabled">
): boolean {
  return settings.secondaryServiceEnabled !== false;
}

/** 보조 예배와 양육 과정 출석을 따로 기록하는지 — 설정이 없으면 통합 */
export function isProgramAttendanceSeparate(
  settings: Pick<ChurchSettings, "separateProgramAttendance">
): boolean {
  return settings.separateProgramAttendance === true;
}

/** 조사 짝: [받침 있을 때, 받침 없을 때] */
const JOSA_PAIRS: [string, string][] = [
  ["으로", "로"],
  ["이나", "나"],
  ["이라", "라"],
  ["을", "를"],
  ["이", "가"],
  ["은", "는"],
  ["과", "와"],
];

/** 마지막 글자의 받침: 0 = 없음 · 8 = ㄹ · 그 외 = 있음 (한글·숫자가 아니면 없음으로 봄) */
function finalConsonant(word: string): number {
  const last = word.replace(/[^0-9A-Za-z가-힣]+$/, "").slice(-1);
  if (/[가-힣]/.test(last)) return (last.charCodeAt(0) - 0xac00) % 28;
  if (/[178]/.test(last)) return 8; // 일·칠·팔
  if (/[036]/.test(last)) return 1; // 영·삼·육
  return 0;
}

/** 앞말의 받침에 맞춰 조사를 고름 — fixJosa("셀", "으로") → "로", fixJosa("구역", "를") → "을" */
export function fixJosa(word: string, josa: string): string {
  const pair = JOSA_PAIRS.find((p) => p.includes(josa));
  if (!pair) return josa;
  const final = finalConsonant(word);
  if (pair[0] === "으로") return final === 0 || final === 8 ? "로" : "으로";
  return final === 0 ? pair[1] : pair[0];
}

/** 화면 문구의 기본 호칭을 우리 교회 호칭으로 바꾸는 함수 */
export type LabelText = (text: string) => string;

const identity: LabelText = (text) => text;

const TOKEN_PATTERN =
  /(주일 )?(목장 리더|목장|목원|리더|오후예배|오후(?!\s*\d))(?:(으로|로|이나|나|이라|라|을|를|이|가|은|는|과|와)(?![가-힣]))?/g;

/**
 * 호칭 치환 함수 만들기. 화면에 적어 둔 문구(문자열 상수)에만 사용하고
 * 목장 이름·메모처럼 교회가 입력한 값에는 사용하지 않음.
 */
export function createLabelText(settings: LabelSettings): LabelText {
  const labels = getGroupLabels(settings);
  const service = getSecondaryServiceName(settings);
  const sameGroups = isSameGroupLabels(labels, DEFAULT_GROUP_LABELS);
  const sameService = service === DEFAULT_SECONDARY_SERVICE_NAME;
  if (sameGroups && sameService) return identity;

  // "목장 리더" → 배지처럼 짧게 쓰는 "리더". 그룹명을 뗄 수 없는 호칭(구역장·셀리더)은 그대로
  const leaderShort = labels.leader.startsWith(`${labels.group} `)
    ? labels.leader.slice(labels.group.length + 1)
    : labels.leader;
  const words: Record<string, string> = {
    목장: labels.group,
    "목장 리더": labels.leader,
    목원: labels.member,
    리더: leaderShort,
  };

  return (text) =>
    text.replace(TOKEN_PATTERN, (whole, sunday: string | undefined, token: string, josa?: string) => {
      const isService = token.startsWith("오후");
      if (isService ? sameService : sameGroups) return whole;
      const word = isService ? service : words[token];
      // "주일 오후예배" + 이름이 "주일 2부" → "주일 2부" (주일 두 번 쓰지 않음)
      const prefix = isService && word.startsWith("주일") ? "" : sunday ?? "";
      return `${prefix}${word}${josa ? fixJosa(word, josa) : ""}`;
    });
}
