import { formatPhoneDisplay } from "@/lib/phone-format";
import { DEFAULT_NEWCOMER_TEAM_NAME, isNewcomerTeamGroup } from "@/modules/groups/newcomer-team";
import type { CellGroup } from "@/modules/groups/types";
import { isClergyRole, parseRetiredRoleName, retiredRoleName } from "./roles";
import type {
  BaptismType,
  CalendarType,
  FamilyRelation,
  Gender,
  Member,
  MemberStatus,
} from "./types";

/**
 * 성도 CSV 일괄 등록 — 양식 만들기 · 읽기 · 검증
 *  - 화면(MemberCsvImportModal)과 저장(store.addMembersBulk) 사이의 순수 계산만 담당
 *  - 교회마다 부르는 소그룹 이름이 달라도 양식 칸 이름은 항상 `소속그룹`으로 고정
 */

export const MEMBER_CSV_HEADERS = [
  "이름",
  "성별",
  "연락처",
  "직분",
  "교적상태",
  "소속그룹",
  "사역팀",
  "생년월일",
  "양음력",
  "세례구분",
  "집주소",
  "이메일",
  "세대주이름",
  "세대주와의관계",
  "등록일",
] as const;

type CsvHeader = (typeof MEMBER_CSV_HEADERS)[number];

/** 양식에 들어 있는 예시 줄 표시 — 지우지 않고 올려도 등록되지 않음 */
const EXAMPLE_MARK = "(예시)";

/** 다른 프로그램에서 내려받은 파일도 읽을 수 있게 흔한 칸 이름을 함께 인정 */
const HEADER_ALIASES: Record<string, CsvHeader> = {
  성명: "이름",
  성도명: "이름",
  전화: "연락처",
  전화번호: "연락처",
  휴대폰: "연락처",
  휴대전화: "연락처",
  핸드폰: "연락처",
  직책: "직분",
  상태: "교적상태",
  목장: "소속그룹",
  소속목장: "소속그룹",
  구역: "소속그룹",
  소속구역: "소속그룹",
  셀: "소속그룹",
  순: "소속그룹",
  다락방: "소속그룹",
  속: "소속그룹",
  생일: "생년월일",
  "양/음력": "양음력",
  음양력: "양음력",
  세례: "세례구분",
  주소: "집주소",
  메일: "이메일",
  세대주: "세대주이름",
  세대주관계: "세대주와의관계",
  관계: "세대주와의관계",
  등록일자: "등록일",
};

const normalizeHeader = (h: string) =>
  h.replace(/^\uFEFF/, "").replace(/\s+/g, "").replace(/\(필수\)|\*/g, "");

const key = (v: string) => v.replace(/\s+/g, "").toLowerCase();
const phoneDigits = (v?: string) => (v ?? "").replace(/\D/g, "");

// ── 양식 다운로드 ──────────────────────────────────────────────

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

/** 표준 양식 (한글 엑셀에서 깨지지 않도록 UTF-8 BOM 포함 · 예시 2줄) */
export function buildMemberCsvTemplate(groupName: string, teamNames: string[]): string {
  const teams = teamNames.slice(0, 2).join("/") || "찬양팀/주방봉사";
  const rows: string[][] = [
    [...MEMBER_CSV_HEADERS],
    [
      `홍길동${EXAMPLE_MARK}`, "남", "010-1234-5678", "안수집사", "출석", groupName, teams,
      "1975-03-15", "양력", "세례", "서울특별시 종로구 예시로 1", "hong@example.com",
      `홍길동${EXAMPLE_MARK}`, "본인", "2015-01-04",
    ],
    [
      `김영희${EXAMPLE_MARK}`, "여", "010-2345-6789", "권사", "출석", groupName, "",
      "1978-08-20", "음력", "세례", "서울특별시 종로구 예시로 1", "",
      `홍길동${EXAMPLE_MARK}`, "배우자", "2015-01-04",
    ],
  ];
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ── 파일 읽기 ──────────────────────────────────────────────────

/** UTF-8로 읽고, 엑셀 `CSV(쉼표로 분리)`처럼 한글 완성형이면 자동으로 다시 읽기 */
export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("euc-kr").decode(buffer);
  }
}

