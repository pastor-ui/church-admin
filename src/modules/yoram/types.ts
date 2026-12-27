/**
 * 모바일 요람 앱(church-yoram) 연동용 타입 · 기본값 · 보조 함수
 *  - 공개 배포판이므로 특정 교회명·전화번호·계좌번호·유튜브 URL을 하드코딩하지 않습니다.
 */

export type YoramYoutubeLayout = "auto" | "row" | "grid2";
export type YoramBulletinSource = "google_drive" | "direct_upload";
export type YoramBulletinSplitMode = "single" | "split2" | "fold3_booklet";
export type YoramBulletinCoverSheet = 1 | 2;
export type YoramCardSection = "hero" | "primary" | "media" | "secondary" | "footer";

export interface YoramTemplatePageAdjust {
  /** 가로 이동 (%) : -10.0 ~ +10.0 */
  x: number;
  /** 세로 이동 (%) : -10.0 ~ +10.0 */
  y: number;
  /** 가로 크기 (%) : 85.0 ~ 115.0 */
  scaleX: number;
  /** 세로 크기 (%) : 85.0 ~ 115.0 */
  scaleY: number;
}

export interface YoramTemplateOverlay {
  enabled: boolean;
  page1ImageUrl: string;
  page2ImageUrl: string;
  page1Adjust: YoramTemplatePageAdjust;
  page2Adjust: YoramTemplatePageAdjust;
}

export interface YoramBulletinSplitConfig {
  splitMode: YoramBulletinSplitMode;
  coverSheet: YoramBulletinCoverSheet;
  templateOverlay: YoramTemplateOverlay;
}
export type YoramCardVisibility = "public" | "member" | "leader";
export type YoramPrayerTarget = "pastor_only" | "pastor_and_leader";
export type YoramProfileRequestStatus = "pending" | "approved" | "rejected";

export interface YoramYoutubeChannel {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  icon: string;
  enabled: boolean;
  sort_order: number;
}

export interface YoramSettings {
  id: number;
  enabled: boolean;
  notice_banner_enabled: boolean;
  notice_banner_text: string;
  youtube_layout: YoramYoutubeLayout;
  youtube_channels: YoramYoutubeChannel[];
  bulletin_source: YoramBulletinSource;
  bulletin_drive_folder_id: string;
  bulletin_drive_api_key: string;
  /** 기존 DB 호환 boolean 컬럼 (splitMode === 'split2' 여부) */
  bulletin_split_spread: boolean;
  /** 상세 분할 방식 (yoram_cards 'bulletin' 메타와 동기화 · 무중단 호환) */
  bulletin_split_mode: YoramBulletinSplitMode;
  /** 3면 접지 분할(책자순) 시 표지(1면)가 있는 겉지 위치 (1: 첫째 장 우측, 2: 둘째 장 우측) */
  bulletin_cover_sheet: YoramBulletinCoverSheet;
  /** 인쇄용지 주보 기본 바탕 이미지 자동 합성 설정 (yoram_cards 'bulletin' 메타와 동기화) */
  bulletin_template_overlay: YoramTemplateOverlay;
  bulletin_keep_weeks: number;
  bible_reading_url_template: string;
  bible_audio_url: string;
  bible_plan_enabled: boolean;
  bible_plan_year: number;
  homepage_url: string;
  offering_bank_name: string;
  offering_account_number: string;
  offering_account_holder: string;
  offering_note: string;
  updated_at?: string;
}

export interface YoramCard {
  id: string;
  card_key: string;
  title: string;
  subtitle: string;
  icon: string;
  section: YoramCardSection;
  visibility: YoramCardVisibility;
  link_url: string;
  enabled: boolean;
  sort_order: number;
  updated_at?: string;
}

export interface YoramBulletin {
  id: string;
  bulletin_date: string; // YYYY-MM-DD
  title: string;
  page_urls: string[];
  created_at: string;
}

