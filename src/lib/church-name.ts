/**
 * 로그인 전 화면 · 브라우저 탭에 표시할 교회 이름
 *  - 환경변수 NEXT_PUBLIC_CHURCH_NAME 이 있으면 그 이름, 없으면 범용 이름
 *  - 로그인 후에는 [교회 설정]에 저장된 교회 이름(settings.shortName)이 우선합니다.
 *
 * 프로그램 이름(반석위)은 교회 이름이 아직 없을 때의 탭 제목 · 매니페스트,
 * 로그인 화면 맨 아래 한 줄, [프로그램·버전 정보] 창에만 씁니다.
 * 앱 헤더 · 사이드바 · 기본 교회 이름 · 인쇄물 · 영수증에는 넣지 않습니다.
 */
export const PROGRAM_NAME = "반석위 (BanseokWi)";
export const PROGRAM_SUBTITLE = "교회 교적 · 재정 관리 시스템";

/** 로그인 화면 제목 (교회 이름이 없을 때) */
export const DEFAULT_APP_NAME = "교회 교적·재정 관리";

/** 교회 이름이 없을 때의 브라우저 탭 제목 */
export const DEFAULT_TAB_TITLE = `${PROGRAM_NAME} · 교회 교적·재정 관리`;

export const PUBLIC_CHURCH_NAME = process.env.NEXT_PUBLIC_CHURCH_NAME?.trim() ?? "";

/** 브라우저 탭 제목 (교회 이름이 없으면 프로그램 이름) */
export function buildAppTitle(churchName?: string): string {
  const name = churchName?.trim();
  return name ? `${name} · 목회 및 교적 관리` : DEFAULT_TAB_TITLE;
}