/** 따옴표 안의 쉼표·줄바꿈까지 처리하는 CSV 분리 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = !firstLine.includes(",")
    ? firstLine.includes("\t")
      ? "\t"
      : firstLine.includes(";")
      ? ";"
      : ","
    : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

// ── 값 정리 ────────────────────────────────────────────────────

const STATUS_ALIASES: Record<string, MemberStatus> = {
  출석: "출석",
  활동: "출석",
  재적: "출석",
  새가족: "새가족",
  장결자: "장결자",
  장결: "장결자",
  장기결석: "장결자",
  "해외·기타": "해외·기타",
  "해외/기타": "해외·기타",
  해외기타: "해외·기타",
  해외: "해외·기타",
  기타: "해외·기타",
  소천: "소천",
  "이명/휴적": "이명/휴적",
  "이명·휴적": "이명/휴적",
  이명: "이명/휴적",
  휴적: "이명/휴적",
  미정착: "미정착(방문종료)",
  "미정착(방문종료)": "미정착(방문종료)",
};

const BAPTISM_ALIASES: Record<string, BaptismType> = {
  미세례: "미세례",
  없음: "미세례",
  유아세례: "유아세례",
  입교: "입교",
  세례: "세례",
  세례교인: "세례",
  침례: "세례",
};

const RELATION_ALIASES: Record<string, FamilyRelation | "본인"> = {
  본인: "본인",
  세대주: "본인",
  배우자: "배우자",
  남편: "배우자",
  아내: "배우자",
  처: "배우자",
  자녀: "자녀",
  자: "자녀",
  아들: "자녀",
  딸: "자녀",
  장남: "자녀",
  차남: "자녀",
  장녀: "자녀",
  차녀: "자녀",
  부친: "부친",
  부: "부친",
  아버지: "부친",
  모친: "모친",
  모: "모친",
  어머니: "모친",
  "형제/자매": "형제/자매",
  형제: "형제/자매",
  자매: "형제/자매",
  "조부/조모": "조부/조모",
  조부: "조부/조모",
  조모: "조부/조모",
  할아버지: "조부/조모",
  할머니: "조부/조모",
  기타: "기타",
};

function parseGender(raw: string): Gender | null {
  const v = key(raw);
  if (["남", "남자", "남성", "m", "male"].includes(v)) return "남";
  if (["여", "여자", "여성", "f", "female"].includes(v)) return "여";
  return null;
}

/** `1975-03-15` · `1975.3.15` · `1975/3/15` · `19750315` · `1975년 3월 15일` → YYYY-MM-DD */
export function parseCsvDate(raw: string): string | null {
  const v = raw.trim();
  const m =
    /^(\d{4})(\d{2})(\d{2})$/.exec(v) ??
    /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/.exec(v);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // 음력 생일(2월 30일 등)도 있을 수 있어 월·일 범위만 확인
  if (y < 1850 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** 엑셀이 지운 앞자리 0 복원 + 하이픈 정리 */
function parsePhone(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const digits = phoneDigits(v);
  const restored = /^1[016789]\d{7,8}$/.test(digits) ? `0${digits}` : digits;
  const onlyPhoneChars = /^[\d\s().+-]+$/.test(v);
  return onlyPhoneChars && restored ? formatPhoneDisplay(restored) : v;
}

// ── 검증 ───────────────────────────────────────────────────────

/** 저장할 성도 한 명 (가족 연결은 저장 시 세대주와 양방향으로 맺음) */
export interface MemberBulkInput {
  member: Member;
  /** 세대주 성도 ID (같은 파일의 새 성도 또는 기존 성도) */
  headId?: string;
  /** 세대주 기준 관계 (예: 세대주의 `배우자`) */
  relation?: FamilyRelation;
}

export type MemberCsvRowState = "ready" | "duplicate" | "invalid" | "example";

export interface MemberCsvRow {
  /** 엑셀에서 보이는 줄 번호 (제목 줄 = 1) */
  line: number;
  state: MemberCsvRowState;
  /** 등록을 막지 않는 안내 */
  notes: string[];
  /** 건너뛰는 이유 */
  reason?: string;
  groupLabel: string;
  headLabel: string;
  member: Member;
  headName: string;
  relation: FamilyRelation | "본인" | null;
}

export interface MemberCsvResult {
  rows: MemberCsvRow[];
  /** 앱에 없는 그룹명 → 인원 */
  unknownGroups: { name: string; count: number }[];
  unknownTeams: { name: string; count: number }[];
  unknownRoles: { name: string; count: number }[];
  ignoredHeaders: string[];
}

interface ValidateContext {
  members: Member[];
  cellGroups: CellGroup[];
  ministryTeams: { id: string; name: string }[];
  roleNames: string[];
  settings: Parameters<typeof isClergyRole>[1];
  /** 미배정 표기 */
  unassignedLabel: string;
  today: string;
}

export function validateMemberCsv(
  text: string,
  ctx: ValidateContext
): { ok: true; result: MemberCsvResult } | { ok: false; error: string } {
  const table = parseCsv(text);
  const headerIndex = table.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (headerIndex < 0) return { ok: false, error: "파일에 내용이 없습니다." };

  const columns = new Map<CsvHeader, number>();
  const ignoredHeaders: string[] = [];
  table[headerIndex].forEach((raw, idx) => {
    const h = normalizeHeader(raw);
    if (!h) return;
    const known =
      MEMBER_CSV_HEADERS.find((name) => name === h) ?? HEADER_ALIASES[h] ?? undefined;
    if (known && !columns.has(known)) columns.set(known, idx);
    else ignoredHeaders.push(raw.trim());
  });
  if (!columns.has("이름")) {
    return {
      ok: false,
      error:
        "첫 줄에서 '이름' 칸을 찾지 못했습니다. 표준 양식을 내려받아 첫 줄(제목 줄)은 그대로 두고 아래에 입력해 주세요.",
    };
  }

  const count = (map: Map<string, number>, name: string) =>
    map.set(name, (map.get(name) ?? 0) + 1);
  const unknownGroups = new Map<string, number>();
  const unknownTeams = new Map<string, number>();
  const unknownRoles = new Map<string, number>();

  const groupByKey = new Map(ctx.cellGroups.map((g) => [key(g.name), g] as const));
  // 새가족 전용 그룹 이름을 바꾼 교회도 기본 이름(새가족팀)으로 적힌 파일을 읽을 수 있게
  const newcomerTeam = ctx.cellGroups.find((g) => isNewcomerTeamGroup(g));
  const defaultNewcomerKey = key(DEFAULT_NEWCOMER_TEAM_NAME);
  if (newcomerTeam && !groupByKey.has(defaultNewcomerKey)) {
    groupByKey.set(defaultNewcomerKey, newcomerTeam);
  }
  const teamByKey = new Map(ctx.ministryTeams.map((t) => [key(t.name), t] as const));
  const roleNames = new Set(ctx.roleNames);

  const existingByName = new Map<string, Member[]>();
  for (const m of ctx.members) {
    const k = key(m.name);
    existingByName.set(k, [...(existingByName.get(k) ?? []), m]);
  }
  const seenInFile = new Map<string, number>();
  const idBase = `m-${Date.now()}`;
  const rows: MemberCsvRow[] = [];

  table.slice(headerIndex + 1).forEach((cells, i) => {
    if (cells.every((c) => c.trim() === "")) return;
    const get = (h: CsvHeader) => {
      const idx = columns.get(h);
      return idx === undefined ? "" : (cells[idx] ?? "").replace(/\s+/g, " ").trim();
    };
    const notes: string[] = [];
    const name = get("이름");
    const isExample = name.includes(EXAMPLE_MARK);
    const active = Boolean(name) && !isExample;

    const gender = parseGender(get("성별"));
    const relationRaw = get("세대주와의관계");
    const relation = relationRaw ? RELATION_ALIASES[key(relationRaw)] ?? null : null;
    if (relationRaw && !relation) notes.push(`관계 '${relationRaw}'을(를) 알 수 없어 연결 안 함`);
    if (!gender) {
      notes.push(get("성별") ? `성별 '${get("성별")}' 확인 필요 (남으로 등록)` : "성별 빈칸 (남으로 등록)");
    }

    const phone = parsePhone(get("연락처"));

    const roleRaw = get("직분") || "성도";
    // '은퇴장로'처럼 적힌 직분: 목록에 따로 없으면 직분 '장로' + 은퇴 표시로 등록
    const retiredFrom = roleNames.has(roleRaw) ? null : parseRetiredRoleName(roleRaw, roleNames);
    const role = retiredFrom ?? roleRaw;
    if (active && !roleNames.has(role)) count(unknownRoles, role);
    if (retiredFrom) notes.push(`직분 '${role}' · 은퇴 표시로 등록 (${retiredRoleName(role)})`);

    const statusRaw = get("교적상태");
    const status = statusRaw ? STATUS_ALIASES[key(statusRaw)] : "출석";
    if (!status) notes.push(`교적상태 '${statusRaw}'을(를) 알 수 없어 '출석'으로 등록`);

    const groupRaw = get("소속그룹");
    const group = groupRaw ? groupByKey.get(key(groupRaw)) : undefined;
    const finalStatus: MemberStatus = status ?? "출석";
    const clergy = isClergyRole(role, ctx.settings);
    if (groupRaw && !group) {
      notes.push(`'${groupRaw}' 미등록 (${ctx.unassignedLabel}으로 등록)`);
      if (active) count(unknownGroups, groupRaw);
    } else if (group && clergy) {
      notes.push(`교역자 직분은 '목회자'로 따로 표시`);
    } else if (group && finalStatus === "새가족") {
      notes.push("새가족은 정착할 때까지 새가족으로 따로 표시");
    }

    const teamIds: string[] = [];
    for (const t of get("사역팀").split("/").map((s) => s.trim()).filter(Boolean)) {
      const team = teamByKey.get(key(t));
      if (team) {
        if (!teamIds.includes(team.id)) teamIds.push(team.id);
      } else {
        notes.push(`사역팀 '${t}' 미등록 (제외)`);
        if (active) count(unknownTeams, t);
      }
    }

    const readDate = (h: "생년월일" | "등록일") => {
      const raw = get(h);
      if (!raw) return "";
      const parsed = parseCsvDate(raw);
      if (!parsed) notes.push(`${h} '${raw}' 형식 확인 필요 (빈칸으로 등록)`);
      return parsed ?? "";
    };
    const birthDate = readDate("생년월일");
    const registeredDate = readDate("등록일");
    const calendar: CalendarType = /음/.test(get("양음력")) ? "음력" : "양력";

    const baptismRaw = get("세례구분");
    const baptism = baptismRaw ? BAPTISM_ALIASES[key(baptismRaw)] : "미세례";
    if (!baptism) notes.push(`세례구분 '${baptismRaw}'을(를) 알 수 없어 '미세례'로 등록`);

    const headName = get("세대주이름");
    const groupId = group && !clergy ? group.id : "";

    const member: Member = {
      id: `${idBase}-${i + 1}`,
      name,
      gender: gender ?? "남",
      phone,
      role,
      isRetired: retiredFrom ? true : undefined,
      registeredDate,
      status: finalStatus,
      cellGroupId: groupId,
      previousGroupId: finalStatus === "장결자" ? groupId : undefined,
      ministryTeamIds: teamIds,
      birthDate: birthDate || undefined,
      birthCalendar: calendar,
      email: get("이메일") || undefined,
      address: get("집주소") || undefined,
      baptismType: baptism ?? "미세례",
      familyLinks: [],
      manualTrainings: [],
      household: `${headName || name} 가정`,
      pastoralNote: "",
      pastoralNoteUpdatedAt: ctx.today,
    };

    const line = headerIndex + 2 + i;
    let state: MemberCsvRowState = "ready";
    let reason: string | undefined;
    if (isExample) {
      state = "example";
      reason = "양식 예시 줄";
    } else if (!name) {
      state = "invalid";
      reason = "이름이 비어 있음";
    } else {
      const digits = phoneDigits(phone);
      const same = existingByName.get(key(name)) ?? [];
      const fileKey = `${key(name)}|${digits}`;
      const firstLine = seenInFile.get(fileKey);
      if (same.some((m) => phoneDigits(m.phone) === digits)) {
        state = "duplicate";
        reason = digits
          ? "이미 교적에 있음 (이름·연락처 같음)"
          : "이미 교적에 있음 (이름 같음 · 연락처 둘 다 없음)";
      } else if (firstLine !== undefined) {
        state = "duplicate";
        reason = `파일 안에서 ${firstLine}번째 줄과 이름·연락처가 같음`;
      } else {
        seenInFile.set(fileKey, line);
        if (same.length > 0) notes.push("교적에 같은 이름이 있음 (연락처 다름 · 동명이인 확인)");
      }
    }

    rows.push({
      line,
      state,
      notes,
      reason,
      groupLabel: group && !clergy ? group.name : clergy ? "목회자" : ctx.unassignedLabel,
      headLabel: headName
        ? relation && relation !== "본인"
          ? `${headName}의 ${relation}`
          : headName
        : "",
      member,
      headName,
      relation,
    });
  });

  if (rows.length === 0) {
    return { ok: false, error: "제목 줄 아래에 입력된 성도가 없습니다." };
  }
  const list = (map: Map<string, number>) =>
    Array.from(map, ([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count);
  return {
    ok: true,
    result: {
      rows,
      unknownGroups: list(unknownGroups),
      unknownTeams: list(unknownTeams),
      unknownRoles: list(unknownRoles),
      ignoredHeaders,
    },
  };
}

/**
 * 등록할 줄 → 저장용 목록 (세대주 이름을 실제 성도와 연결)
 *  - 같은 파일의 세대주 → 기존 교적 성도 순으로 찾고, 같은 이름이 여럿이면 잘못 잇지 않도록 연결하지 않음
 *  - 건너뛴 중복 줄의 세대주는 이미 교적에 있는 그 성도로 연결
 */
export function buildBulkInputs(
  rows: MemberCsvRow[],
  members: Member[]
): { inputs: MemberBulkInput[]; unlinked: string[] } {
  const unlinked: string[] = [];
  const inputs = rows.map((row): MemberBulkInput => {
    const { headName, relation } = row;
    if (!headName || key(headName) === key(row.member.name)) return { member: row.member };
    const inFile = rows.filter((r) => r !== row && key(r.member.name) === key(headName));
    const asHead = inFile.filter(
      (r) => r.relation === "본인" || !r.headName || key(r.headName) === key(r.member.name)
    );
    const fileCandidates = asHead.length > 0 ? asHead : inFile;
    const candidates =
      fileCandidates.length > 0
        ? fileCandidates.map((r) => r.member)
        : members.filter((m) => key(m.name) === key(headName));
    if (candidates.length !== 1) {
      unlinked.push(
        `${row.member.name} (세대주 ${headName} ${candidates.length === 0 ? "찾지 못함" : "동명이인"})`
      );
      return { member: row.member };
    }
    const head = candidates[0];
    const member = { ...row.member, household: head.household || row.member.household };
    return relation && relation !== "본인"
      ? { member, headId: head.id, relation }
      : { member };
  });
  return { inputs, unlinked };
}
