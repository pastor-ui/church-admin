/**
 * 로그인 전 화면 · 브라우저 탭에 표시할 교회 이름
 *  - 환경변수 NEXT_PUBLIC_CHURCH_NAME 이 있으면 그 이름, 없으면 '교회 교적·재정 관리'
 *  - 로그인 후에는 [교회 설정]에 저장된 교회 이름(settings.shortName)이 우선합니다.
 */
export const DEFAULT_APP_NAME = "교회 교적·재정 관리";

export const PUBLIC_CHURCH_NAME = process.env.NEXT_PUBLIC_CHURCH_NAME?.trim() ?? "";

/** 브라우저 탭 제목 (교회 이름이 없으면 범용 이름) */
export function buildAppTitle(churchName?: string): string {
  const name = churchName?.trim();
  return name ? `${name} · 목회 및 교적 관리` : DEFAULT_APP_NAME;
}
