/** 배포용 저장소 main 의 package.json (누구나 볼 수 있는 파일. 버전 번호만 읽습니다) */
const LATEST_URL =
  "https://raw.githubusercontent.com/pastor-ui/church-admin/main/package.json";

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

/** a 가 b 보다 새 버전인지 (2026.12.24 < 2026.12.24-2 < 2026.12.30 < 2027.1.3) */
export function isNewerVersion(a: string, b: string): boolean {
  const x = a.split(/[.-]/).map(Number);
  const y = b.split(/[.-]/).map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

/** 지금 배포된 가장 새 버전. 인터넷이 없거나 읽지 못하면 null (교회 자료나 주소는 보내지 않음) */
export async function fetchLatestVersion(): Promise<string | null> {
  try {
    const res = await fetch(LATEST_URL, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const { version } = (await res.json()) as { version?: unknown };
    return typeof version === "string" && /^\d{4}\.\d{1,2}\.\d{1,2}(-\d+)?$/.test(version)
      ? version
      : null;
  } catch {
    return null;
  }
}
