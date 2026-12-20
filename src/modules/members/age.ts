import type { Member } from "./types";

/** YYYY-MM-DD 문자열 → [연, 월, 일] (형식이 아니면 null) */
function parseISODate(value: string | undefined): [number, number, number] | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!y || !mo || !d) return null;
  return [y, mo, d];
}

/** 기준일 기준 만 나이 (생일이 지나지 않았으면 1살 뺌) */
export function calcManAge(birthDate: string | undefined, onDate?: string): number | null {
  const birth = parseISODate(birthDate);
  if (!birth) return null;
  let ref: [number, number, number] | null = onDate ? parseISODate(onDate) : null;
  if (!ref) {
    const now = new Date();
    ref = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  }
  let age = ref[0] - birth[0];
  if (ref[1] < birth[1] || (ref[1] === birth[1] && ref[2] < birth[2])) age -= 1;
  if (age < 0 || age > 130) return null;
  return age;
}

/**
 * 화면 표시용 나이 라벨
 *  - 일반: `84세` (만 나이)
 *  - 소천: 소천일이 있으면 `향년 84세`, 없으면 표시 안 함 (해가 바뀌어도 늘어나지 않게)
 */
export function getMemberAgeLabel(
  member: Pick<Member, "birthDate" | "status" | "deceasedDate">
): string | null {
  if (member.status === "소천") {
    if (!member.deceasedDate) return null;
    const age = calcManAge(member.birthDate, member.deceasedDate);
    return age === null ? null : `향년 ${age}세`;
  }
  const age = calcManAge(member.birthDate);
  return age === null ? null : `${age}세`;
}

/** 출생연도만 있는 안 다니는 가족의 나이 (올해 - 출생연도, 생일 미상) */
export function ageFromBirthYear(birthYear: number | undefined): number | null {
  if (!birthYear) return null;
  const age = new Date().getFullYear() - birthYear;
  return age >= 0 && age <= 130 ? age : null;
}
