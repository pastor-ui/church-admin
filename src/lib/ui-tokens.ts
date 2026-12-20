/**
 * 전 페이지 단일 공통 규격 UI 토큰 (44px / 인라인 표 헤더 40px)
 * - globals.css의 커스텀 --spacing(0.27rem)과 무관하게 정확한 44px / 40px 고정 높이를 보장
 */

/** 1. 주간·기간 날짜 선택 버튼 (DateBadgePicker / 주간 이동 바 / 연·월 select) */
export const UI_DATE_PICKER_BASE =
  "h-[44px] px-4 text-[16px] font-bold whitespace-nowrap tabular-nums rounded-xl border inline-flex items-center transition-colors";
export const UI_DATE_PICKER_FIXED_MIN_W = "min-w-[274px]";
export const UI_DATE_PICKER_ICON = "w-[18px] h-[18px] shrink-0";
export const UI_DATE_RECENT_BADGE =
  "text-[12px] font-semibold px-2 py-0.5 rounded-full bg-teal-700 text-white whitespace-nowrap leading-none shrink-0";

/** 2. 최근 주일 단축 버튼 (12.13, 12.06, 11.29, 11.22) 및 기간 탭 (주간|월간|분기|반기|연간) */
export const UI_DATE_SHORTCUT_BTN =
  "h-[44px] px-3.5 text-[15px] font-semibold whitespace-nowrap tabular-nums rounded-xl inline-flex items-center justify-center transition-all shrink-0";

/** 2-1. 재정 관리(수입·지출 입력) 상단 바 전용 컴팩트 최근 주일 버튼 — 날짜 버튼·도구 버튼과 한 줄에 들어가도록 */
export const UI_DATE_SHORTCUT_BTN_COMPACT =
  "h-[40px] px-2 text-xs font-semibold whitespace-nowrap tabular-nums rounded-lg inline-flex items-center justify-center transition-all shrink-0";

/* 모바일(md 미만)에서는 화면 폭을 넘지 않도록 줄바꿈 허용 (PC 규격은 그대로) */
export const UI_SEGMENT_GROUP =
  "h-[44px] inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-300 shrink-0 max-md:h-auto max-md:min-h-[44px] max-md:flex-wrap max-md:shrink max-md:max-w-full";
export const UI_SEGMENT_ITEM =
  "h-full px-3.5 rounded-lg text-[15px] font-semibold whitespace-nowrap inline-flex items-center justify-center transition-all max-md:h-[34px]";

/** 3. 모든 상단 툴바 보조 기능 단추 & 드롭다운 / 검색창 (44px 고정) */
export const UI_TOOLBAR_BTN =
  "h-[44px] px-3.5 text-[14px] font-semibold whitespace-nowrap rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors shrink-0";
export const UI_TOOLBAR_ICON = "w-4 h-4 shrink-0";
/** 3-1. 재정 관리(수입·지출 입력) 상단 바 우측 도구 버튼 — 컴팩트 */
export const UI_TOOLBAR_BTN_COMPACT =
  "h-[40px] px-2.5 text-xs font-semibold whitespace-nowrap rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors shrink-0";
export const UI_TOOLBAR_SELECT =
  "h-[44px] px-3.5 text-[14px] font-semibold whitespace-nowrap rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-teal-600";
export const UI_TOOLBAR_DATE_SELECT =
  "h-[44px] px-4 text-[16px] font-bold whitespace-nowrap tabular-nums rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-600";
export const UI_TOOLBAR_INPUT =
  "h-[44px] px-3.5 text-[14px] font-medium rounded-xl border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600";

/** 4. 표 헤더 내부 소형 인라인 컨트롤 (40px 고정) */
export const UI_TABLE_CTRL_BTN =
  "h-[40px] px-3.5 text-[14px] font-semibold whitespace-nowrap rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors shrink-0";
export const UI_TABLE_CTRL_SELECT =
  "h-[40px] px-3 text-[14px] font-semibold whitespace-nowrap rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-teal-600";
export const UI_TABLE_CTRL_INPUT =
  "h-[40px] text-[14px] rounded-xl border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600";
export const UI_TABLE_SEGMENT_GROUP =
  "h-[40px] inline-flex items-center p-1 rounded-xl bg-slate-200/80 border border-slate-300 shrink-0";
export const UI_TABLE_SEGMENT_ITEM =
  "h-full px-3 rounded-lg text-[14px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-all";