export interface YoramPrayerRequest {
  id: string;
  member_id: string;
  member_name: string;
  group_id: string | null;
  target: YoramPrayerTarget;
  content: string;
  is_read_by_pastor: boolean;
  is_read_by_leader: boolean;
  created_at: string;
}

export interface YoramProfileRequest {
  id: string;
  member_id: string;
  member_name: string;
  requested_phone: string | null;
  requested_photo_url: string | null;
  note: string;
  status: YoramProfileRequestStatus;
  reviewed_at: string | null;
  created_at: string;
}

/** 공동체성경읽기(개역개정) — 휴대폰 화면에 맞고, 같은 쪽에서 본문과 드라마바이블 음성을 함께 제공 */
export const DEFAULT_BIBLE_READING_URL_TEMPLATE =
  "https://prs.app/ko/bible/{book}.{chap}.nkrv";

export const DEFAULT_BIBLE_AUDIO_URL = "https://prs.app/ko/bible/{book}.{chap}.nkrv";

/** 예전 기본값 — 없는 유튜브 주소라, 저장되어 있으면 새 기본값으로 바꿔 읽음 */
export const LEGACY_BIBLE_AUDIO_URL = "https://www.youtube.com/@dramabible";

export const BULLETIN_KEEP_WEEK_OPTIONS = [4, 5, 8, 12] as const;

export const DEFAULT_TEMPLATE_PAGE_ADJUST: YoramTemplatePageAdjust = {
  x: 0,
  y: 0,
  scaleX: 100,
  scaleY: 100,
};

export const DEFAULT_TEMPLATE_OVERLAY: YoramTemplateOverlay = {
  enabled: false,
  page1ImageUrl: "",
  page2ImageUrl: "",
  page1Adjust: { ...DEFAULT_TEMPLATE_PAGE_ADJUST },
  page2Adjust: { ...DEFAULT_TEMPLATE_PAGE_ADJUST },
};

export const DEFAULT_YORAM_SETTINGS: YoramSettings = {
  id: 1,
  enabled: true,
  notice_banner_enabled: false,
  notice_banner_text: "",
  youtube_layout: "auto",
  youtube_channels: [],
  bulletin_source: "google_drive",
  bulletin_drive_folder_id: "",
  bulletin_drive_api_key: "",
  bulletin_split_spread: false,
  bulletin_split_mode: "single",
  bulletin_cover_sheet: 1,
  bulletin_template_overlay: {
    ...DEFAULT_TEMPLATE_OVERLAY,
    page1Adjust: { ...DEFAULT_TEMPLATE_PAGE_ADJUST },
    page2Adjust: { ...DEFAULT_TEMPLATE_PAGE_ADJUST },
  },
  bulletin_keep_weeks: 5,
  bible_reading_url_template: DEFAULT_BIBLE_READING_URL_TEMPLATE,
  bible_audio_url: DEFAULT_BIBLE_AUDIO_URL,
  bible_plan_enabled: true,
  bible_plan_year: 2027,
  homepage_url: "",
  offering_bank_name: "",
  offering_account_number: "",
  offering_account_holder: "",
  offering_note: "",
};

/** 기본 내장 카드 키 (삭제 대신 표시 OFF 권장) */
export const BUILTIN_YORAM_CARD_KEYS = new Set([
  "verse_card",
  "directory",
  "bible_check",
  "youtube",
  "bulletin",
  "prayer",
  "birthdays",
  "group_care",
  "homepage",
  "offering",
]);

export const DEFAULT_YORAM_CARDS: YoramCard[] = [
  {
    id: "seed-verse_card",
    card_key: "verse_card",
    title: "올 한해의 말씀",
    subtitle: "올해의 표어와 말씀 묵상",
    icon: "book-open",
    section: "hero",
    visibility: "public",
    link_url: "",
    enabled: true,
    sort_order: 10,
  },
  {
    id: "seed-directory",
    card_key: "directory",
    title: "교인 요람",
    subtitle: "성도 연락처와 소속 확인",
    icon: "users",
    section: "primary",
    visibility: "member",
    link_url: "",
    enabled: true,
    sort_order: 20,
  },
  {
    id: "seed-bible_check",
    card_key: "bible_check",
    title: "성경읽기 체크",
    subtitle: "매일 말씀 읽기와 1독 진도",
    icon: "book-check",
    section: "primary",
    visibility: "member",
    link_url: "",
    enabled: true,
    sort_order: 30,
  },
  {
    id: "seed-youtube",
    card_key: "youtube",
    title: "유튜브 채널",
    subtitle: "예배 실황과 설교 다시보기",
    icon: "youtube",
    section: "media",
    visibility: "public",
    link_url: "",
    enabled: true,
    sort_order: 40,
  },
  {
    id: "seed-bulletin",
    card_key: "bulletin",
    title: "이번주 주보",
    subtitle: "주일 예배 순서와 교회 소식",
    icon: "file-text",
    section: "media",
    visibility: "public",
    link_url: '{"splitMode":"single","coverSheet":1}',
    enabled: true,
    sort_order: 50,
  },
  {
    id: "seed-prayer",
    card_key: "prayer",
    title: "실시간 기도요청",
    subtitle: "목사님과 리더에게 기도 부탁",
    icon: "heart-handshake",
    section: "secondary",
    visibility: "member",
    link_url: "",
    enabled: true,
    sort_order: 60,
  },
  {
    id: "seed-birthdays",
    card_key: "birthdays",
    title: "이번 달 생일 성도",
    subtitle: "함께 축하하고 축복해요",
    icon: "cake",
    section: "secondary",
    visibility: "member",
    link_url: "",
    enabled: true,
    sort_order: 70,
  },
  {
    id: "seed-group_care",
    card_key: "group_care",
    title: "목장 돌봄·출석체크",
    subtitle: "리더 전용 출석·돌봄 관리",
    icon: "clipboard-check",
    section: "secondary",
    visibility: "leader",
    link_url: "",
    enabled: true,
    sort_order: 80,
  },
  {
    id: "seed-homepage",
    card_key: "homepage",
    title: "홈페이지",
    subtitle: "교회 공식 홈페이지 바로가기",
    icon: "globe",
    section: "footer",
    visibility: "public",
    link_url: "",
    enabled: true,
    sort_order: 90,
  },
  {
    id: "seed-offering",
    card_key: "offering",
    title: "헌금 계좌",
    subtitle: "온라인 헌금 계좌 안내",
    icon: "landmark",
    section: "footer",
    visibility: "public",
    link_url: "",
    enabled: true,
    sort_order: 100,
  },
];

export const YORAM_SECTION_LABELS: Record<YoramCardSection, string> = {
  hero: "상단 배너",
  primary: "핵심 메뉴",
  media: "미디어 · 주보",
  secondary: "돌봄 · 교제",
  footer: "하단 바로가기",
};

export const YORAM_VISIBILITY_LABELS: Record<YoramCardVisibility, string> = {
  public: "전체 공개",
  member: "교인 인증",
  leader: "리더 전용",
};

/** 이메일 형태(`@` 포함) 오입력 여부 판별 (크롬 자동완성 등 방어용) */
export function isEmailLikeInput(raw: string): boolean {
  return raw.trim().includes("@");
}

/**
 * 구글 드라이브 공유 링크 또는 폴더 ID 문자열에서 순수 폴더 ID만 추출합니다.
 *  - 예: https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing → 1AbCdEfGhIjKlMnOp
 *  - 예: https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOp → 1AbCdEfGhIjKlMnOp
 *  - 예: 1AbCdEfGhIjKlMnOp → 그대로 반환
 *  - `@`가 포함된 이메일 형태 문자열은 폴더 ID로 추출하지 않고 빈 문자열을 반환합니다.
 */
export function extractGoogleDriveFolderId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (isEmailLikeInput(trimmed)) return "";
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParamMatch?.[1]) return idParamMatch[1];
  return trimmed;
}

/** 날짜 문자열(ISO)을 한국식 짧은 표시(`12.22 14:30`)로 변환 */
export function formatYoramDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}.${dd} ${hh}:${mi}`;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
}

export function normalizeTemplatePageAdjust(
  raw: unknown
): YoramTemplatePageAdjust {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<YoramTemplatePageAdjust>;
  return {
    x: clampNumber(obj.x, -10, 10, 0),
    y: clampNumber(obj.y, -10, 10, 0),
    scaleX: clampNumber(obj.scaleX, 85, 115, 100),
    scaleY: clampNumber(obj.scaleY, 85, 115, 100),
  };
}

export function normalizeTemplateOverlay(raw: unknown): YoramTemplateOverlay {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<YoramTemplateOverlay>;
  return {
    enabled: obj.enabled === true,
    page1ImageUrl: typeof obj.page1ImageUrl === "string" ? obj.page1ImageUrl.trim() : "",
    page2ImageUrl: typeof obj.page2ImageUrl === "string" ? obj.page2ImageUrl.trim() : "",
    page1Adjust: normalizeTemplatePageAdjust(obj.page1Adjust),
    page2Adjust: normalizeTemplatePageAdjust(obj.page2Adjust),
  };
}

/**
 * 주보 상세 분할·바탕 합성 설정(splitMode · coverSheet · templateOverlay)을
 * yoram_cards('bulletin') 메타(link_url JSON)에서 파싱합니다.
 *  - 기존 Supabase에 별도 SQL 마이그레이션 없이 즉시 동작하며, 값이 없으면 bulletin_split_spread 로 폴백합니다.
 */
export function parseBulletinSplitConfig(
  bulletinCard: Pick<YoramCard, "link_url"> | null | undefined,
  legacySplitSpread: boolean
): YoramBulletinSplitConfig {
  const raw = (bulletinCard?.link_url ?? "").trim();
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as Partial<YoramBulletinSplitConfig>;
      const splitMode: YoramBulletinSplitMode =
        parsed.splitMode === "single" ||
        parsed.splitMode === "split2" ||
        parsed.splitMode === "fold3_booklet"
          ? parsed.splitMode
          : legacySplitSpread
          ? "split2"
          : "single";
      const coverSheet: YoramBulletinCoverSheet =
        parsed.coverSheet === 2 ? 2 : 1;
      const templateOverlay = normalizeTemplateOverlay(parsed.templateOverlay);
      return { splitMode, coverSheet, templateOverlay };
    } catch {
      // ignore invalid json and fallback
    }
  }
  return {
    splitMode: legacySplitSpread ? "split2" : "single",
    coverSheet: 1,
    templateOverlay: normalizeTemplateOverlay(null),
  };
}

export function serializeBulletinSplitConfig(
  config: YoramBulletinSplitConfig
): string {
  return JSON.stringify({
    splitMode: config.splitMode,
    coverSheet: config.coverSheet === 2 ? 2 : 1,
    templateOverlay: normalizeTemplateOverlay(config.templateOverlay),
  });
}

/** 요람에 남아 있는 본인 인증 한 건 (휴대폰 한 대, 같은 휴대폰도 여는 앱이 다르면 따로) */
export interface YoramMemberSession {
  member_id: string;
  created_at: string;
  last_used_at: string;
}

/** 한 해에 구약 · 신약을 다 읽은 성도. 다 읽지 않은 쪽은 null, 읽었으면 마지막 장을 읽은 때 */
export interface YoramBibleFinisher {
  member_id: string;
  ot_done_at: string | null;
  nt_done_at: string | null;
}

/** 한 해에 읽은 장 수와 마지막으로 체크한 때 (한 장이라도 체크한 성도만) */
export interface YoramBibleProgress {
  member_id: string;
  ot_count: number;
  nt_count: number;
  last_checked_at: string;
}
