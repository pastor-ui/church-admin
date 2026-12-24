"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import {
  NEWCOMER_TEAM_GROUP_ID,
  getDefaultGroupId,
  isHiddenGroup,
  isNewcomerTeamGroup,
  keepHiddenAssignment,
  listHiddenGroups,
  markNewcomerTeam,
  withoutHiddenGroups,
  type HiddenGroupInfo,
  normalizeCellGroupColor,
  type CellGroup,
  type CellGroupYearSnapshot,
  type MinistryTeam,
} from "@/modules/groups";
import type {
  FamilyLink,
  FamilyRelation,
  Gender,
  ManualTrainingRecord,
  ExternalFamilyMember,
  Member,
  MemberGroupHistoryEntry,
  MemberStatus,
  NewcomerStage,
} from "@/modules/members/types";
import type {
  VisitationRecord,
  VisitationType,
} from "@/modules/pastoral/types";
import type { Program, ProgramLesson } from "@/modules/programs/types";
import {
  buildLeaderReportId,
  buildAttendanceLock,
  isAttendanceLocked,
  normalizeAttendanceLocks,
  AFTERNOON_OFF_LABEL,
  afternoonOffNote,
  buildAfternoonOff,
  getAfternoonOffMap,
  PROGRAM_SERVICE,
  secondaryServiceSessions,
  type AfternoonAttendanceSession,
  type AttendanceLock,
  type AttendanceService,
  type LeaderReport,
  type LeaderReportKind,
  type SundayMorningAttendance,
} from "@/modules/attendance/types";
import {
  takeTrackDay,
  trackLockService,
  type AttendanceTrack,
} from "@/modules/attendance/session-tracks";
import {
  buildAnonymousVisitor,
  buildNamedVisitors,
  clampVisitorCount,
  isVisitorRow,
  normalizeAttendanceVisitors,
  type AttendanceVisitor,
  type VisitorService,
} from "@/modules/attendance/visitors";
import { createLabelText, type LabelText } from "@/modules/settings/church-labels";
import { useAuth } from "@/modules/auth/AuthProvider";
import {
  buildAccessInfo,
  getWritableCollections,
  type AccessInfo,
} from "@/modules/auth/permissions";
import { applyAccessView } from "@/modules/auth/access-view";
import { DATA_MODE, type DataMode } from "@/lib/supabase/client";
import { buildSnapshotKey } from "@/lib/supabase/snapshot-cache";
import { kstDateOf, kstTodayISO, parseISO } from "./church-week";
import {
  useCloudSync,
  type CloudSyncState,
} from "@/lib/supabase/use-cloud-sync";
import {
  isSameSyncedState,
  type UploadProgress,
} from "@/lib/supabase/cloud-sync";
import {
  buildCloudRestorePlan,
  protectLockedMonths,
  type CloudRestorePlan,
  type RestoreMode,
} from "@/lib/supabase/restore-merge";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  FINANCE_LOCK_MESSAGE,
  findLockedMonths,
  formatMonthLabel,
  isValidMonthKey,
  normalizeFinanceMonthLocks,
  notifyFinanceLocked,
  type FinanceMonthLock,
} from "@/modules/finance/month-lock";
import {
  appendLocalAuditLogs,
  diffExpense,
  diffOffering,
  fromAuditRow,
  loadLocalAuditLogs,
  newAuditId,
  snapshotExpense,
  snapshotOffering,
  summarizeExpense,
  summarizeOffering,
  toAuditRow,
  type FinanceAuditLog,
} from "@/modules/finance/audit";
import {
  DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE,
  type BankAccount,
  type ChurchSettings,
  type ExpenseCategoryItem,
  type OfferingCategoryItem,
  type OfferingCategoryKind,
  type SupportingDocumentSlot,
} from "@/modules/settings/types";
import type {
  DeletedOfferingRecord,
  ExternalDonor,
  OfferingMethod,
  OfferingRecord,
} from "@/modules/offerings/types";
import type {
  DeletedExpenseRecord,
  ExpenseRecord,
  RecurringExpenseTemplate,
} from "@/modules/expenses/types";
import { normalizeRecurringTemplate } from "@/modules/expenses/recurring";
import type {
  DonationReceiptIssuance,
  ReceiptFinalContent,
  IssuedReceiptChannel,
} from "@/modules/receipts/types";
import {
  DEMO_BANK_ACCOUNTS,
  DEMO_EXPENSE_CATEGORIES,
  DEMO_OFFERING_CATEGORIES,
  DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS,
  DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS,
  INITIAL_BANK_ACCOUNTS,
  INITIAL_EXPENSE_CATEGORIES,
  INITIAL_EXPENSES,
  INITIAL_EXTERNAL_DONORS,
  INITIAL_OFFERING_CATEGORIES,
  INITIAL_OFFERINGS,
  INITIAL_RECURRING_TEMPLATES,
  upgradeLegacySampleFinance,
} from "./finance-seed";
import {
  ACCOUNT_STRUCTURE_VERSION,
  migrateCategoriesToConfirmedStructure,
  normalizeOfferingCategory,
} from "@/modules/settings/account-structure";
import {
  createMiscIncomeResolver,
  INITIAL_MISC_INCOME_MERGE,
  mergeMiscIncomeSettings,
} from "@/modules/settings/misc-income";
import { withCurrentCategoryNames } from "@/modules/settings/category-names";
import { normalizeResidentId } from "@/modules/members/resident-id";
import {
  THIS_YEAR_DELETE_BLOCK_MESSAGE,
  externalDonorNames,
  getExternalDonorOfferings,
} from "@/modules/offerings/external-donor";
import {
  buildMemberRoleItem,
  extractLegacyClergyRole,
  getMemberRoleItems,
  ensureYouthRoles,
  isClergyRole,
  isOfficerRoleItem,
  MEMBER_ROLE_VERSION,
  normalizeMemberRoleItems,
  retirementPatchForRole,
  type MemberRoleItem,
} from "@/modules/members/roles";
import {
  buildReceiptAuditEntry,
  needsReceiptAudit,
} from "@/modules/receipts/receipt-audit";
import {
  currentIssueYear,
  formatSerialNumber,
  maxSerialSeq,
  nextSerialNumber,
  parseSerialNumber,
} from "@/modules/receipts/serial-number";
import {
  LEGACY_BUDGET_YEAR,
  getBudgetSource,
  getBudgetYear,
  isValidBudgetYear,
  normalizeBudgetsByYear,
  writeYearBudgets,
} from "@/modules/settings/year-budgets";
import {
  budgetAuditTarget,
  buildBudgetAudit,
  diffYearBudget,
  isBudgetYearLocked,
  normalizeLockedBudgetYears,
  type BudgetPatch,
} from "@/modules/settings/budget-protection";
import {
  canAttemptDailyAutoBackup,
  loadAutoBackups,
  recordDailyAutoBackup,
  releaseAutoBackupSpace,
  recordManualSnapshot,
  recordPreRestoreBackup,
  type AutoBackupEntry,
} from "./auto-backup";
import {
  computeOperatingBalance,
  normalizeYearlyOpeningBalances,
  todayISOForBalance,
  type YearlyOpeningBalances,
} from "@/modules/finance/opening-balance";
import type { MemberBulkInput } from "@/modules/members/member-csv";

const STORAGE_KEY = "church-admin-store-v6";
const CURRENT_SCHEMA_VERSION = 6;

export interface ChurchStoreData {
  schemaVersion: number;
  cellGroups: CellGroup[];
  groupSnapshots: CellGroupYearSnapshot[];
  ministryTeams: MinistryTeam[];
  members: Member[];
  visitations: VisitationRecord[];
  programs: Program[];
  sundayMorningAttendance: SundayMorningAttendance[];
  afternoonSessions: AfternoonAttendanceSession[];
  /** 방문자 출석 (교적에 없는 사람 — 이름 또는 무명 인원수) */
  attendanceVisitors: AttendanceVisitor[];
  // 3-1 & 3-1.5단계 통합 재정 + 삭제 보관함(휴지통)
  externalDonors: ExternalDonor[];
  offerings: OfferingRecord[];
  deletedOfferings: DeletedOfferingRecord[];
  expenses: ExpenseRecord[];
  deletedExpenses: DeletedExpenseRecord[];
  recurringExpenseTemplates: RecurringExpenseTemplate[];
  // 3-2단계 기부금 영수증 발급 이력 (중복 발급 방지 & 발급명세 대장)
  receiptIssuances: DonationReceiptIssuance[];
  // 주일별 헌금 계수 · 검산 완료 기록 (YYYY-MM-DD -> ISO timestamp)
  verifiedOfferingDates: Record<string, string>;
  // 4-2단계: 목장 리더 → 담임목사 단방향 보고 (결석 사유 1줄 · 목장 기도제목 1줄)
  leaderReports: LeaderReport[];
  /** 날짜·예배별 출석 완료(잠금) */
  attendanceLocks: AttendanceLock[];
  // 보안 패치: 월별 확인 잠금(결재 완료) — 'YYYY-MM' 단위, 담임목사만 변경
  financeMonthLocks: FinanceMonthLock[];
  settings: ChurchSettings;
}

/**
 * 새로 설치한 교회의 기본 설정 — 고유번호·주소·통장 이월금·예산은 비어 있거나 0원에서 시작합니다.
 * (체험용 숫자가 실제 장부에 섞이지 않도록 로컬 체험 값은 DEMO_SETTINGS 로 분리)
 */
export const INITIAL_SETTINGS: ChurchSettings = {
  officialName: "우리교회",
  shortName: "우리교회",
  registryName: "우리교회 교적부",
  viewerPastoralAccess: false,
  registrationNumber: "",
  representativeName: "담임목사",
  representativeTitle: "목사",
  address: "",
  legalBasis: "「법인세법 시행령」 제39조제1항제1호마목",
  donationCode: "41",
  fiscalYearStartMonth: 1,
  birthdayMessageTemplate: DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE,
  sealImageDataUrl: undefined,
  sealFileName: undefined,
  supportingDocuments: [
    { id: "doc-reg", label: "고유번호증 사본" },
    { id: "doc-presbytery", label: "소속증명서 (노회·지방회 등)" },
  ],
  bankAccounts: INITIAL_BANK_ACCOUNTS,
  offeringCategories: INITIAL_OFFERING_CATEGORIES,
  expenseCategories: INITIAL_EXPENSE_CATEGORIES,
  previousYearOfferingBudgets: {},
  previousYearExpenseBudgets: {},
  budgetYear: new Date().getFullYear(),
  budgetsByYear: {},
  yearlyOpeningBalances: {},
  accountStructureVersion: ACCOUNT_STRUCTURE_VERSION,
  miscIncomeMerge: INITIAL_MISC_INCOME_MERGE,
  dataBackend: "localStorage",
};

/** 로컬 체험 화면 전용 설정 (가상 통장 잔액·예산) */
const DEMO_SETTINGS: ChurchSettings = {
  ...INITIAL_SETTINGS,
  bankAccounts: DEMO_BANK_ACCOUNTS,
  offeringCategories: DEMO_OFFERING_CATEGORIES,
  expenseCategories: DEMO_EXPENSE_CATEGORIES,
  previousYearOfferingBudgets: DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS,
  previousYearExpenseBudgets: DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS,
  budgetsByYear: {
    [String(new Date().getFullYear() - 1)]: {
      offering: DEMO_PREVIOUS_YEAR_OFFERING_BUDGETS,
      expense: DEMO_PREVIOUS_YEAR_EXPENSE_BUDGETS,
    },
  },
};

export const INITIAL_CELL_GROUPS: CellGroup[] = [
  {
    id: NEWCOMER_TEAM_GROUP_ID,
    name: "새가족팀",
    leaderName: "이은정",
    color: "amber",
    description: "새가족 섬김이 전용 목장",
    isNewcomerTeam: true,
  },
  {
    id: "cg-1",
    name: "1목장",
    leaderName: "김민수",
    color: "teal",
    description: "은혜 목장 (청장년·신혼 중심)",
  },
  {
    id: "cg-2",
    name: "2목장",
    leaderName: "정성훈",
    color: "blue",
    description: "소망 목장 (중장년 가정 중심)",
  },
  {
    id: "cg-3",
    name: "3목장",
    leaderName: "윤태영",
    color: "indigo",
    description: "사랑 목장 (초중고 학부모·청년)",
  },
  {
    id: "cg-4",
    name: "4목장",
    leaderName: "조현우",
    color: "emerald",
    description: "기쁨 목장 (직장인·가정 중심)",
  },
];

// 사역팀에서 중복 혼동을 막기 위해 새가족팀 제거 (전용 목장으로 일원화)
export const INITIAL_MINISTRY_TEAMS: MinistryTeam[] = [
  { id: "mt-praise", name: "찬양팀", category: "예배" },
  { id: "mt-aivideo", name: "AI영상팀", category: "미디어" },
  { id: "mt-usher", name: "예배안내팀", category: "예배" },
  { id: "mt-ramen", name: "라면사역", category: "섬김" },
  { id: "mt-kitchen", name: "주방", category: "섬김" },
];

export const INITIAL_PROGRAMS: Program[] = [
  {
    id: "prog-worldview",
    title: "기독교 세계관 10주 과정",
    shortTitle: "기독교 세계관",
    description:
      "성경적 창조·타락·구속의 관점으로 가정, 일터, 문화를 바라보는 오후 양육 과정입니다.",
    totalLessons: 10,
    status: "진행중",
    lessons: [
      { number: 1, title: "세계관이란 무엇인가" },
      { number: 2, title: "창조 — 선하신 하나님의 질서" },
      { number: 3, title: "타락 — 깨어진 세상과 인간" },
      { number: 4, title: "구속 — 십자가와 하나님 나라" },
      { number: 5, title: "가정과 관계 속의 세계관" },
      { number: 6, title: "일과 소명 — 일터에서의 신앙" },
      { number: 7, title: "문화와 미디어 분별하기" },
      { number: 8, title: "이웃 사랑과 교회의 공적 책임" },
      { number: 9, title: "고난과 소망의 시선" },
      { number: 10, title: "세상 속 작은 예수로 살아가기" },
    ],
  },
];

export const INITIAL_MEMBERS: Member[] = [
  {
    id: "m-01",
    name: "김민수",
    gender: "남",
    role: "안수집사",
    phone: "010-0000-1001",
    registeredDate: "2019-03-10",
    household: "김민수 가정",
    cellGroupId: "cg-1",
    ministryTeamIds: ["mt-praise", "mt-aivideo"],
    status: "출석",
    birthDate: "1979-05-14",
    birthCalendar: "양력",
    email: "minsu.kim@example.com",
    address: "서울 ○○구 ○○동 00아파트 101동",
    baptismType: "세례",
    baptismDate: "2008",
    familyLinks: [{ memberId: "m-02", relation: "배우자" }],
    manualTrainings: [
      { id: "tr-01", title: "제자훈련 1기 수료", year: "2024", note: "목장 리더 과정 연계" },
    ],
    pastoralNote:
      "1목장 리더로 섬김. 최근 회사 부서 이동으로 야근이 잦아 체력 관리 기도 필요. 첫째(초5) 사춘기 대화 지혜를 위해 기도 중.",
    pastoralNoteUpdatedAt: "2026-12-11",
  },
  {
    id: "m-02",
    name: "이은정",
    gender: "여",
    role: "권사",
    phone: "010-0000-1002",
    registeredDate: "2019-03-10",
    household: "김민수 가정",
    cellGroupId: NEWCOMER_TEAM_GROUP_ID, // 새가족 섬김이 (새가족팀 전용 목장)
    ministryTeamIds: ["mt-kitchen"],
    status: "출석",
    birthDate: "1981-12-21",
    birthCalendar: "양력",
    email: "eunjung.lee@example.com",
    address: "서울 ○○구 ○○동 00아파트 101동",
    baptismType: "세례",
    baptismDate: "2009-04-12",
    familyLinks: [{ memberId: "m-01", relation: "배우자" }],
    manualTrainings: [
      { id: "tr-02", title: "새가족 섬김이 교육 수료", year: "2025" },
    ],
    pastoralNote:
      "새가족팀 리더로 새가족 정착을 따뜻하게 섬기심. 친정 어머니 무릎 수술 회복을 위해 지속적인 중보기도 요청.",
    pastoralNoteUpdatedAt: "2026-12-08",
  },
  {
    id: "m-03",
    name: "박도현",
    gender: "남",
    role: "서리집사",
    phone: "010-0000-1003",
    registeredDate: "2021-06-20",
    household: "박도현 가정",
    cellGroupId: "cg-1",
    ministryTeamIds: ["mt-usher", "mt-ramen"],
    status: "출석",
    birthDate: "1984-08-03",
    birthCalendar: "양력",
    email: "dohyun.park@example.com",
    address: "서울 ○○구 ○○동 00빌라",
    baptismType: "세례",
    baptismDate: "2022",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "연말 프로젝트 마감으로 2주 연속 지방 출장 및 주말 근무 중. 피로가 많이 누적되어 주중 안부 전화와 격려 필요.",
    pastoralNoteUpdatedAt: "2026-12-13",
  },
  {
    id: "m-04",
    name: "최하은",
    gender: "여",
    role: "청년",
    phone: "010-0000-1004",
    registeredDate: "2023-02-05",
    household: "최하은(청년)",
    cellGroupId: "cg-1",
    ministryTeamIds: ["mt-praise", "mt-aivideo"],
    status: "출석",
    birthDate: "1998-12-16",
    birthCalendar: "양력",
    email: "haeun.choi@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "입교",
    baptismDate: "2016",
    familyLinks: [],
    manualTrainings: [
      { id: "tr-03", title: "청년 성경통독반 수료", year: "2025" },
    ],
    pastoralNote:
      "찬양팀 건반 및 AI영상팀 자막·편집 섬김. 내년 상반기 이직 포트폴리오 준비 중 — 진로 인도하심 기도.",
    pastoralNoteUpdatedAt: "2026-12-10",
  },
  {
    id: "m-05",
    name: "정성훈",
    gender: "남",
    role: "장로",
    phone: "010-0000-2001",
    registeredDate: "2017-01-08",
    household: "정성훈 가정",
    cellGroupId: "cg-2",
    ministryTeamIds: ["mt-usher"],
    status: "출석",
    birthDate: "1964-04-22",
    birthCalendar: "음력",
    email: "sunghoon.jung@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "1995",
    familyLinks: [
      { memberId: "m-06", relation: "배우자" },
      { memberId: "m-17", relation: "부친" },
    ],
    manualTrainings: [
      { id: "tr-04", title: "제자훈련 1기 수료", year: "2024" },
      { id: "tr-05", title: "장로 임직 세미나", year: "2022" },
    ],
    pastoralNote:
      "2목장 리더. 교회 행정과 시설 관리에 늘 든든히 협력해 주심. 곧 부친(故 정영철 장로님) 1주기 추모예배가 다가와 위로와 기도 필요.",
    pastoralNoteUpdatedAt: "2026-12-12",
  },
  {
    id: "m-06",
    name: "한미숙",
    gender: "여",
    role: "권사",
    phone: "010-0000-2002",
    registeredDate: "2017-01-08",
    household: "정성훈 가정",
    cellGroupId: NEWCOMER_TEAM_GROUP_ID, // 새가족 섬김이
    ministryTeamIds: ["mt-kitchen"],
    status: "출석",
    birthDate: "1966-09-08",
    birthCalendar: "음력",
    email: "misook.han@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "1996",
    familyLinks: [
      { memberId: "m-05", relation: "배우자" },
      { memberId: "m-17", relation: "기타" },
    ],
    manualTrainings: [
      { id: "tr-06", title: "중보기도 학교 수료", year: "2023" },
    ],
    pastoralNote:
      "새가족 섬김이 및 주일 애찬 주방 총괄 섬김. 둘째 아드님 해외 유학 생활 적응과 건강을 위해 매일 기도 중.",
    pastoralNoteUpdatedAt: "2026-12-05",
  },
  {
    id: "m-07",
    name: "오재현",
    gender: "남",
    role: "성도",
    phone: "010-0000-2003",
    registeredDate: "2022-09-18",
    household: "오재현 가정",
    cellGroupId: "",
    previousGroupId: "cg-2",
    ministryTeamIds: ["mt-ramen"],
    status: "장결자",
    birthDate: "1977-03-19",
    birthCalendar: "양력",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "2023",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "11월 말 허리 디스크 시술 후 자택 안정 및 통원 물리치료 중. 장시간 앉아 있기 어려워 장기 결석 중. 이번 주 가정 심방 예정.",
    pastoralNoteUpdatedAt: "2026-12-12",
  },
  {
    id: "m-08",
    name: "강수빈",
    gender: "여",
    role: "새가족",
    phone: "010-0000-2004",
    registeredDate: "2026-11-22",
    household: "강수빈(청년)",
    cellGroupId: "",
    ministryTeamIds: [],
    status: "새가족",
    newcomerStage: "진행중", // 누적 3주차 (11/22, 12/06, 12/13)
    birthDate: "1996-07-12",
    birthCalendar: "양력",
    email: "subin.kang@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "유아세례",
    baptismDate: "1997",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "교회 인근으로 이사 오며 등록. 차분한 예배 분위기와 기독교 세계관 강의에 큰 은혜를 받고 있음. 현재 새가족 3주차 진행 중.",
    pastoralNoteUpdatedAt: "2026-12-13",
  },
  {
    id: "m-09",
    name: "윤태영",
    gender: "남",
    role: "안수집사",
    phone: "010-0000-3001",
    registeredDate: "2018-05-13",
    household: "윤태영 가정",
    cellGroupId: "cg-3",
    ministryTeamIds: ["mt-aivideo", "mt-usher"],
    status: "출석",
    birthDate: "1976-11-02",
    birthCalendar: "양력",
    email: "taeyoung.yoon@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "2010",
    familyLinks: [{ memberId: "m-10", relation: "배우자" }],
    manualTrainings: [
      { id: "tr-07", title: "제자훈련 1기 수료", year: "2024" },
    ],
    pastoralNote:
      "3목장 리더, AI영상팀 음향·송출 담당. 고2 딸 진학 준비와 가정 예배 정착을 위해 함께 기도 중.",
    pastoralNoteUpdatedAt: "2026-12-09",
  },
  {
    id: "m-10",
    name: "서지혜",
    gender: "여",
    role: "서리집사",
    phone: "010-0000-3002",
    registeredDate: "2018-05-13",
    household: "윤태영 가정",
    cellGroupId: "cg-3",
    ministryTeamIds: ["mt-praise", "mt-kitchen"],
    status: "출석",
    birthDate: "1978-02-18",
    birthCalendar: "양력",
    email: "jihye.seo@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "2011",
    familyLinks: [{ memberId: "m-09", relation: "배우자" }],
    manualTrainings: [],
    pastoralNote:
      "찬양팀 보컬 및 주방 섬김. 최근 직장 업무 부담이 커졌지만 목장 모임에서 큰 위로를 얻고 있음.",
    pastoralNoteUpdatedAt: "2026-12-07",
  },
  {
    id: "m-11",
    name: "임준호",
    gender: "남",
    role: "성도",
    phone: "010-0000-3003",
    registeredDate: "2022-04-10",
    household: "임준호 가정",
    cellGroupId: "",
    previousGroupId: "cg-3",
    ministryTeamIds: ["mt-ramen"],
    status: "장결자",
    birthDate: "1983-10-25",
    birthCalendar: "양력",
    address: "서울 ○○구 ○○동",
    baptismType: "미세례",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "어린 자녀 독감 간호와 주말 교대근무가 겹쳐 결석이 길어짐. 다음 주일에는 꼭 출석하겠다고 연락 옴.",
    pastoralNoteUpdatedAt: "2026-12-13",
  },
  {
    id: "m-12",
    name: "송예린",
    gender: "여",
    role: "청년",
    phone: "010-0000-3004",
    registeredDate: "2024-03-03",
    household: "송예린(청년)",
    cellGroupId: "cg-3",
    ministryTeamIds: ["mt-praise"],
    status: "출석",
    birthDate: "1999-06-15",
    birthCalendar: "양력",
    email: "yerin.song@example.com",
    baptismType: "세례",
    baptismDate: "2018",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "대학원 석사 논문 심사 통과 감사! 12월 말 졸업 준비 중이며 라면사역에도 관심 표현.",
    pastoralNoteUpdatedAt: "2026-12-11",
  },
  {
    id: "m-13",
    name: "조현우",
    gender: "남",
    role: "서리집사",
    phone: "010-0000-4001",
    registeredDate: "2020-08-16",
    household: "조현우 가정",
    cellGroupId: "cg-4",
    ministryTeamIds: ["mt-ramen", "mt-aivideo"],
    status: "출석",
    birthDate: "1980-01-29",
    birthCalendar: "양력",
    email: "hyunwoo.jo@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "2015",
    familyLinks: [{ memberId: "m-14", relation: "배우자" }],
    manualTrainings: [
      { id: "tr-08", title: "제자훈련 1기 수료", year: "2024" },
    ],
    pastoralNote:
      "4목장 리더, 지역 이웃 라면사역 실무 담당. 개인 사업장 연말 매출과 직원들과의 화목을 위해 기도 요청.",
    pastoralNoteUpdatedAt: "2026-12-12",
  },
  {
    id: "m-14",
    name: "배소연",
    gender: "여",
    role: "권사",
    phone: "010-0000-4002",
    registeredDate: "2020-08-16",
    household: "조현우 가정",
    cellGroupId: NEWCOMER_TEAM_GROUP_ID, // 새가족 섬김이
    ministryTeamIds: ["mt-kitchen"],
    status: "출석",
    birthDate: "1982-04-07",
    birthCalendar: "양력",
    email: "soyeon.bae@example.com",
    address: "서울 ○○구 ○○동",
    baptismType: "세례",
    baptismDate: "2015",
    familyLinks: [{ memberId: "m-13", relation: "배우자" }],
    manualTrainings: [],
    pastoralNote:
      "새가족팀 섬김이로 새가족 가정을 세심하게 돌봄. 환절기 기관지 건강 관리 필요.",
    pastoralNoteUpdatedAt: "2026-12-06",
  },
  {
    id: "m-15",
    name: "신동민",
    gender: "남",
    role: "성도",
    phone: "010-0000-4003",
    registeredDate: "2025-02-02",
    household: "신동민 가정",
    cellGroupId: "cg-4",
    ministryTeamIds: ["mt-usher"],
    status: "출석",
    birthDate: "1986-10-11",
    birthCalendar: "양력",
    baptismType: "세례",
    baptismDate: "2026-04-05",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "올봄 세례 이후 꾸준히 출석 중이었으나 최근 2주간 가족 행사 및 출장으로 결석. 성탄절에 배우자와 함께 참석할 수 있도록 기도 중.",
    pastoralNoteUpdatedAt: "2026-12-10",
  },
  {
    id: "m-16",
    name: "유나영",
    gender: "여",
    role: "새가족",
    phone: "010-0000-4004",
    registeredDate: "2026-11-29",
    household: "유나영 가정",
    cellGroupId: "",
    ministryTeamIds: [],
    status: "새가족",
    newcomerStage: "보류·중단", // 누적 2주차 (11/29, 12/06), 현재 보류·중단
    birthDate: "1985-08-19",
    birthCalendar: "양력",
    address: "서울 ○○구 ○○동",
    baptismType: "미세례",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "2주차까지 즐겁게 참석했으나 최근 가족 일정과 자녀 건강 문제로 잠시 보류 중. 연초에 다시 연락해 재방문 안내 예정.",
    pastoralNoteUpdatedAt: "2026-12-13",
  },
  {
    id: "m-17",
    name: "정영철",
    gender: "남",
    role: "장로",
    phone: "",
    registeredDate: "2017-01-08",
    household: "정성훈 가정",
    cellGroupId: "",
    previousGroupId: "cg-2",
    ministryTeamIds: [],
    status: "소천",
    deceasedDate: "2025-12-18",
    birthDate: "1938-03-04",
    birthCalendar: "음력",
    baptismType: "세례",
    baptismDate: "1972",
    familyLinks: [
      { memberId: "m-05", relation: "자녀" },
      { memberId: "m-06", relation: "기타" },
    ],
    manualTrainings: [],
    pastoralNote:
      "평생 새벽기도로 교회를 섬기시던 어르신. 2025년 12월 18일 평안히 하나님의 부르심을 받으심. 매년 기일에 유가족(정성훈 장로 가정) 위로 기도.",
    pastoralNoteUpdatedAt: "2025-12-20",
  },
  {
    id: "m-18",
    name: "한지훈",
    gender: "남",
    role: "청년",
    phone: "010-0000-5001",
    registeredDate: "2023-05-07",
    household: "한지훈(청년)",
    cellGroupId: "",
    previousGroupId: "cg-1",
    ministryTeamIds: [],
    status: "이명/휴적",
    birthDate: "1995-04-28",
    birthCalendar: "양력",
    baptismType: "세례",
    baptismDate: "2019",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "2026년 9월 대전 연구소 발령으로 지역 교회로 이명. 명절에 서울 방문 시 인사하기로 함.",
    pastoralNoteUpdatedAt: "2026-09-20",
  },
  {
    id: "m-19",
    name: "김서준",
    gender: "남",
    role: "새가족",
    phone: "010-0000-6001",
    registeredDate: "2026-10-04",
    household: "김서준(청년)",
    cellGroupId: "",
    ministryTeamIds: [],
    status: "미정착(방문종료)",
    birthDate: "1994-03-11",
    birthCalendar: "양력",
    baptismType: "미세례",
    familyLinks: [],
    manualTrainings: [],
    pastoralNote:
      "10월 초 2주 방문 후 타 지역 직장 이동으로 정착 종료. 필요 시 언제든 환영 인사 남김.",
    pastoralNoteUpdatedAt: "2026-11-01",
  },
];

export const INITIAL_VISITATIONS: VisitationRecord[] = [
  {
    id: "v-01",
    memberId: "m-07",
    date: "2026-12-12",
    type: "전화",
    memo: "허리 시술 경과 확인 및 통화 기도. 통증이 많이 줄어 이번 주 목요일 오후 가정 심방 약속.",
    createdAt: "2026-12-12T14:20:00",
  },
  {
    id: "v-02",
    memberId: "m-07",
    date: "2026-11-28",
    type: "병원",
    memo: "시술 직후 병실 심방. 회복과 평안을 위해 함께 기도하고 죽 전달.",
    createdAt: "2026-11-28T15:30:00",
  },
  {
    id: "v-03",
    memberId: "m-03",
    date: "2026-12-13",
    type: "전화",
    memo: "지방 출장 중 안부 통화. 연말 프로젝트 마무리 잘 되도록 축복 기도.",
    createdAt: "2026-12-13T18:10:00",
  },
  {
    id: "v-04",
    memberId: "m-11",
    date: "2026-12-11",
    type: "전화",
    memo: "자녀 독감 열이 내렸다고 함. 주말 교대근무 마치고 다음 주일 출석 예정.",
    createdAt: "2026-12-11T11:00:00",
  },
  {
    id: "v-05",
    memberId: "m-08",
    date: "2026-12-06",
    type: "교회",
    memo: "오후 과정 후 목양실 새가족 면담. 신앙 배경 나누고 4주 수료 후 목장 배정 안내.",
    createdAt: "2026-12-06T16:00:00",
  },
  {
    id: "v-06",
    memberId: "m-16",
    date: "2026-12-09",
    type: "밖",
    memo: "교회 인근 카페에서 새가족팀 권사님과 함께 티타임 심방. 자녀 회복 기도.",
    createdAt: "2026-12-09T11:30:00",
  },
  {
    id: "v-07",
    memberId: "m-01",
    date: "2026-12-04",
    type: "가정",
    memo: "1목장 가정 심방. 자녀 방에서 축복 기도 및 연말 목장 사역 방향 논의.",
    createdAt: "2026-12-04T19:40:00",
  },
  {
    id: "v-08",
    memberId: "m-05",
    date: "2026-12-10",
    type: "교회",
    memo: "故 정영철 장로님 1주기 추모예배 일정 상의 및 가정 위로 기도.",
    createdAt: "2026-12-10T17:00:00",
  },
];

// 2025년 지난 목장 편성 샘플 스냅샷 (매년 개편 이력 조회용)
export const INITIAL_GROUP_SNAPSHOTS: CellGroupYearSnapshot[] = [
  {
    id: "snap-2025",
    year: 2025,
    savedAt: "2025-12-28",
    groups: [
      {
        groupId: NEWCOMER_TEAM_GROUP_ID,
        groupName: "새가족팀",
        leaderName: "한미숙",
        color: "amber",
        isNewcomerTeam: true,
        memberIds: ["m-06", "m-02"],
        memberNames: ["한미숙", "이은정"],
      },
      {
        groupId: "cg-1",
        groupName: "1목장",
        leaderName: "정성훈",
        color: "teal",
        memberIds: ["m-05", "m-03", "m-13"],
        memberNames: ["정성훈", "박도현", "조현우"],
      },
      {
        groupId: "cg-2",
        groupName: "2목장",
        leaderName: "윤태영",
        color: "blue",
        memberIds: ["m-09", "m-10", "m-07"],
        memberNames: ["윤태영", "서지혜", "오재현"],
      },
      {
        groupId: "cg-3",
        groupName: "3목장",
        leaderName: "김민수",
        color: "indigo",
        memberIds: ["m-01", "m-04", "m-12", "m-11"],
        memberNames: ["김민수", "최하은", "송예린", "임준호"],
      },
      {
        groupId: "cg-4",
        groupName: "4목장",
        leaderName: "배소연",
        color: "emerald",
        memberIds: ["m-14", "m-15"],
        memberNames: ["배소연", "신동민"],
      },
    ],
  },
];

// 최근 12주 주일 오전 출석 (2026-09-27 ~ 2026-12-13)
// 강수빈(m-08): 3회 출석 (11/22, 12/06, 12/13) -> 새가족 3주차
// 유나영(m-16): 2회 출석 (11/29, 12/06) -> 새가족 2주차 (보류·중단)
export const INITIAL_SUNDAY_MORNING: SundayMorningAttendance[] = [
  {
    date: "2026-09-27",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-12", "m-13", "m-14"],
  },
  {
    date: "2026-10-04",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-10-11",
    memberIds: ["m-01", "m-02", "m-04", "m-05", "m-06", "m-09", "m-10", "m-11", "m-12", "m-13", "m-14"],
  },
  {
    date: "2026-10-18",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-12", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-10-25",
    memberIds: ["m-01", "m-02", "m-03", "m-05", "m-06", "m-07", "m-09", "m-10", "m-12", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-11-01",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-11-08",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-12", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-11-15",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-07", "m-09", "m-10", "m-11", "m-13", "m-14", "m-15"],
  },
  {
    date: "2026-11-22",
    memberIds: [
      "m-01",
      "m-02",
      "m-03",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-11",
      "m-12",
      "m-13",
      "m-14",
      "m-15",
    ],
  },
  {
    date: "2026-11-29",
    memberIds: [
      "m-01",
      "m-02",
      "m-03",
      "m-04",
      "m-05",
      "m-06",
      "m-09",
      "m-10",
      "m-11",
      "m-12",
      "m-13",
      "m-14",
      "m-15",
      "m-16",
    ],
  },
  {
    date: "2026-12-06",
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-13",
      "m-14",
      "m-16",
    ],
  },
  {
    date: "2026-12-13",
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-12",
      "m-13",
      "m-14",
    ],
  },
];

export const INITIAL_AFTERNOON_SESSIONS: AfternoonAttendanceSession[] = [
  {
    id: "af-general-2026-09-27",
    date: "2026-09-27",
    type: "general",
    title: "일반 오후예배",
    memberIds: ["m-01", "m-02", "m-04", "m-05", "m-06", "m-09", "m-10", "m-13", "m-14"],
  },
  {
    id: "af-general-2026-10-04",
    date: "2026-10-04",
    type: "general",
    title: "일반 오후예배",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-09", "m-10", "m-13", "m-14"],
  },
  {
    id: "af-general-2026-10-11",
    date: "2026-10-11",
    type: "general",
    title: "일반 오후예배",
    memberIds: ["m-01", "m-02", "m-05", "m-06", "m-09", "m-10", "m-12", "m-13", "m-14"],
  },
  {
    id: "af-general-2026-10-18",
    date: "2026-10-18",
    type: "general",
    title: "일반 오후예배",
    memberIds: ["m-01", "m-02", "m-03", "m-04", "m-05", "m-06", "m-09", "m-10", "m-12", "m-13", "m-14"],
  },
  {
    id: "af-general-2026-10-25",
    date: "2026-10-25",
    type: "general",
    title: "추수감사 찬양예배",
    memberIds: ["m-01", "m-02", "m-05", "m-06", "m-09", "m-10", "m-12", "m-13", "m-14", "m-15"],
  },
  {
    id: "af-general-2026-11-01",
    date: "2026-11-01",
    type: "general",
    title: "일반 오후예배",
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-09",
      "m-10",
      "m-13",
      "m-14",
      "m-15",
    ],
  },
  {
    id: "af-wv-1",
    date: "2026-11-08",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 1,
    memberIds: [
      "m-01",
      "m-02",
      "m-03",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-12",
      "m-13",
      "m-14",
    ],
  },
  {
    id: "af-wv-2",
    date: "2026-11-15",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 2,
    memberIds: [
      "m-01",
      "m-02",
      "m-03",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-11",
      "m-13",
      "m-14",
      "m-15",
    ],
  },
  {
    id: "af-wv-3",
    date: "2026-11-22",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 3,
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-12",
      "m-13",
      "m-14",
      "m-15",
    ],
  },
  {
    id: "af-wv-4",
    date: "2026-11-29",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 4,
    memberIds: [
      "m-01",
      "m-02",
      "m-03",
      "m-04",
      "m-05",
      "m-06",
      "m-09",
      "m-10",
      "m-12",
      "m-13",
      "m-14",
      "m-16",
    ],
  },
  {
    id: "af-wv-5",
    date: "2026-12-06",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 5,
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-13",
      "m-14",
      "m-16",
    ],
  },
  {
    id: "af-wv-6",
    date: "2026-12-13",
    type: "program",
    programId: "prog-worldview",
    lessonNumber: 6,
    memberIds: [
      "m-01",
      "m-02",
      "m-04",
      "m-05",
      "m-06",
      "m-08",
      "m-09",
      "m-10",
      "m-12",
      "m-13",
      "m-14",
    ],
  },
];

function seedMemberGroupHistory(
  members: Member[],
  snapshots: CellGroupYearSnapshot[]
): Member[] {
  return members.map((member) => {
    const history: MemberGroupHistoryEntry[] = [];
    for (const snap of snapshots) {
      const matched = snap.groups.find((g) => g.memberIds.includes(member.id));
      if (matched) {
        history.push({
          year: snap.year,
          groupName: matched.groupName,
          leaderName: matched.leaderName,
          color: matched.color,
        });
      }
    }
    return {
      ...member,
      groupHistory: history.sort((a, b) => b.year - a.year),
    };
  });
}

export function createInitialData(): ChurchStoreData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    cellGroups: INITIAL_CELL_GROUPS,
    groupSnapshots: INITIAL_GROUP_SNAPSHOTS,
    ministryTeams: INITIAL_MINISTRY_TEAMS,
    members: seedMemberGroupHistory(INITIAL_MEMBERS, INITIAL_GROUP_SNAPSHOTS),
    visitations: INITIAL_VISITATIONS,
    programs: INITIAL_PROGRAMS,
    sundayMorningAttendance: INITIAL_SUNDAY_MORNING,
    afternoonSessions: INITIAL_AFTERNOON_SESSIONS,
    attendanceVisitors: [],
    externalDonors: INITIAL_EXTERNAL_DONORS,
    offerings: INITIAL_OFFERINGS,
    deletedOfferings: [],
    expenses: INITIAL_EXPENSES,
    deletedExpenses: [],
    recurringExpenseTemplates: INITIAL_RECURRING_TEMPLATES,
    receiptIssuances: [],
    verifiedOfferingDates: {},
    leaderReports: [],
    attendanceLocks: [],
    financeMonthLocks: [],
    settings: DEMO_SETTINGS,
  };
}

/**
 * 로컬 체험 모드 전용: 이 브라우저에 이전 버전 체험 샘플(재정)이 손대지 않은 채 남아 있으면 새 샘플로 교체
 *  - 헌금·지출 기록이 이전 샘플과 한 건도 다르지 않고, 휴지통·월별 잠금이 비어 있을 때만 바꿈
 *  - 클라우드 모드에서는 아무것도 하지 않음 (운영 장부 보호)
 *  - 직접 고친 체험 자료는 그대로 두며, 새 샘플은 교회 설정 > 백업 · 자료의 초기화로 받을 수 있음
 */
function upgradeLegacyLocalSample(data: ChurchStoreData): ChurchStoreData {
  if (DATA_MODE !== "local") return data;
  if (
    data.deletedOfferings.length > 0 ||
    data.deletedExpenses.length > 0 ||
    data.financeMonthLocks.length > 0
  ) {
    return data;
  }
  const upgraded = upgradeLegacySampleFinance({
    offerings: data.offerings,
    expenses: data.expenses,
    recurringExpenseTemplates: data.recurringExpenseTemplates,
    settings: data.settings,
  });
  if (!upgraded) return data;
  return normalizeStoreData({ ...data, ...upgraded });
}

function migrateStatus(rawStatus: string | undefined): MemberStatus {
  switch (rawStatus) {
    case "활동":
    case "출석":
      return "출석";
    case "새가족":
      return "새가족";
    case "장기결석":
    case "장결자":
      return "장결자";
    case "해외":
    case "해외·기타":
      return "해외·기타";
    case "소천":
      return "소천";
    case "휴적":
    case "이명/휴적":
      return "이명/휴적";
    case "미정착(방문종료)":
      return "미정착(방문종료)";
    default:
      return "출석";
  }
}

/**
 * 1단계(v1) / 2단계(v2) / 3단계(v3) 스키마 방어 정규화 및 자동 마이그레이션
 */

/** 양육 과정 표시 순서: 순서를 정한 적이 없으면 받은 순서 그대로 */
function sortPrograms(programs: Program[]): Program[] {
  if (!programs.some((p) => typeof p.sortOrder === "number")) return programs;
  return programs
    .map((p, i) => ({ p, key: typeof p.sortOrder === "number" ? p.sortOrder : i }))
    .sort((a, b) => a.key - b.key)
    .map(({ p }) => p);
}

/**
 * 목장 표시 순서: 저장된 sortOrder 우선. 순서를 한 번도 저장하지 않은 기존 자료는
 * 새가족팀 → 이름 앞 숫자(1목장·2목장…) → 그 외(추가된 순서)로 정렬
 * (클라우드는 id 오름차순으로 불러와 `cg-타임스탬프` 목장이 1목장 뒤에 끼어드는 문제 방지)
 */
export function sortCellGroupsForDisplay(groups: CellGroup[]): CellGroup[] {
  const fallbackKey = (g: CellGroup, index: number): number => {
    if (isNewcomerTeamGroup(g)) return -1_000_000;
    const num = g.name.trim().match(/^(\d+)/);
    if (num) return Number(num[1]);
    const ts = g.id.match(/^cg-(\d{10,})$/);
    return 100_000 + (ts ? Number(ts[1]) / 1e13 : 0) + index / 1e6;
  };
  const allOrdered = groups.every((g) => typeof g.sortOrder === "number");
  return groups
    .map((g, index) => ({
      g,
      index,
      key: allOrdered ? (g.sortOrder as number) : fallbackKey(g, index),
    }))
    .sort((a, b) => (a.key !== b.key ? a.key - b.key : a.index - b.index))
    .map((x) => x.g);
}

/** `주일헌금` → `주정헌금` 명칭 변경 — 과거 기록·휴지통 표기도 불러올 때 같은 이름으로 */
const LEGACY_SUNDAY_OFFERING_NAME = "주일헌금";
const RENAMED_SUNDAY_OFFERING_NAME = "주정헌금";
/** 교회가 직접 `주일헌금`이라는 이름을 정했으면(keepSundayOfferingName) 되돌리지 않음 */
function renameLegacySundayOffering(name: string, keep = false): string {
  return !keep && typeof name === "string" && name.trim() === LEGACY_SUNDAY_OFFERING_NAME
    ? RENAMED_SUNDAY_OFFERING_NAME
    : name;
}

export function normalizeStoreData(raw: unknown): ChurchStoreData {
  const fallback = createInitialData();
  if (!raw || typeof raw !== "object") return fallback;

  const obj = raw as Record<string, unknown>;
  let cellGroups: CellGroup[] = markNewcomerTeam(
    Array.isArray(obj.cellGroups)
      ? (obj.cellGroups as CellGroup[])
      : [...fallback.cellGroups]
  );

  // 전용 목장 '새가족팀'이 없으면 자동 보강 및 팔레트 색상 방어 정규화
  //  - 예전 버전에서 직접 삭제한 교회(newcomerTeamRemoved)는 다시 만들지 않음 (설정의 [새가족팀 복원]으로 되살림)
  const newcomerTeamRemoved =
    (obj.settings as Partial<ChurchSettings> | null | undefined)
      ?.newcomerTeamRemoved === true;
  if (!newcomerTeamRemoved && !cellGroups.some((g) => isNewcomerTeamGroup(g))) {
    cellGroups = [{ ...INITIAL_CELL_GROUPS[0], leaderName: "미정" }, ...cellGroups];
  }
  cellGroups = cellGroups.map((g) => ({ ...g, color: normalizeCellGroupColor(g.color) }));
  cellGroups = sortCellGroupsForDisplay(cellGroups);

  // 사역팀에서 중복 '새가족팀' 제거
  const ministryTeams: MinistryTeam[] = (
    Array.isArray(obj.ministryTeams)
      ? (obj.ministryTeams as MinistryTeam[])
      : fallback.ministryTeams
  )
    .filter((t) => t.id !== "mt-newcomer" && t.name.trim() !== "새가족팀")
    // 사역팀 관리에서 정한 순서(sortOrder) 유지 — 클라우드는 id 순으로 내려오므로 여기서 다시 정렬
    .map((t, idx) => ({ t, key: typeof t.sortOrder === "number" ? t.sortOrder : idx }))
    .sort((a, b) => a.key - b.key)
    .map(({ t }) => ({
      ...t,
      category: typeof t.category === "string" && t.category.trim() ? t.category : "섬김",
    }));

  const rawMembers = Array.isArray(obj.members)
    ? (obj.members as Record<string, unknown>[])
    : null;

  const members: Member[] = rawMembers
    ? rawMembers.map((m, idx) => {
        const status = migrateStatus(
          typeof m.status === "string" ? m.status : undefined
        );
        const rawCellGroupId =
          typeof m.cellGroupId === "string" ? m.cellGroupId : "";
        const rawPrevGroupId =
          typeof m.previousGroupId === "string" ? m.previousGroupId : undefined;
        const rawTeams = Array.isArray(m.ministryTeamIds)
          ? (m.ministryTeamIds as string[])
          : [];
        const hadNewcomerTeamMinistry = rawTeams.includes("mt-newcomer");
        const cleanTeams = rawTeams.filter((tid) => tid !== "mt-newcomer");

        const newcomerStage: NewcomerStage | undefined =
          status === "새가족"
            ? m.newcomerStage === "보류·중단"
              ? "보류·중단"
              : "진행중"
            : undefined;

        return {
          id: typeof m.id === "string" ? m.id : `m-migrated-${idx}`,
          name: typeof m.name === "string" ? m.name : "이름없음",
          gender: m.gender === "여" ? "여" : "남",
          phone: typeof m.phone === "string" ? m.phone : "",
          role: (typeof m.role === "string"
            ? m.role
            : "성도") as Member["role"],
          // 은퇴 표시: 체크한 성도만 값이 있음 (없는 성도는 그대로 비워 둠)
          isRetired: m.isRetired === true ? true : undefined,
          registeredDate:
            typeof m.registeredDate === "string"
              ? m.registeredDate
              : "2024-01-01",
          referrer:
            typeof m.referrer === "string" && m.referrer.trim()
              ? m.referrer.trim()
              : undefined,
          status,
          newcomerStage,
          cellGroupId:
            status === "출석"
              ? rawCellGroupId ||
                // 교역자·미성년 자녀 등 목장 미배정 출석 성도는 미배정 그대로 유지
                (hadNewcomerTeamMinistry && !newcomerTeamRemoved
                  ? NEWCOMER_TEAM_GROUP_ID
                  : "")
              : "",
          previousGroupId:
            status === "장결자" ||
            status === "해외·기타" ||
            status === "소천" ||
            status === "이명/휴적"
              ? rawPrevGroupId || rawCellGroupId || undefined
              : rawPrevGroupId,
          ministryTeamIds: cleanTeams,
          birthDate: typeof m.birthDate === "string" ? m.birthDate : undefined,
          birthCalendar: m.birthCalendar === "음력" ? "음력" : "양력",
          email: typeof m.email === "string" ? m.email : undefined,
          address: typeof m.address === "string" ? m.address : undefined,
          residentId: normalizeResidentId(m.residentId),
          baptismType: (typeof m.baptismType === "string"
            ? m.baptismType
            : "미세례") as Member["baptismType"],
          baptismDate:
            typeof m.baptismDate === "string" ? m.baptismDate : undefined,
          familyLinks: Array.isArray(m.familyLinks)
            ? (m.familyLinks as FamilyLink[])
            : [],
          manualTrainings: Array.isArray(m.manualTrainings)
            ? (m.manualTrainings as ManualTrainingRecord[])
            : [],
          externalFamily: Array.isArray(m.externalFamily)
            ? (m.externalFamily as ExternalFamilyMember[]).filter(
                (f) =>
                  f &&
                  typeof f === "object" &&
                  typeof f.id === "string" &&
                  typeof f.name === "string" &&
                  f.name.trim() !== ""
              )
            : undefined,
          familyTreeStatus:
            m.familyTreeStatus === "타교회" ||
            m.familyTreeStatus === "미출석" ||
            m.familyTreeStatus === "비신자" ||
            m.familyTreeStatus === "미등록"
              ? (m.familyTreeStatus as Member["familyTreeStatus"])
              : undefined,
          groupHistory: Array.isArray(m.groupHistory)
            ? (m.groupHistory as MemberGroupHistoryEntry[])
            : [],
          deceasedDate:
            typeof m.deceasedDate === "string" ? m.deceasedDate : undefined,
          photoDataUrl:
            typeof m.photoDataUrl === "string" &&
            m.photoDataUrl.startsWith("data:image/")
              ? m.photoDataUrl
              : undefined,
          // 요람 공개 설정: 비어 있으면 그대로 비워 둠(= 공개)
          yoramVisible:
            typeof m.yoramVisible === "boolean" ? m.yoramVisible : undefined,
          yoramPhotoVisible:
            typeof m.yoramPhotoVisible === "boolean" ? m.yoramPhotoVisible : undefined,
          yoramPhoneVisible:
            typeof m.yoramPhoneVisible === "boolean" ? m.yoramPhoneVisible : undefined,
          yoramAddressVisible:
            typeof m.yoramAddressVisible === "boolean"
              ? m.yoramAddressVisible
              : undefined,
          household:
            typeof m.household === "string" && m.household
              ? m.household
              : `${typeof m.name === "string" ? m.name : "성도"} 가정`,
          pastoralNote:
            typeof m.pastoralNote === "string" ? m.pastoralNote : "",
          pastoralNoteUpdatedAt:
            typeof m.pastoralNoteUpdatedAt === "string"
              ? m.pastoralNoteUpdatedAt
              : getTodayISO(),
        };
      })
    : fallback.members;

  const rawSettings =
    obj.settings && typeof obj.settings === "object"
      ? (obj.settings as Partial<ChurchSettings>)
      : {};

  // 통장 2개 체제 (주통장 + 건축기금 통장) 정리 및 기존 깨진/불필요 통장 방어 마이그레이션
  const rawBankAccounts: BankAccount[] =
    Array.isArray(rawSettings.bankAccounts) &&
    rawSettings.bankAccounts.length > 0
      ? rawSettings.bankAccounts
      : INITIAL_SETTINGS.bankAccounts;

  const existingMain =
    rawBankAccounts.find(
      (a) =>
        a.id === "acc-main" ||
        a.isDefault ||
        a.name.includes("주통장") ||
        a.name.includes("헌금")
    ) ?? INITIAL_BANK_ACCOUNTS[0];

  const existingBuilding = rawBankAccounts.find(
    (a) =>
      a.isBuildingFund ||
      a.id === "acc-building" ||
      a.name.includes("건축기금")
  );

  // 4-2.31: 건축기금 통장은 삭제할 수 있음 → 저장본에 없으면 다시 만들지 않음(주통장만 남은 교회 지원).
  //         앱에서 `+ 통장 추가`로 만든 통장(id `acc-<숫자>`)은 정리 대상에서 빼고 그대로 보존.
  const normalizedMain: BankAccount = {
    ...INITIAL_BANK_ACCOUNTS[0],
    ...existingMain,
    id: existingMain.id || "acc-main",
    name:
      existingMain.name && !existingMain.name.includes("선교")
        ? existingMain.name === "헌금 계좌 (주통장)"
          ? "주통장 (헌금·운영 계좌)"
          : existingMain.name
        : "주통장 (헌금·운영 계좌)",
    isDefault: true,
    isBuildingFund: false,
  };
  const normalizedBuilding: BankAccount | null =
    existingBuilding && existingBuilding.id !== normalizedMain.id
      ? {
          ...INITIAL_BANK_ACCOUNTS[1],
          ...existingBuilding,
          isDefault: false,
          isBuildingFund: true,
        }
      : null;
  const userAddedAccounts: BankAccount[] = rawBankAccounts
    .filter(
      (a) =>
        a &&
        typeof a.id === "string" &&
        /^acc-\d+$/.test(a.id) &&
        a.id !== normalizedMain.id &&
        a.id !== normalizedBuilding?.id
    )
    .map((a) => ({
      ...a,
      name: typeof a.name === "string" && a.name.trim() ? a.name : "별도 통장",
      initialBalance: Number(a.initialBalance) || 0,
      isDefault: false,
    }));
  const normalizedBankAccounts: BankAccount[] = [
    normalizedMain,
    ...(normalizedBuilding ? [normalizedBuilding] : []),
    ...userAddedAccounts,
  ];

  const mainAccountId = normalizedBankAccounts[0].id;
  const validAccountIds = new Set(normalizedBankAccounts.map((a) => a.id));

  // 수입 항목 성격 3종 정규화 + 성물헌금·수련회 회비·기타수입 자동 보강
  const inferOfferingKind = (
    cat: OfferingCategoryItem
  ): OfferingCategoryKind => {
    if (
      cat.kind === "general" ||
      cat.kind === "non_donation" ||
      cat.kind === "sacred_item"
    ) {
      return cat.kind;
    }
    if (cat.id === "off-sacred" || cat.name.includes("성물")) {
      return "sacred_item";
    }
    if (
      cat.id === "off-interest" ||
      cat.id === "off-retreat" ||
      cat.id === "off-other-income" ||
      cat.name.includes("회비") ||
      cat.name.includes("기타수입") ||
      cat.name.includes("이자")
    ) {
      return "non_donation";
    }
    return "general";
  };

  const baseOfferingCats: OfferingCategoryItem[] = Array.isArray(
    rawSettings.offeringCategories
  )
    ? rawSettings.offeringCategories.map((c) => {
        const kind = inferOfferingKind(c);
        return normalizeOfferingCategory({ ...c }, kind);
      })
    : [...INITIAL_SETTINGS.offeringCategories];

  const baseExpenseCats: ExpenseCategoryItem[] = Array.isArray(
    rawSettings.expenseCategories
  )
    ? rawSettings.expenseCategories.map((ec) => {
        const seed = INITIAL_EXPENSE_CATEGORIES.find((s) => s.id === ec.id);
        const next: ExpenseCategoryItem = {
          ...ec,
          autoKeywords: Array.isArray(ec.autoKeywords)
            ? ec.autoKeywords
            : seed?.autoKeywords ?? [],
        };
        if (ec.isHidden === true) next.isHidden = true;
        else delete next.isHidden;
        return next;
      })
    : [...INITIAL_SETTINGS.expenseCategories];

  // 확정 계정 구조(수입 20 · 지출 8관 60) 1회 이관 — 기존 항목 id·예산은 이어받고, 확정 목록에 없는 옛 항목은 '숨김'으로 보존
  const needsStructureMigration =
    Array.isArray(rawSettings.offeringCategories) &&
    (typeof rawSettings.accountStructureVersion !== "number" ||
      rawSettings.accountStructureVersion < ACCOUNT_STRUCTURE_VERSION);
  const migratedCats = needsStructureMigration
    ? migrateCategoriesToConfirmedStructure(
        baseOfferingCats,
        baseExpenseCats,
        inferOfferingKind
      )
    : { offeringCategories: baseOfferingCats, expenseCategories: baseExpenseCats };
  // `주일헌금` → `주정헌금` 명칭 변경: 불러올 때마다 결정적·멱등 정규화 (ID·예산은 그대로)
  //  - 이미 다른 `주정헌금` 항목이 있으면 이름 중복을 피하려고 건드리지 않음
  const hasJujeongCat = migratedCats.offeringCategories.some(
    (c) => c.name.trim() === RENAMED_SUNDAY_OFFERING_NAME
  );
  const keepSundayName = rawSettings.keepSundayOfferingName === true;
  const normalizedOfferingCats = hasJujeongCat || keepSundayName
    ? migratedCats.offeringCategories
    : migratedCats.offeringCategories.map((c) =>
        c.name.trim() === LEGACY_SUNDAY_OFFERING_NAME
          ? { ...c, name: RENAMED_SUNDAY_OFFERING_NAME }
          : c
      );
  const normalizedExpenseCats = migratedCats.expenseCategories;

  const normalizeMethod = (rawMethod: unknown): OfferingMethod => {
    if (
      rawMethod === "계좌" ||
      rawMethod === "계좌헌금" ||
      rawMethod === "계좌이체"
    ) {
      return "계좌";
    }
    return "성전";
  };

  // 연도별 예산 보관: budgetYear가 없던 기존 저장소는 2026년 예산으로 보고,
  // 예전 '전년도 예산'(previousYear*) 값은 그 전해 보관본으로 1회 옮겨 둠 (기존 값은 그대로 유지)
  const hasStoredSettings = Array.isArray(rawSettings.offeringCategories);
  const normalizedBudgetYear = isValidBudgetYear(rawSettings.budgetYear)
    ? rawSettings.budgetYear
    : hasStoredSettings
    ? LEGACY_BUDGET_YEAR
    : getBudgetYear(INITIAL_SETTINGS);
  const normalizedBudgetsByYear = normalizeBudgetsByYear(
    rawSettings.budgetsByYear ??
      (hasStoredSettings
        ? undefined
        : INITIAL_SETTINGS.budgetsByYear),
    normalizedBudgetYear
  );
  if (
    rawSettings.budgetsByYear === undefined &&
    hasStoredSettings &&
    (rawSettings.previousYearOfferingBudgets ||
      rawSettings.previousYearExpenseBudgets)
  ) {
    const prevKey = String(normalizedBudgetYear - 1);
    if (!normalizedBudgetsByYear[prevKey]) {
      normalizedBudgetsByYear[prevKey] = normalizeBudgetsByYear(
        {
          [prevKey]: {
            offering: rawSettings.previousYearOfferingBudgets ?? {},
            expense: rawSettings.previousYearExpenseBudgets ?? {},
          },
        },
        normalizedBudgetYear
      )[prevKey];
    }
  }

  // `이자수입`+`기타수입` → `이자·기타수입` 통합: 항목·모든 연도 예산을 1회 합치고,
  //  예전 항목 ID로 저장된 거래는 아래에서 통합 항목으로 읽음 (금액·통장 변경 없음)
  const miscMerged = mergeMiscIncomeSettings(
    {
      offeringCategories: normalizedOfferingCats,
      budgetsByYear: normalizedBudgetsByYear,
      previousYearOfferingBudgets:
        rawSettings.previousYearOfferingBudgets ?? {},
    },
    rawSettings.miscIncomeMerge
  );
  const resolveMiscIncome = createMiscIncomeResolver(
    miscMerged.offeringCategories,
    miscMerged.miscIncomeMerge
  );

  const settings: ChurchSettings = {
    ...INITIAL_SETTINGS,
    ...rawSettings,
    budgetYear: normalizedBudgetYear,
    budgetsByYear: miscMerged.budgetsByYear,
    ...(rawSettings.lockedBudgetYears !== undefined
      ? { lockedBudgetYears: normalizeLockedBudgetYears(rawSettings.lockedBudgetYears) }
      : {}),
    miscIncomeMerge: miscMerged.miscIncomeMerge,
    yearlyOpeningBalances: normalizeYearlyOpeningBalances(
      rawSettings.yearlyOpeningBalances
    ),
    birthdayMessageTemplate:
      typeof rawSettings.birthdayMessageTemplate === "string" &&
      rawSettings.birthdayMessageTemplate.trim()
        ? rawSettings.birthdayMessageTemplate
        : DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE,
    supportingDocuments: Array.isArray(rawSettings.supportingDocuments)
      ? rawSettings.supportingDocuments
      : INITIAL_SETTINGS.supportingDocuments,
    bankAccounts: normalizedBankAccounts,
    offeringCategories: miscMerged.offeringCategories,
    expenseCategories: normalizedExpenseCats,
    accountStructureVersion: ACCOUNT_STRUCTURE_VERSION,
    previousYearOfferingBudgets: miscMerged.previousYearOfferingBudgets,
    previousYearExpenseBudgets:
      rawSettings.previousYearExpenseBudgets ?? {},
    registryName:
      typeof rawSettings.registryName === "string" &&
      rawSettings.registryName.trim()
        ? rawSettings.registryName
        : `${
            typeof rawSettings.shortName === "string" && rawSettings.shortName.trim()
              ? rawSettings.shortName
              : INITIAL_SETTINGS.shortName
          } 교적부`,
    viewerPastoralAccess: rawSettings.viewerPastoralAccess === true,
    memberRoles: normalizeMemberRoleItems(rawSettings.memberRoles),
  };

  const rawSnapshots: CellGroupYearSnapshot[] = Array.isArray(
    obj.groupSnapshots
  )
    ? (obj.groupSnapshots as CellGroupYearSnapshot[])
    : fallback.groupSnapshots;

  const groupSnapshots: CellGroupYearSnapshot[] = rawSnapshots.map((snap) => ({
    ...snap,
    groups: Array.isArray(snap.groups)
      ? snap.groups.map((grp) => ({
          ...grp,
          color: normalizeCellGroupColor(grp.color),
        }))
      : [],
  }));

  const normalizedOfferings: OfferingRecord[] = (
    Array.isArray(obj.offerings)
      ? (obj.offerings as OfferingRecord[])
      : fallback.offerings
  ).map((o) =>
    resolveMiscIncome({
      ...o,
      categoryName: renameLegacySundayOffering(o.categoryName, keepSundayName),
      method: normalizeMethod(o.method),
      accountId: validAccountIds.has(o.accountId) ? o.accountId : mainAccountId,
    })
  );

  const normalizedDeletedOfferings: DeletedOfferingRecord[] = (
    Array.isArray(obj.deletedOfferings)
      ? (obj.deletedOfferings as DeletedOfferingRecord[])
      : []
  ).map((d) => ({
    ...d,
    record: resolveMiscIncome({
      ...d.record,
      categoryName: renameLegacySundayOffering(d.record?.categoryName, keepSundayName),
      method: normalizeMethod(d.record?.method),
      accountId: validAccountIds.has(d.record?.accountId)
        ? d.record.accountId
        : mainAccountId,
    }),
  }));

  const normalizedExpenses: ExpenseRecord[] = (
    Array.isArray(obj.expenses)
      ? (obj.expenses as ExpenseRecord[])
      : fallback.expenses
  ).map((e) => ({
    ...e,
    accountId: validAccountIds.has(e.accountId) ? e.accountId : mainAccountId,
  }));

  const normalizedDeletedExpenses: DeletedExpenseRecord[] = (
    Array.isArray(obj.deletedExpenses)
      ? (obj.deletedExpenses as DeletedExpenseRecord[])
      : []
  ).map((d) => ({
    ...d,
    record: {
      ...d.record,
      accountId: validAccountIds.has(d.record?.accountId)
        ? d.record.accountId
        : mainAccountId,
    },
  }));

  const normalizedTemplates: RecurringExpenseTemplate[] = (
    Array.isArray(obj.recurringExpenseTemplates)
      ? (obj.recurringExpenseTemplates as RecurringExpenseTemplate[])
      : fallback.recurringExpenseTemplates
  ).map((t) =>
    normalizeRecurringTemplate({
      ...t,
      accountId: validAccountIds.has(t.accountId) ? t.accountId : mainAccountId,
    })
  );

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    cellGroups,
    groupSnapshots,
    ministryTeams,
    members,
    visitations: Array.isArray(obj.visitations)
      ? (obj.visitations as VisitationRecord[])
      : fallback.visitations,
    programs: sortPrograms(
      Array.isArray(obj.programs) ? (obj.programs as Program[]) : fallback.programs
    ),
    sundayMorningAttendance: Array.isArray(obj.sundayMorningAttendance)
      ? (obj.sundayMorningAttendance as SundayMorningAttendance[])
      : fallback.sundayMorningAttendance,
    afternoonSessions: Array.isArray(obj.afternoonSessions)
      ? (obj.afternoonSessions as AfternoonAttendanceSession[]).filter((s) => !isVisitorRow(s))
      : fallback.afternoonSessions,
    // 이전 버전 화면이 만든 백업·기기 보관본에는 방문자가 오후 출석 목록에 섞여 있을 수 있어 함께 골라냄
    attendanceVisitors: normalizeAttendanceVisitors(obj.afternoonSessions, obj.attendanceVisitors),
    externalDonors: (Array.isArray(obj.externalDonors)
      ? (obj.externalDonors as ExternalDonor[])
      : fallback.externalDonors
    ).map((d) =>
      d.residentId !== undefined
        ? { ...d, residentId: normalizeResidentId(d.residentId) }
        : d
    ),
    offerings: normalizedOfferings,
    deletedOfferings: normalizedDeletedOfferings,
    expenses: normalizedExpenses,
    deletedExpenses: normalizedDeletedExpenses,
    recurringExpenseTemplates: normalizedTemplates,
    receiptIssuances: (Array.isArray(obj.receiptIssuances)
      ? (obj.receiptIssuances as DonationReceiptIssuance[])
      : []
    ).map((r) =>
      r.finalContent && r.finalContent.residentId !== undefined
        ? {
            ...r,
            finalContent: {
              ...r.finalContent,
              residentId: normalizeResidentId(r.finalContent.residentId),
            },
          }
        : r
    ),
    verifiedOfferingDates:
      obj.verifiedOfferingDates &&
      typeof obj.verifiedOfferingDates === "object" &&
      !Array.isArray(obj.verifiedOfferingDates)
        ? (obj.verifiedOfferingDates as Record<string, string>)
        : {},
    leaderReports: Array.isArray(obj.leaderReports)
      ? (obj.leaderReports as LeaderReport[]).filter(
          (r) => r && typeof r.id === "string" && typeof r.text === "string"
        )
      : [],
    attendanceLocks: normalizeAttendanceLocks(obj.attendanceLocks),
    financeMonthLocks: normalizeFinanceMonthLocks(obj.financeMonthLocks),
    settings,
  };
}

function getReciprocalRelation(
  relation: FamilyRelation,
  sourceGender: Gender
): FamilyRelation {
  switch (relation) {
    case "배우자":
      return "배우자";
    case "부친":
    case "모친":
      return "자녀";
    case "자녀":
      return sourceGender === "여" ? "모친" : "부친";
    case "형제/자매":
      return "형제/자매";
    case "조부/조모":
      return "기타";
    default:
      return "기타";
  }
}

export function isEligibleForAttendance(status: MemberStatus): boolean {
  return (
    status !== "소천" &&
    status !== "이명/휴적" &&
    status !== "미정착(방문종료)"
  );
}

export function getNewcomerWeekCount(
  memberId: string,
  sundayMorningAttendance: SundayMorningAttendance[]
): number {
  let count = 0;
  for (const rec of sundayMorningAttendance) {
    if (rec.memberIds.includes(memberId)) {
      count += 1;
    }
  }
  return count;
}

export function formatNewcomerWeekLabel(weekCount: number): string {
  if (weekCount <= 0) return "새가족 첫 방문";
  return `새가족 ${weekCount}주차`;
}

export interface ConsecutiveAbsenceAlert {
  member: Member;
  consecutiveWeeks: number;
  lastAttendedDate: string | null;
}

export function getConsecutiveAbsences(
  members: Member[],
  sundayMorningAttendance: SundayMorningAttendance[],
  minWeeks = 2,
  options?: { includeAbsentees?: boolean }
): ConsecutiveAbsenceAlert[] {
  const includeAbsentees = options?.includeAbsentees ?? false;
  // 체크한 사람이 없는 주일은 아직 시작 전이므로 결석으로 세지 않음
  const sortedRecords = sundayMorningAttendance
    .filter((r) => r.memberIds.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (sortedRecords.length === 0) return [];

  const alerts: ConsecutiveAbsenceAlert[] = [];

  for (const member of members) {
    if (!isEligibleForAttendance(member.status)) continue;
    if (member.status === "장결자" && !includeAbsentees) continue;
    // 해외·기타(연 1~2회 방문)는 연속 결석 주의 알림 대상 아님
    if (member.status === "해외·기타") continue;
    if (member.status === "새가족" && member.newcomerStage === "보류·중단") {
      continue;
    }

    // 등록하기 전 주일은 결석으로 세지 않음 (등록일이 없거나 날짜 형식이 아니면 전체 기록 기준)
    const registeredDate = /^\d{4}-\d{2}-\d{2}$/.test(member.registeredDate ?? "")
      ? member.registeredDate
      : "";
    let streak = 0;
    let lastAttendedDate: string | null = null;

    for (const rec of sortedRecords) {
      if (rec.memberIds.includes(member.id)) {
        lastAttendedDate = rec.date;
        break;
      }
      if (rec.date >= registeredDate) streak += 1;
    }

    if (streak >= minWeeks) {
      alerts.push({
        member,
        consecutiveWeeks: streak,
        lastAttendedDate,
      });
    }
  }

  return alerts.sort((a, b) => b.consecutiveWeeks - a.consecutiveWeeks);
}

export interface UpcomingBirthdayAlert {
  member: Member;
  daysUntil: number;
  month: number;
  day: number;
  weekdayLabel: string; // 예: "수", "일"
  age: number | null; // 만 나이
}

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

function getDaysUntilMonthDay(
  today: Date,
  month: number,
  day: number
): number {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let target = new Date(today.getFullYear(), month - 1, day);
  if (target.getTime() < base.getTime()) {
    target = new Date(today.getFullYear() + 1, month - 1, day);
  }
  return Math.round(
    (target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function getUpcomingBirthdays(
  members: Member[],
  daysAhead = 14
): UpcomingBirthdayAlert[] {
  const today = parseISO(kstTodayISO());
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const list: UpcomingBirthdayAlert[] = [];

  for (const member of members) {
    if (!isEligibleForAttendance(member.status)) continue;
    if (!member.birthDate) continue;
    if (member.birthCalendar === "음력") continue;

    const parts = member.birthDate.split("-");
    if (parts.length !== 3) continue;
    const birthYear = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!month || !day) continue;

    const daysUntil = getDaysUntilMonthDay(today, month, day);
    if (daysUntil >= 0 && daysUntil <= daysAhead) {
      let target = new Date(today.getFullYear(), month - 1, day);
      if (target.getTime() < base.getTime()) {
        target = new Date(today.getFullYear() + 1, month - 1, day);
      }
      const weekdayLabel = WEEKDAY_KO[target.getDay()] ?? "";
      const age =
        birthYear >= 1900 && birthYear <= target.getFullYear()
          ? target.getFullYear() - birthYear
          : null;
      list.push({ member, daysUntil, month, day, weekdayLabel, age });
    }
  }

  return list.sort((a, b) => a.daysUntil - b.daysUntil);
}

export interface UpcomingMemorialAlert {
  member: Member;
  daysUntil: number;
  month: number;
  day: number;
  anniversaryYear: number;
  survivingFamily: Member[];
}

export function getUpcomingMemorials(
  members: Member[],
  daysAhead = 30,
  maxAnniversaryYears = 3
): UpcomingMemorialAlert[] {
  const today = parseISO(kstTodayISO());
  const list: UpcomingMemorialAlert[] = [];

  for (const member of members) {
    if (member.status !== "소천" || !member.deceasedDate) continue;
    const parts = member.deceasedDate.split("-");
    if (parts.length !== 3) continue;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!year || !month || !day) continue;

    const daysUntil = getDaysUntilMonthDay(today, month, day);
    if (daysUntil >= 0 && daysUntil <= daysAhead) {
      const targetYear =
        new Date(today.getFullYear(), month - 1, day).getTime() <
        new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate()
        ).getTime()
          ? today.getFullYear() + 1
          : today.getFullYear();

      const anniversaryYear = Math.max(1, targetYear - year);
      // 소천일 기준 3년 이내(1~3주기)만 대시보드 기일 알림에 표시 (4주기 이상 자동 제외)
      if (anniversaryYear > maxAnniversaryYears) continue;

      const linkedIds = new Set<string>(
        member.familyLinks.map((fl) => fl.memberId)
      );
      for (const other of members) {
        if (other.familyLinks.some((fl) => fl.memberId === member.id)) {
          linkedIds.add(other.id);
        }
      }

      const survivingFamily = members.filter(
        (m) => linkedIds.has(m.id) && m.status !== "소천"
      );

      list.push({
        member,
        daysUntil,
        month,
        day,
        anniversaryYear,
        survivingFamily,
      });
    }
  }

  return list.sort((a, b) => a.daysUntil - b.daysUntil);
}

export interface MemberLessonStamp {
  lessonNumber: number;
  title: string;
  completed: boolean;
  date: string | null;
  /** 이 도장이 찍힌 기록의 예배 구분 (`program` = 예배와 따로 기록) */
  serviceType?: string;
}

export interface AfternoonDateSummary {
  /** 성도 + 방문자 인원 */
  count: number;
  /** 그중 방문자 */
  visitorCount: number;
  memberIds: string[];
  /** none = 기록 없음(누락) · off = 오후예배 없음(휴회) */
  mode: "program" | "general" | "none" | "off";
  label: string;
  shortLabel: string;
  /** mode "off"일 때 사유 (없으면 빈 문자열) */
  offReason?: string;
  programId?: string;
  lessonNumber?: number;
}

/**
 * 특정 날짜의 오후예배·양육과정 출석을 성도 ID 중복 제거 기준으로 100% 통일 집계
 */
export function getAfternoonDateSummary(
  date: string,
  afternoonSessions: AfternoonAttendanceSession[],
  programs: Program[],
  eligibleIds?: Set<string>,
  /** 화면 호칭 치환 (보조 예배 이름) — 과정 이름에는 적용하지 않음 */
  tx: LabelText = (text) => text,
  /** 그날 보조 예배 방문자 수 (`countVisitors`) — 휴회한 날에는 더하지 않음 */
  visitorCount = 0
): AfternoonDateSummary {
  const sameDay = secondaryServiceSessions(afternoonSessions).filter(
    (s) => s.date === date && s.memberIds.length > 0
  );
  const idSet = new Set<string>();
  for (const s of sameDay) {
    for (const id of s.memberIds) {
      if (!eligibleIds || eligibleIds.has(id)) {
        idSet.add(id);
      }
    }
  }
  const memberIds = Array.from(idSet);
  const offReason = getAfternoonOffMap(afternoonSessions).get(date);
  if (offReason !== undefined) {
    return {
      count: 0,
      visitorCount: 0,
      memberIds: [],
      mode: "off",
      label: offReason ? afternoonOffNote(offReason) : tx(afternoonOffNote("")),
      shortLabel: tx(AFTERNOON_OFF_LABEL),
      offReason,
    };
  }
  if (visitorCount === 0 && (sameDay.length === 0 || memberIds.length === 0)) {
    return {
      count: 0,
      visitorCount: 0,
      memberIds: [],
      mode: "none",
      label: "기록 없음",
      shortLabel: "기록 없음",
    };
  }

  const progSession = sameDay.find((s) => s.type === "program");
  if (progSession) {
    const prog = programs.find((p) => p.id === progSession.programId);
    const lessonObj = prog?.lessons.find(
      (l) => l.number === progSession.lessonNumber
    );
    const baseTitle = `${prog?.shortTitle ?? "양육 과정"} ${
      progSession.lessonNumber ?? ""
    }강`.trim();
    return {
      count: memberIds.length + visitorCount,
      visitorCount,
      memberIds,
      mode: "program",
      label: lessonObj ? `${baseTitle} · ${lessonObj.title}` : baseTitle,
      shortLabel: baseTitle,
      programId: progSession.programId,
      lessonNumber: progSession.lessonNumber,
    };
  }

  const genSession = sameDay.find((s) => s.type === "general");
  const genTitle = tx(genSession?.title || "일반 오후예배");
  return {
    count: memberIds.length + visitorCount,
    visitorCount,
    memberIds,
    mode: "general",
    label: genTitle,
    shortLabel: genTitle,
  };
}

export function getMemberProgramStamps(
  memberId: string,
  program: Program,
  afternoonSessions: AfternoonAttendanceSession[]
): MemberLessonStamp[] {
  const programSessions = afternoonSessions
    .filter((s) => s.type === "program" && s.programId === program.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  return program.lessons.map((lesson) => {
    const matched = programSessions.find(
      (s) =>
        s.lessonNumber === lesson.number && s.memberIds.includes(memberId)
    );
    return {
      lessonNumber: lesson.number,
      title: lesson.title,
      completed: Boolean(matched),
      date: matched ? matched.date : null,
      serviceType: matched?.serviceType,
    };
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[1].padStart(2, "0")}.${parts[2].padStart(2, "0")}`;
}

export function formatDotDate(dateStr: string): string {
  if (!dateStr) return "";
  return dateStr.replaceAll("-", ".");
}

export function formatDateWithWeekday(dateStr: string): string {
  if (!dateStr) return "";
  const dot = formatDotDate(dateStr);
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dot;
  const days = ["주일", "월", "화", "수", "목", "금", "토"];
  return `${dot} (${days[d.getDay()]})`;
}

export function formatKoreanDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[0]}년 ${Number(parts[1])}월 ${Number(parts[2])}일`;
}

/** 오늘 날짜 (한국 시간) */
export function getTodayISO(): string {
  return kstTodayISO();
}

export function formatKRW(amount: number): string {
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

export function formatBirthdayMessage(
  template: string | undefined,
  member: Pick<Member, "name" | "role">,
  churchShortName = "우리교회"
): string {
  const base =
    template && template.trim()
      ? template.trim()
      : DEFAULT_BIRTHDAY_MESSAGE_TEMPLATE;
  return base
    .replaceAll("{이름}", member.name)
    .replaceAll("{직분}", member.role)
    .replaceAll("{교회명}", churchShortName)
    .replace(/\s{2,}/g, " ");
}

export function buildBirthdaySmsHref(phone: string, body: string): string {
  const cleanPhone = phone.replace(/[^\d+]/g, "");
  const encoded = encodeURIComponent(body);
  const isIOS =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/i.test(navigator.userAgent);
  return isIOS
    ? `sms:${cleanPhone}&body=${encoded}`
    : `sms:${cleanPhone}?body=${encoded}`;
}

export interface BankAccountBalanceInfo {
  account: BankAccount;
  totalIn: number;
  totalOut: number;
  currentBalance: number;
}

/** orderedIds 에 든 항목들이 차지하던 자리에 새 순서대로 다시 채움 (다른 항목 위치는 그대로) */
export function reorderWithinSlots<T extends { id: string }>(
  list: T[],
  orderedIds: string[]
): T[] {
  const byId = new Map(list.map((item) => [item.id, item]));
  const queue = Array.from(new Set(orderedIds))
    .map((id) => byId.get(id))
    .filter((item): item is T => Boolean(item));
  const moving = new Set(queue.map((item) => item.id));
  let i = 0;
  let changed = false;
  const next = list.map((item) => {
    if (!moving.has(item.id)) return item;
    const replacement = queue[i++];
    if (replacement !== item) changed = true;
    return replacement;
  });
  return changed ? next : list;
}

/** 같은 대분류끼리 붙여 정렬 (대분류 순서 = 처음 나온 순서) — 화면마다 묶는 방식이 달라도 순서가 같게 */
function groupContiguous(list: ExpenseCategoryItem[]): ExpenseCategoryItem[] {
  const groups = new Map<string, ExpenseCategoryItem[]>();
  for (const c of list) {
    const items = groups.get(c.groupName);
    if (items) items.push(c);
    else groups.set(c.groupName, [c]);
  }
  const next = Array.from(groups.values()).flat();
  return next.every((c, i) => c === list[i]) ? list : next;
}

export function isBuildingFundAccount(account: BankAccount): boolean {
  return Boolean(
    account.isBuildingFund ||
      account.id === "acc-building" ||
      account.name.includes("건축기금")
  );
}

export function getOfferingCategoryKind(
  cat: Pick<OfferingCategoryItem, "id" | "name" | "kind"> | undefined | null
): OfferingCategoryKind {
  if (!cat) return "general";
  if (
    cat.kind === "general" ||
    cat.kind === "non_donation" ||
    cat.kind === "sacred_item"
  ) {
    return cat.kind;
  }
  if (cat.id === "off-sacred" || cat.name.includes("성물")) {
    return "sacred_item";
  }
  if (
    cat.id === "off-interest" ||
    cat.id === "off-retreat" ||
    cat.id === "off-other-income" ||
    cat.name.includes("회비") ||
    cat.name.includes("기타수입") ||
    cat.name.includes("이자")
  ) {
    return "non_donation";
  }
  return "general";
}

export function isOfferingReceiptEligible(
  offering: Pick<
    OfferingRecord,
    "donorType" | "amount" | "categoryId" | "categoryName"
  >,
  offeringCategories: OfferingCategoryItem[]
): boolean {
  if (offering.donorType === "anonymous") return false;
  if (offering.amount <= 0) return false; // 0원 헌물 성물헌금은 영수증 금액 집계 제외
  // 항목 ID를 먼저 보고(이름을 어떻게 바꿔도 성격 유지), 지워진 항목만 이름으로 찾음
  const cat =
    offeringCategories.find((c) => c.id === offering.categoryId) ??
    offeringCategories.find((c) => c.name === offering.categoryName);
  const kind = getOfferingCategoryKind(
    cat ?? { id: offering.categoryId, name: offering.categoryName }
  );
  return kind !== "non_donation";
}

export function getDefaultBankAccountId(bankAccounts: BankAccount[]): string {
  return (
    bankAccounts.find((a) => !isBuildingFundAccount(a) && a.isDefault)?.id ??
    bankAccounts.find((a) => !isBuildingFundAccount(a))?.id ??
    bankAccounts[0]?.id ??
    "acc-main"
  );
}

/** 연초 확정 이월금이 적용되는 주통장 (건축기금이 아닌 기본 통장) */
function findPrimaryOperatingAccount(bankAccounts: BankAccount[]): BankAccount | undefined {
  return (
    bankAccounts.find((a) => !isBuildingFundAccount(a) && a.isDefault) ??
    bankAccounts.find((a) => !isBuildingFundAccount(a)) ??
    bankAccounts[0]
  );
}

export function getBankAccountBalances(
  bankAccounts: BankAccount[],
  offerings: OfferingRecord[],
  expenses: ExpenseRecord[],
  yearlyOpeningBalances?: YearlyOpeningBalances
): BankAccountBalanceInfo[] {
  const primaryId = findPrimaryOperatingAccount(bankAccounts)?.id;
  const today = todayISOForBalance();
  return bankAccounts.map((account) => {
    const totalIn = offerings
      .filter((o) => o.accountId === account.id)
      .reduce((acc, o) => acc + o.amount, 0);
    const totalOut = expenses
      .filter((e) => e.accountId === account.id)
      .reduce((acc, e) => acc + e.amount, 0);
    // 주통장: 연초 확정 이월금이 있으면 가장 최근 확정 연도부터 계산 (과거 연도 오차 미반영)
    const currentBalance =
      account.id === primaryId
        ? computeOperatingBalance({
            initialBalance: account.initialBalance,
            yearlyOpeningBalances,
            offerings,
            expenses,
            include: (id) => id === account.id,
            anchorLimit: today,
          }).balance
        : account.initialBalance + totalIn - totalOut;
    return {
      account,
      totalIn,
      totalOut,
      currentBalance,
    };
  });
}

/**
 * 실시간 운영 잔액은 별도 건축기금 통장을 제외하고 오직 '주통장'만 계산
 */
export function getOperatingBalanceInfo(
  bankAccounts: BankAccount[],
  offerings: OfferingRecord[],
  expenses: ExpenseRecord[],
  yearlyOpeningBalances?: YearlyOpeningBalances
): {
  primaryAccount: BankAccountBalanceInfo | null;
  buildingFundAccount: BankAccountBalanceInfo | null;
  operatingBalance: number;
  buildingFundBalance: number;
} {
  const all = getBankAccountBalances(
    bankAccounts,
    offerings,
    expenses,
    yearlyOpeningBalances
  );
  const primaryAccount =
    all.find((b) => !isBuildingFundAccount(b.account) && b.account.isDefault) ??
    all.find((b) => !isBuildingFundAccount(b.account)) ??
    all[0] ??
    null;
  const buildingFundAccount =
    all.find((b) => isBuildingFundAccount(b.account)) ?? null;
  return {
    primaryAccount,
    buildingFundAccount,
    operatingBalance: primaryAccount?.currentBalance ?? 0,
    buildingFundBalance: buildingFundAccount?.currentBalance ?? 0,
  };
}

export type MemberUpsertPayload = Omit<
  Member,
  "id" | "pastoralNote" | "pastoralNoteUpdatedAt"
> & {
  pastoralNote?: string;
};

export interface LocalSnapshotSummary {
  members: number;
  visitations: number;
  offerings: number;
  expenses: number;
  attendanceRecords: number;
}

/** 이 브라우저 localStorage 에 저장된 로컬 데이터를 정규화해 읽습니다 (없으면 null) */
export function readLocalStoreSnapshot(): ChurchStoreData | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    return normalizeStoreData(JSON.parse(saved));
  } catch {
    return null;
  }
}

/**
 * 로컬 스냅샷에 앱 기본 가상 샘플(체험용 성도·헌금·외부 헌금자)이 섞여 있는지
 *  - 클라우드 운영 장부에 샘플이 업로드되지 않도록 '로컬 데이터 클라우드 업로드'를 막는 데 사용
 *  - 실데이터 ID(다른 프로그램에서 옮긴 자료 등)는 샘플 ID(m-01, ext-01, 시드 헌금 ID)와 겹치지 않음
 */
export function snapshotContainsSampleData(data: ChurchStoreData): boolean {
  const memberIds = new Set(INITIAL_MEMBERS.map((m) => m.id));
  const offeringIds = new Set(INITIAL_OFFERINGS.map((o) => o.id));
  const donorIds = new Set(INITIAL_EXTERNAL_DONORS.map((d) => d.id));
  return (
    data.members.some((m) => memberIds.has(m.id)) ||
    data.offerings.some((o) => offeringIds.has(o.id)) ||
    data.externalDonors.some((d) => donorIds.has(d.id))
  );
}

export function summarizeStoreData(data: ChurchStoreData): LocalSnapshotSummary {
  return {
    members: data.members.length,
    visitations: data.visitations.length,
    offerings: data.offerings.length,
    expenses: data.expenses.length,
    attendanceRecords: data.sundayMorningAttendance.length,
  };
}

/** 외부 헌금자 → 성도 합치기 결과 */
export interface ExternalDonorMergeResult {
  ok: boolean;
  message: string;
  movedCount: number;
  movedSum: number;
  /** 확인 잠금된 달 (있으면 ok=false, 해제 후 진행) */
  lockedMonths: string[];
  lockedCount: number;
  /** 성도 정보에 보충한 항목 라벨 (연락처·이메일·주소·주민등록번호) */
  filledFields: string[];
  /** 권한이 없어 보충하지 못한 항목 */
  skippedFields: string[];
}

export interface CloudStatusInfo extends CloudSyncState {
  /** 지금 다시 저장 */
  retry: () => void;
  pullNow: () => Promise<void>;
  /** 이전 접속에서 저장되지 못한 임시 보관분을 다시 저장 */
  applyRecovery: () => void;
  /** 이전 접속의 임시 보관분 버리기 */
  discardRecovery: () => void;
  /** 미전송 변경분을 버리고 서버 데이터로 다시 불러오기 */
  discardPendingAndReload: () => Promise<void>;
}

export interface FinanceAuditQuery {
  /** YYYY-MM-DD (작업 일시 기준, 포함) */
  from: string;
  to: string;
}

export type CloudRestoreSource = {
  label: string;
  /** 백업 시점 ISO (모르면 null) */
  backupTime: string | null;
  jsonText: string;
};

export type CloudRestorePrepareResult =
  | { ok: true; plan: CloudRestorePlan }
  | { ok: false; message: string };

export interface CloudRestoreExecuteResult {
  ok: boolean;
  message: string;
  /** 비교 이후 서버가 바뀌어 다시 확인이 필요한 경우 새 계획 */
  replan?: CloudRestorePlan;
}

export interface LeaderReportInput {
  date: string;
  groupId: string;
  memberId?: string;
  kind: LeaderReportKind;
  text: string;
}

export interface ChurchStoreContextValue extends ChurchStoreData {
  isHydrated: boolean;
  // 4-2단계: 데이터 모드 · 권한 · 클라우드 동기화
  dataMode: DataMode;
  access: AccessInfo;
  cloud: CloudStatusInfo;
  saveLeaderReport: (input: LeaderReportInput) => void;
  deleteLeaderReport: (id: string) => void;
  migrateLocalToCloud: (
    onProgress?: (p: UploadProgress) => void
  ) => Promise<{ ok: boolean; message: string }>;
  // 보안 패치: 월별 확인 잠금 · 재정 감사 로그 · 클라우드 안전 복원
  isFinanceDateLocked: (date: string) => boolean;
  /** 잠긴 달이 포함되면 안내 토스트를 띄우고 true 반환 (입력 전 확인용) */
  guardFinanceDates: (dates: string[]) => boolean;
  setFinanceMonthLock: (
    month: string,
    locked: boolean
  ) => { ok: boolean; message: string };
  fetchFinanceAuditLogs: (query: FinanceAuditQuery) => Promise<{
    ok: boolean;
    logs: FinanceAuditLog[];
    message?: string;
  }>;
  prepareCloudRestore: (
    source: CloudRestoreSource
  ) => Promise<CloudRestorePrepareResult>;
  executeCloudRestore: (
    plan: CloudRestorePlan,
    mode: RestoreMode,
    source: CloudRestoreSource
  ) => Promise<CloudRestoreExecuteResult>;
  // Members
  addMember: (member: MemberUpsertPayload) => Member;
  /** CSV 일괄 등록 — 검증을 마친 새 성도 여러 명을 한 번에 추가 (기존 성도는 가족 연결만 추가) */
  addMembersBulk: (inputs: MemberBulkInput[]) => void;
  updateMember: (id: string, patch: Partial<Member>) => void;
  deleteMember: (id: string) => void;
  returnMemberToActive: (memberId: string) => void;
  setNewcomerStage: (memberId: string, stage: NewcomerStage) => void;
  completeNewcomerGraduation: (
    memberId: string,
    targetCellGroupId: string
  ) => void;
  addManualTraining: (
    memberId: string,
    record: Omit<ManualTrainingRecord, "id">
  ) => void;
  deleteManualTraining: (memberId: string, recordId: string) => void;
  updateFamilyAddresses: (memberIds: string[], address: string) => void;
  /** 직분 일괄 변경 (직분 삭제·이름 변경 시 해당 성도들을 다른 직분으로 옮김) */
  reassignMemberRole: (fromRole: string, toRole: string) => void;
  /** 직분 이름·교역자 구분 수정 — 이름이 바뀌면 그 직분의 성도도 새 이름으로 함께 변경 (같은 이름이 이미 있으면 무시) */
  updateMemberRoleItem: (name: string, next: MemberRoleItem) => void;
  // Pastoral
  updatePastoralNote: (memberId: string, note: string) => void;
  addVisitation: (input: {
    memberId: string;
    date: string;
    type: VisitationType;
    memo: string;
    pinned?: boolean;
  }) => VisitationRecord;
  updateVisitation: (
    id: string,
    patch: Partial<Pick<VisitationRecord, "date" | "type" | "memo" | "pinned">>
  ) => void;
  toggleVisitationPin: (id: string) => void;
  deleteVisitation: (id: string) => void;
  // Attendance
  toggleSundayMorningAttendance: (date: string, memberId: string) => void;
  toggleAfternoonAttendance: (params: {
    date: string;
    type: "general" | "program";
    programId?: string;
    lessonNumber?: number;
    memberId: string;
    /** 기본 integrated(통합). 분리 운영에서는 service·program 이 서로의 기록을 건드리지 않음 */
    track?: AttendanceTrack;
  }) => void;
  switchAfternoonDateMode: (params: {
    date: string;
    targetType: "general" | "program";
    programId?: string;
    lessonNumber?: number;
    track?: AttendanceTrack;
  }) => void;
  /** 오후예배 없음(휴회) 기록·사유 수정·해제. 기록하면 그날 오후예배 출석은 비워짐 (오전·다른 날짜는 그대로) */
  setAfternoonOff: (params: {
    date: string;
    off: boolean;
    reason?: string;
    track?: Exclude<AttendanceTrack, "program">;
  }) => void;
  /** 이름을 적은 방문자 추가 (교적에는 등록하지 않음). 출석 완료·휴회 날짜에는 무시 */
  addAttendanceVisitors: (params: {
    date: string;
    service: VisitorService;
    names: string[];
  }) => void;
  /** 이름을 모르는 방문자 인원수 (0이면 기록을 지움) */
  setAnonymousVisitors: (params: {
    date: string;
    service: VisitorService;
    count: number;
  }) => void;
  removeAttendanceVisitor: (id: string) => void;
  /** 출석 완료(잠금)·해제. groupId 를 주면 그 목장의 주일 오전 출석만 (목장 리더) */
  setAttendanceLock: (params: {
    date: string;
    service: AttendanceService;
    groupId?: string;
    locked: boolean;
  }) => void;
  // Groups
  addCellGroup: (input: Omit<CellGroup, "id">) => void;
  reorderCellGroups: (orderedIds: string[]) => void;
  updateCellGroup: (id: string, patch: Partial<CellGroup>) => void;
  /** 일반 목장 삭제 — 새가족 전용 목장은 지우지 않고 isHidden 으로 숨김 */
  deleteCellGroup: (id: string) => void;
  /** 숨긴(미운영) 새가족 전용 목장 — cellGroups 에는 들어 있지 않음 */
  hiddenCellGroups: HiddenGroupInfo[];
  /** 예전 버전에서 삭제한 새가족팀을 기본값(리더 미정)으로 다시 만들기 — 이미 있으면 아무 것도 하지 않음 */
  restoreNewcomerTeam: () => void;
  saveGroupYearSnapshot: (year: number) => void;
  bulkAssignCellGroups: (
    assignments: Record<string, string>,
    leaderByGroupId?: Record<string, string>
  ) => void;
  addMinistryTeam: (input: Omit<MinistryTeam, "id">) => void;
  /** 사역팀 이름·분야 수정 — 성도는 팀 ID로 연결되어 있어 배정이 그대로 유지됨 */
  updateMinistryTeam: (id: string, patch: Partial<Pick<MinistryTeam, "name" | "category">>) => void;
  /** 사역팀 순서 변경 (전체 ID 순서) — sortOrder 를 0,1,2… 로 다시 매김 */
  reorderMinistryTeams: (orderedIds: string[]) => void;
  deleteMinistryTeam: (id: string) => void;
  // Programs
  addProgram: (input: {
    title: string;
    shortTitle?: string;
    description?: string;
    totalLessons: number;
    status: Program["status"];
  }) => void;
  updateProgram: (
    id: string,
    patch: Partial<
      Pick<
        Program,
        "title" | "shortTitle" | "description" | "totalLessons" | "status" | "lessons"
      >
    >
  ) => void;
  /** 과정 순서 변경 (전체 ID 순서) — sortOrder 를 0,1,2… 로 매김 */
  reorderPrograms: (orderedIds: string[]) => void;
  deleteProgram: (id: string) => void;
  // Settings
  updateSettings: (patch: Partial<ChurchSettings>) => void;
  updateSupportingDocument: (
    slotId: string,
    patch: Partial<SupportingDocumentSlot>
  ) => void;
  addSupportingDocumentSlot: (label: string) => void;
  deleteSupportingDocumentSlot: (slotId: string) => void;
  addOfferingCategory: (item: Omit<OfferingCategoryItem, "id">) => void;
  updateOfferingCategory: (
    id: string,
    patch: Partial<OfferingCategoryItem>
  ) => void;
  deleteOfferingCategory: (id: string) => void;
  /**
   * 수입 항목(기타 수입) 이름 수정 — 설정 + 거래 내역·휴지통의 항목명을 함께 바꿈.
   * 연도별 예산은 항목 ID로 연결되어 자동으로 따라가고, 확인 잠금된 달의 거래는 저장된 값은 두고
   * 화면에서만 새 이름으로 보임(withCurrentCategoryNames).
   */
  renameOfferingCategory: (
    id: string,
    newName: string
  ) => { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string };
  /** 수입 항목 순서 변경: 넘긴 항목들끼리만 자리를 바꾸고 나머지 항목의 위치는 그대로 */
  reorderOfferingCategories: (orderedIds: string[]) => void;
  addExpenseCategory: (item: Omit<ExpenseCategoryItem, "id">) => void;
  updateExpenseCategory: (
    id: string,
    patch: Partial<ExpenseCategoryItem>
  ) => void;
  deleteExpenseCategory: (id: string) => void;
  /** 지출 세부 항목 순서 변경 (같은 대분류 안) — 예산 편성·지출 입력·통계·보고서·회의용 양식에 같은 순서로 반영 */
  reorderExpenseCategories: (orderedIds: string[]) => void;
  /** 지출 대분류 순서 변경 (넘긴 대분류 이름 순서대로) */
  reorderExpenseGroups: (orderedGroupNames: string[]) => void;
  renameExpenseGroup: (oldGroupName: string, newGroupName: string) => void;
  /**
   * 지출 중분류 이름 수정 (표기 다듬기) — 분류 체계 + 지출 내역·휴지통의 항목명 + 예전 항목명을 제목으로 쓰던 고정 지출을 함께 바꿈.
   * 예산표(연도별 보관본 포함)·고정 지출 템플릿·자주 쓰는 지출은 항목 ID로 연결되어 자동으로 따라감.
   * 확인 잠금된 달의 지출은 서버 잠금과 맞춰 저장된 값은 두고, 화면에서만 새 이름으로 보임(withCurrentCategoryNames).
   * groupName: 대분류도 함께 옮길 때 같은 이름이 있는지 확인할 대분류 (없으면 지금 대분류)
   */
  renameExpenseCategory: (
    id: string,
    newName: string,
    groupName?: string
  ) => { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string };
  deleteExpenseGroup: (groupName: string) => void;
  /**
   * 지출 중분류의 소속 대분류 변경 — 대상 대분류 맨 아래로 옮기고 지출 내역·휴지통의 대분류명을 함께 바꿈.
   * 연도별 예산·고정 지출은 항목 ID로 연결되어 그대로 따라가고, 확인 잠금된 달은 화면에서만 새 대분류로 보임.
   * newName: 이름도 함께 바꿀 때 대상 대분류에 같은 이름이 있는지 확인할 새 이름
   */
  moveExpenseCategory: (
    id: string,
    toGroupName: string,
    newName?: string
  ) => { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string };
  /**
   * 연도별 예산 저장 — 예산을 쓰는 유일한 통로. 바뀐 항목의 이전 → 변경 금액을 재정 변경 이력에 남김.
   * 쓰기 권한이 없으면 false
   */
  saveYearBudgets: (year: number, patch: BudgetPatch) => boolean;
  /** 연도별 예산 확정 잠금 / 해제 */
  setBudgetYearLock: (year: number, locked: boolean) => boolean;
  /** 차기 예산안 확정: targetYear 예산으로 저장 (기준 연도 예산은 연도별 보관본으로 그대로 남음) */
  applySimulatedBudgets: (
    offeringBudgets: Record<string, number>,
    expenseBudgets: Record<string, number>,
    targetYear: number
  ) => boolean;
  // Receipt Issuances (3-2단계)
  recordReceiptIssuance: (input: {
    year: number;
    donorKey: string;
    donorType: "member" | "external";
    memberId?: string;
    externalDonorId?: string;
    donorName: string;
    channel: IssuedReceiptChannel;
    totalAmountSnapshot: number;
    emailedTo?: string;
    attachedDocNames?: string[];
    /** 출력 직전 직접 수정 발급 (원본 장부는 그대로) */
    kind?: "standard" | "edited";
    finalContent?: ReceiptFinalContent;
    originalDonorName?: string;
    originalAmount?: number;
    /** 감사 로그 비교용 (원문은 로그에 남기지 않음) */
    originalResidentId?: string;
    /** 사용자가 정한 일련번호 `YYYY-NNNN` (없으면 기존 번호 또는 발급 연도 다음 번호) */
    serialNumber?: string;
  }) => DonationReceiptIssuance;
  /** 헌금 장부와 무관한 수기 영수증 1장 발급 (장부·통장 잔액에 합산되지 않음) */
  createManualReceipt: (input: {
    year: number;
    donorType: "member" | "external";
    memberId?: string;
    externalDonorId?: string;
    linkedDonorKey?: string;
    finalContent: ReceiptFinalContent;
    emailedTo?: string;
    /** 사용자가 정한 일련번호 `YYYY-NNNN` (없으면 발급 연도 다음 번호) */
    serialNumber?: string;
  }) => DonationReceiptIssuance | null;
  deleteManualReceipt: (id: string) => void;
  /** 이미 발급된 영수증의 일련번호만 고치기 (수기 영수증 재출력 화면) */
  updateReceiptSerialNumber: (id: string, serialNumber: string) => boolean;
  recordReceiptIssuancesBulk: (
    year: number,
    entries: {
      donorKey: string;
      donorType: "member" | "external";
      memberId?: string;
      externalDonorId?: string;
      donorName: string;
      channel: IssuedReceiptChannel;
      totalAmountSnapshot: number;
    }[]
  ) => void;
  clearReceiptIssuance: (year: number, donorKey: string) => void;
  // Bank Accounts
  addBankAccount: (item: Omit<BankAccount, "id">) => void;
  updateBankAccount: (id: string, patch: Partial<BankAccount>) => void;
  /** 연초 확정 이월금(주통장) 설정 — amount가 null이면 해제(자동 이월로 복귀) */
  setYearlyOpeningBalance: (year: number, amount: number | null) => void;
  deleteBankAccount: (id: string) => void;
  // Offerings & External Donors
  addOffering: (input: Omit<OfferingRecord, "id" | "createdAt">) => OfferingRecord;
  addOfferingsBulk: (inputs: Omit<OfferingRecord, "id" | "createdAt">[]) => void;
  /** 반영되면 true (잠긴 달·권한 차단 시 false) */
  updateOffering: (id: string, patch: Partial<OfferingRecord>) => boolean;
  deleteOffering: (id: string) => void;
  softDeleteOffering: (id: string, reason: string) => void;
  toggleOfferingDateVerified: (date: string) => void;
  restoreOffering: (offeringId: string) => void;
  permanentlyDeleteOffering: (offeringId: string) => void;
  addExternalDonor: (input: Omit<ExternalDonor, "id" | "createdAt">) => ExternalDonor;
  /** 이름을 바꾸면 연결된 헌금 표기도 동기화 — 바뀐 건수·확인 잠금으로 유지된 건수 반환 */
  updateExternalDonor: (
    id: string,
    patch: Partial<ExternalDonor>
  ) => { renamedCount: number; lockedKept: number };
  /** 올해 헌금 기록이 있으면 삭제 차단 (ok=false + 안내 문구) */
  deleteExternalDonor: (id: string) => { ok: boolean; message: string };
  /** 외부 헌금자 → 우리 교회 성도로 합치기(헌금 기록 이관 + 빈 연락처 보충 + 주소록 정리 + 감사 로그) */
  mergeExternalDonorIntoMember: (
    donorId: string,
    memberId: string
  ) => ExternalDonorMergeResult;
  // Expenses & Recurring Templates
  addExpense: (input: Omit<ExpenseRecord, "id" | "createdAt">) => ExpenseRecord;
  addExpensesBulk: (inputs: Omit<ExpenseRecord, "id" | "createdAt">[]) => void;
  /** 반영되면 true (잠긴 달·권한 차단 시 false) */
  updateExpense: (id: string, patch: Partial<ExpenseRecord>) => boolean;
  deleteExpense: (id: string) => void;
  softDeleteExpense: (id: string, reason: string) => void;
  restoreExpense: (expenseId: string) => void;
  permanentlyDeleteExpense: (expenseId: string) => void;
  addRecurringTemplate: (input: Omit<RecurringExpenseTemplate, "id">) => void;
  updateRecurringTemplate: (
    id: string,
    patch: Partial<Omit<RecurringExpenseTemplate, "id">>
  ) => void;
  deleteRecurringTemplate: (id: string) => void;
  // Backup / Restore / Reset + 시점별 자동 스냅샷 백업
  autoBackups: AutoBackupEntry[];
  createManualBackupSnapshot: (label?: string) => void;
  restoreFromAutoBackup: (backupId: string) => { ok: boolean; message: string };
  exportAllDataJson: () => string;
  importAllDataJson: (jsonText: string) => { ok: boolean; message: string };
  resetSampleData: () => void;
}

const ChurchStoreContext = createContext<ChurchStoreContextValue | null>(null);

function syncBidirectionalFamilyLinks(
  members: Member[],
  sourceMember: Member,
  prevFamilyLinks: FamilyLink[]
): Member[] {
  const newTargetIds = new Set(
    sourceMember.familyLinks.map((fl) => fl.memberId)
  );
  const removedTargetIds = prevFamilyLinks
    .map((fl) => fl.memberId)
    .filter((id) => !newTargetIds.has(id));

  return members.map((m) => {
    if (m.id === sourceMember.id) return sourceMember;

    if (removedTargetIds.includes(m.id)) {
      return {
        ...m,
        familyLinks: m.familyLinks.filter(
          (fl) => fl.memberId !== sourceMember.id
        ),
      };
    }

    const linkToM = sourceMember.familyLinks.find((fl) => fl.memberId === m.id);
    if (linkToM) {
      const reciprocal = getReciprocalRelation(
        linkToM.relation,
        sourceMember.gender
      );
      const exists = m.familyLinks.some(
        (fl) => fl.memberId === sourceMember.id
      );
      if (exists) {
        return {
          ...m,
          familyLinks: m.familyLinks.map((fl) =>
            fl.memberId === sourceMember.id
              ? { ...fl, relation: reciprocal }
              : fl
          ),
        };
      }
      return {
        ...m,
        familyLinks: [
          ...m.familyLinks,
          { memberId: sourceMember.id, relation: reciprocal },
        ],
      };
    }

    return m;
  });
}

function applyStatusTransition(
  current: Member | null,
  patch: Partial<Member>,
  defaultCellGroupId: string,
  settings?: Pick<ChurchSettings, "memberRoles">
): Partial<Member> {
  const nextStatus = patch.status ?? current?.status ?? "출석";
  const nextPatch: Partial<Member> = { ...patch };

  if (nextStatus === "새가족") {
    nextPatch.cellGroupId = "";
    nextPatch.newcomerStage =
      patch.newcomerStage ?? current?.newcomerStage ?? "진행중";
  } else if (
    nextStatus === "장결자" ||
    nextStatus === "해외·기타" ||
    nextStatus === "소천" ||
    nextStatus === "이명/휴적" ||
    nextStatus === "미정착(방문종료)"
  ) {
    const prevGroup =
      patch.previousGroupId ||
      current?.previousGroupId ||
      current?.cellGroupId ||
      patch.cellGroupId;
    if (nextStatus === "장결자" && patch.previousGroupId !== undefined) {
      // 장결자 소속 목장을 직접 지정(수정 모달) — 빈 값이면 소속 목장 없음
      nextPatch.previousGroupId = patch.previousGroupId || undefined;
    } else if (prevGroup && nextStatus !== "미정착(방문종료)") {
      nextPatch.previousGroupId = prevGroup;
    }
    nextPatch.cellGroupId = "";
    nextPatch.newcomerStage = undefined;
  } else if (nextStatus === "출석") {
    if (current?.status === "출석") {
      // 이미 출석 중: 목장을 명시적으로 바꾼 경우에만 변경, 미배정("")도 그대로 유지
      nextPatch.cellGroupId =
        patch.cellGroupId !== undefined
          ? patch.cellGroupId
          : current.cellGroupId ?? "";
    } else {
      const restoredGroup =
        patch.cellGroupId ||
        current?.cellGroupId ||
        current?.previousGroupId ||
        defaultCellGroupId;
      nextPatch.cellGroupId = restoredGroup;
    }
    nextPatch.newcomerStage = undefined;
    // 교역자 직분(목사·사모·강도사·전도사)은 일반 목장 대신 '목회자'로 관리 → 목장 배정 없음
    if (isClergyRole(patch.role ?? current?.role, settings)) {
      nextPatch.cellGroupId = "";
    }
  }

  return nextPatch;
}

/**
 * 직분 목록 1회 정리 (settings.memberRoleVersion 미만일 때 담임목사 화면에서 1회 실행 → 클라우드에 함께 저장)
 *  - 다른 교적 프로그램에서 옮긴 성도 중 목회 노트에 '목회21 직분: 담임목사·부목사·사모·강도사·전도사…'가 있고
 *    직분이 기본값(성도·청년)인 경우 → 목사·사모·강도사·전도사로 정리
 *  - 출석 중인 교역자는 목장 배정을 비워 '목회자'로 표시
 *  - 직분 목록이 없으면 기본 목록 + 교적에서 쓰이는 직분으로 저장
 */
export function migrateMemberRoles(prev: ChurchStoreData): ChurchStoreData {
  const fromVersion = prev.settings.memberRoleVersion ?? 0;
  // v2: 학생 · 어린이 직분 보강만 (성도 직분은 바꾸지 않음 — 관리자가 일괄 수정으로 지정)
  if (fromVersion >= 1) {
    return {
      ...prev,
      settings: {
        ...prev.settings,
        memberRoles: ensureYouthRoles(getMemberRoleItems(prev.settings)),
        memberRoleVersion: MEMBER_ROLE_VERSION,
      },
    };
  }
  const baseItems: MemberRoleItem[] = ensureYouthRoles([...getMemberRoleItems(prev.settings)]);
  let membersChanged = false;
  const members = prev.members.map((m) => {
    let next = m;
    const legacy = extractLegacyClergyRole(m.pastoralNote);
    if (legacy && (m.role === "성도" || m.role === "청년")) {
      next = { ...next, role: legacy };
    }
    if (
      next.status === "출석" &&
      next.cellGroupId &&
      isClergyRole(next.role, { memberRoles: baseItems })
    ) {
      next = { ...next, cellGroupId: "" };
    }
    if (next !== m) membersChanged = true;
    return next;
  });
  const known = new Set(baseItems.map((i) => i.name));
  for (const m of members) {
    const r = (m.role ?? "").trim();
    if (r && !known.has(r)) {
      known.add(r);
      baseItems.push({ name: r });
    }
  }
  return {
    ...prev,
    members: membersChanged ? members : prev.members,
    settings: {
      ...prev.settings,
      memberRoles: baseItems,
      memberRoleVersion: MEMBER_ROLE_VERSION,
    },
  };
}

/** 브라우저 저장 공간(localStorage 약 5MB) 부족 알림 — 로컬 모드에서 자동 저장이 실패했을 때 */
export const STORAGE_QUOTA_EVENT = "church-admin:storage-quota";
let lastQuotaNoticeAt = 0;
function notifyStorageQuota() {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastQuotaNoticeAt < 60_000) return;
  lastQuotaNoticeAt = now;
  window.dispatchEvent(new CustomEvent(STORAGE_QUOTA_EVENT));
}

/** localStorage 쓰기 (용량 초과 시 일자별 자동 백업을 비우고 1회 재시도). 성공 여부 반환 — 절대 throw 하지 않음 */
function safeSetLocalItem(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    try {
      if (releaseAutoBackupSpace()) {
        window.localStorage.setItem(key, value);
        return true;
      }
    } catch {
      // fallthrough
    }
    return false;
  }
}

/** 쓰기 차단 알림 (여러 번 연속 발생 시 1회로 디바운스) */
export const WRITE_BLOCKED_EVENT = "church-admin:write-blocked";
let lastWriteBlockedAt = 0;
function notifyWriteBlocked() {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastWriteBlockedAt < 400) return;
  lastWriteBlockedAt = now;
  window.setTimeout(
    () => window.dispatchEvent(new CustomEvent(WRITE_BLOCKED_EVENT)),
    0
  );
}

export function ChurchStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = useAuth();
  const [data, setDataRaw] = useState<ChurchStoreData>(createInitialData);
  const [isLocalHydrated, setIsLocalHydrated] = useState(false);
  const [autoBackups, setAutoBackups] = useState<AutoBackupEntry[]>([]);

  const isLocalMode = DATA_MODE === "local";

  // 현재 화면 권한 기준 쓰기 허용 범위 — 모든 변경(setData)은 이 가드를 통과해야 반영됩니다.
  //  겸직은 권한 합집합이되, 화면별로 쓰기 가능한 권한만 합산
  //  (열람 전용 + 재정 → 재정 메뉴에서만 재정 컬렉션 쓰기, 교적·설정 화면에서는 전부 차단)
  const pathname = usePathname() ?? "/";
  const effectiveRoles = auth.effectiveRoles;
  const isLeaderScoped = effectiveRoles.includes("leader") && !effectiveRoles.includes("pastor");
  const writableRef = useRef<ReadonlySet<string> | null>(null);
  writableRef.current = getWritableCollections(effectiveRoles, pathname);
  const isAdminRef = useRef(false);
  isAdminRef.current = effectiveRoles.includes("pastor");
  const leaderScopeRef = useRef<string | null>(null);
  leaderScopeRef.current = isLeaderScoped ? auth.effectiveLeaderGroupId ?? "" : null;
  const leaderLabel = createLabelText(data.settings)("목장 리더");
  const authorNameRef = useRef(leaderLabel);
  authorNameRef.current =
    isLeaderScoped
      ? auth.isPreviewing
        ? leaderLabel
        : auth.user?.name ?? leaderLabel
      : auth.user?.name ?? "담임목사";

  const setData = useCallback(
    (updater: React.SetStateAction<ChurchStoreData>) => {
      setDataRaw((prev) => {
        const next =
          typeof updater === "function"
            ? (updater as (p: ChurchStoreData) => ChurchStoreData)(prev)
            : updater;
        if (next === prev) return prev;
        const writable = writableRef.current;
        if (writable === null) return next; // 담임목사: 전체 허용
        const changedKeys = (Object.keys(next) as (keyof ChurchStoreData)[]).filter(
          (k) => next[k] !== prev[k]
        );
        if (changedKeys.every((k) => writable.has(k as string))) return next;
        notifyWriteBlocked();
        return prev;
      });
    },
    []
  );

  // 클라우드 동기화 (환경변수가 없으면 enabled=false → 아무 동작 없음)
  //  스냅샷 캐시 키 = 사용자 id + 기본 권한 + 겸직 + 담당 목장 (권한 조합이 바뀌면 다른 캐시)
  const profile = auth.profile;
  const snapshotKey = useMemo(
    () =>
      profile && profile.role !== "pending"
        ? buildSnapshotKey({
            userId: profile.id,
            role: profile.role,
            extraRoles: profile.extraRoles,
            leaderGroupId: profile.leaderGroupId,
          })
        : null,
    [profile]
  );
  const cloudSync = useCloudSync({
    enabled: DATA_MODE === "cloud" && auth.status === "ready",
    roles: auth.actualRoles,
    userId: auth.profile?.id ?? null,
    cacheKey: snapshotKey,
    data,
    normalize: normalizeStoreData,
    applyRemote: setDataRaw,
  });

  // ---- 보안 패치: 재정 감사 로그 · 월별 확인 잠금 공통 헬퍼 ----
  // 마지막 렌더 기준 데이터 (감사 로그 '변경 전' 값·잠금 확인용 — setData 업데이터 밖에서 1회만 계산)
  const dataRef = useRef(data);
  dataRef.current = data;
  const actorRef = useRef({
    id: undefined as string | undefined,
    name: "담임목사",
    email: undefined as string | undefined,
    role: "pastor" as string,
    previewing: false,
  });
  actorRef.current = {
    id: auth.user?.id,
    name: auth.user?.name ?? "담임목사",
    email: auth.user?.email,
    // 겸직이면 `viewer+finance` 형식 (서버 감사 로그 트리거와 같은 표기)
    role: auth.actualRoles.join("+"),
    previewing: auth.isPreviewing,
  };
  const enqueueAuditRef = useRef(cloudSync.enqueueAudit);
  enqueueAuditRef.current = cloudSync.enqueueAudit;

  /** 현재 화면 권한으로 해당 컬렉션을 쓸 수 있는지 (차단될 변경은 감사 로그도 남기지 않음) */
  const canWriteKey = useCallback((key: keyof ChurchStoreData) => {
    const writable = writableRef.current;
    return writable === null || writable.has(key as string);
  }, []);

  const logAudit = useCallback(
    (
      entries: Omit<
        FinanceAuditLog,
        "id" | "at" | "actorId" | "actorName" | "actorEmail" | "actorRole"
      >[]
    ) => {
      if (entries.length === 0) return;
      const actor = actorRef.current;
      const at = new Date().toISOString();
      const logs: FinanceAuditLog[] = entries.map((e) => ({
        ...e,
        id: newAuditId(),
        at,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        note: actor.previewing
          ? [e.note, "권한 미리보기 중 입력"].filter(Boolean).join(" · ")
          : e.note,
      }));
      if (DATA_MODE === "cloud") {
        logs.forEach((log) => enqueueAuditRef.current(toAuditRow(log)));
      } else {
        appendLocalAuditLogs(logs);
      }
    },
    []
  );

  /** 잠긴 달이 포함되면 토스트를 띄우고 true (dataRef 기준) */
  const blockIfLocked = useCallback((dates: (string | undefined)[]) => {
    const months = findLockedMonths(dataRef.current.financeMonthLocks, dates);
    if (months.length === 0) return false;
    notifyFinanceLocked(months);
    return true;
  }, []);

  const isFinanceDateLocked = useCallback(
    (date: string) =>
      findLockedMonths(data.financeMonthLocks, [date]).length > 0,
    [data.financeMonthLocks]
  );

  const guardFinanceDates = useCallback(
    (dates: string[]) => blockIfLocked(dates),
    [blockIfLocked]
  );

  const isHydrated = isLocalMode ? isLocalHydrated : cloudSync.hydrated;
  const bankAccountsRef = useRef(data.settings.bankAccounts);
  bankAccountsRef.current = data.settings.bankAccounts;

  useEffect(() => {
    if (!isLocalMode) return; // 클라우드 모드: 로컬 데이터는 건드리지 않고 보존(마이그레이션용)
    try {
      const savedV3 = window.localStorage.getItem(STORAGE_KEY);
      if (savedV3) {
        setDataRaw(upgradeLegacyLocalSample(normalizeStoreData(JSON.parse(savedV3))));
      } else {
        setDataRaw(createInitialData());
      }
      setAutoBackups(loadAutoBackups());
    } catch {
      setDataRaw(createInitialData());
    } finally {
      setIsLocalHydrated(true);
    }
  }, [isLocalMode]);

  // 클라우드 모드에서는 담임목사 기기에서만 시점 백업 목록을 불러옴
  useEffect(() => {
    if (isLocalMode || !isHydrated || auth.actualRole !== "pastor") return;
    setAutoBackups(loadAutoBackups());
  }, [isLocalMode, isHydrated, auth.actualRole]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!isLocalMode && auth.actualRole !== "pastor") return;
    let serialized = "";
    if (isLocalMode) {
      try {
        serialized = JSON.stringify(data);
        if (!safeSetLocalItem(STORAGE_KEY, serialized)) notifyStorageQuota();
      } catch {
        notifyStorageQuota();
      }
    }

    // 일자별 자동 시점 스냅샷 갱신 (디바운스 800ms로 연속 타이핑 부하 방지)
    //  - 데이터가 브라우저 한도보다 크면(클라우드 모드 실데이터 등) 30분 동안 직렬화 자체를 건너뜀
    const timer = window.setTimeout(() => {
      if (!canAttemptDailyAutoBackup()) return;
      try {
        const payload = serialized || JSON.stringify(data);
        recordDailyAutoBackup(data, payload);
        setAutoBackups(loadAutoBackups());
      } catch {
        // Ignore backup errors
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [data, isHydrated, isLocalMode, auth.actualRole]);

  // 직분 목록 1회 정리 (기존 교역자 직분 → 목사·사모·강도사·전도사, 출석 교역자는 '목회자')
  //  - 실제 담임목사 계정(미리보기 아님)에서만 실행 → 일반 변경처럼 클라우드에 저장되고 버전 표시로 재실행 방지
  const memberRoleVersion = data.settings.memberRoleVersion ?? 0;
  useEffect(() => {
    if (!isHydrated) return;
    if (auth.actualRole !== "pastor" || auth.effectiveRole !== "pastor") return;
    if (auth.isPreviewing) return;
    if (memberRoleVersion >= MEMBER_ROLE_VERSION) return;
    setData((prev) =>
      (prev.settings.memberRoleVersion ?? 0) >= MEMBER_ROLE_VERSION
        ? prev
        : migrateMemberRoles(prev)
    );
  }, [
    isHydrated,
    auth.actualRole,
    auth.effectiveRole,
    auth.isPreviewing,
    memberRoleVersion,
    setData,
  ]);

  // `이자·기타수입` 통합 결과를 설정에 1회 저장
  //  - 통합 자체는 불러올 때 계산되므로 화면은 바로 맞고, 여기서는 서버 설정 행에 남기기만 함
  //  - 캐시로 먼저 열린 화면(서버 최신본 수신 전)에서는 저장하지 않음 → 옛 설정이 서버를 덮지 않게
  const miscMergeSaved = Boolean(data.settings.miscIncomeMerge?.savedAt);
  const isBackgroundSync = cloudSync.state.backgroundSync;
  useEffect(() => {
    if (!isHydrated || isBackgroundSync || miscMergeSaved) return;
    if (auth.actualRole !== "pastor" || auth.effectiveRole !== "pastor") return;
    if (auth.isPreviewing) return;
    setData((prev) =>
      !prev.settings.miscIncomeMerge || prev.settings.miscIncomeMerge.savedAt
        ? prev
        : {
            ...prev,
            settings: {
              ...prev.settings,
              miscIncomeMerge: {
                ...prev.settings.miscIncomeMerge,
                savedAt: new Date().toISOString(),
              },
            },
          }
    );
  }, [
    isHydrated,
    isBackgroundSync,
    miscMergeSaved,
    auth.actualRole,
    auth.effectiveRole,
    auth.isPreviewing,
    setData,
  ]);

  const addMember = useCallback((input: MemberUpsertPayload) => {
    const today = getTodayISO();
    let createdMember!: Member;

    setData((prev) => {
      const defaultGroup = getDefaultGroupId(prev.cellGroups);
      const normalized = applyStatusTransition(
        null,
        input,
        defaultGroup,
        prev.settings
      );
      createdMember = {
        ...input,
        ...normalized,
        id: `m-${Date.now()}`,
        familyLinks: input.familyLinks ?? [],
        manualTrainings: input.manualTrainings ?? [],
        pastoralNote: input.pastoralNote ?? "",
        pastoralNoteUpdatedAt: today,
      };

      const nextMembers = syncBidirectionalFamilyLinks(
        [createdMember, ...prev.members],
        createdMember,
        []
      );

      return { ...prev, members: nextMembers };
    });

    return (
      createdMember ?? {
        ...input,
        id: `m-${Date.now()}`,
        pastoralNote: input.pastoralNote ?? "",
        pastoralNoteUpdatedAt: today,
      }
    );
  }, []);

  // CSV 일괄 등록: 한 번의 변경으로 처리해 클라우드에는 새 성도 행만 묶음 전송
  const addMembersBulk = useCallback((inputs: MemberBulkInput[]) => {
    if (inputs.length === 0) return;
    setData((prev) => {
      const existingIds = new Set(prev.members.map((m) => m.id));
      const fresh = inputs.filter((i) => !existingIds.has(i.member.id));
      // 그룹이 비어 있으면 첫 그룹에 임의로 넣지 않고 미배정으로 등록
      const created = fresh.map(
        ({ member }): Member => ({
          ...member,
          ...applyStatusTransition(null, member, "", prev.settings),
        })
      );
      const linksByHead = new Map<string, FamilyLink[]>();
      for (const { member, headId, relation } of fresh) {
        if (!headId || !relation || headId === member.id) continue;
        linksByHead.set(headId, [
          ...(linksByHead.get(headId) ?? []),
          { memberId: member.id, relation },
        ]);
      }
      let members = [...created, ...prev.members];
      linksByHead.forEach((links, headId) => {
        const head = members.find((m) => m.id === headId);
        if (!head) return;
        const linked = { ...head, familyLinks: [...head.familyLinks, ...links] };
        members = syncBidirectionalFamilyLinks(members, linked, head.familyLinks);
      });
      return { ...prev, members };
    });
  }, []);

  const updateMember = useCallback((id: string, patch: Partial<Member>) => {
    setData((prev) => {
      const current = prev.members.find((m) => m.id === id);
      if (!current) return prev;
      const defaultGroup = getDefaultGroupId(prev.cellGroups);
      const transitionPatch = applyStatusTransition(
        current,
        keepHiddenAssignment(patch, current, prev.cellGroups),
        defaultGroup,
        prev.settings
      );
      const updated: Member = { ...current, ...transitionPatch };
      // 비운 날짜·선택 항목(undefined)은 기존 값으로 되살리지 않고 키 자체를 제거
      // → 로컬 저장·클라우드 data(jsonb 통째 교체) 모두에서 확실히 비워짐
      (Object.keys(transitionPatch) as (keyof Member)[]).forEach((k) => {
        if (transitionPatch[k] === undefined) delete (updated as Partial<Member>)[k];
      });

      const baseList = prev.members.map((m) => (m.id === id ? updated : m));
      const nextMembers = patch.familyLinks
        ? syncBidirectionalFamilyLinks(baseList, updated, current.familyLinks)
        : baseList;

      return { ...prev, members: nextMembers };
    });
  }, []);

  const deleteMember = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      members: prev.members
        .filter((m) => m.id !== id)
        .map((m) => ({
          ...m,
          familyLinks: m.familyLinks.filter((fl) => fl.memberId !== id),
        })),
      visitations: prev.visitations.filter((v) => v.memberId !== id),
      sundayMorningAttendance: prev.sundayMorningAttendance.map((rec) => ({
        ...rec,
        memberIds: rec.memberIds.filter((mid) => mid !== id),
      })),
      afternoonSessions: prev.afternoonSessions.map((ses) => ({
        ...ses,
        memberIds: ses.memberIds.filter((mid) => mid !== id),
      })),
    }));
  }, []);

  const returnMemberToActive = useCallback((memberId: string) => {
    setData((prev) => {
      const current = prev.members.find((m) => m.id === memberId);
      if (!current) return prev;
      const firstRegular = getDefaultGroupId(prev.cellGroups);
      // 소속 목장이 지정된 장결자는 그 목장으로, 소속 목장이 없으면 미배정으로 복귀
      const restoredGroupId =
        current.previousGroupId &&
        prev.cellGroups.some((g) => g.id === current.previousGroupId)
          ? current.previousGroupId
          : current.status === "장결자" || current.status === "해외·기타"
          ? ""
          : firstRegular;
      return {
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                status: "출석",
                cellGroupId: restoredGroupId,
                newcomerStage: undefined,
              }
            : m
        ),
      };
    });
  }, []);

  const setNewcomerStage = useCallback(
    (memberId: string, stage: NewcomerStage) => {
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId && m.status === "새가족"
            ? { ...m, newcomerStage: stage }
            : m
        ),
      }));
    },
    []
  );

  const completeNewcomerGraduation = useCallback(
    (memberId: string, targetCellGroupId: string) => {
      const today = getTodayISO();
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) => {
          if (m.id !== memberId) return m;
          const graduationRecord: ManualTrainingRecord = {
            id: `tr-grad-${Date.now()}`,
            title: `새가족 교육 수료 (${today})`,
            year: today.slice(0, 4),
          };
          return {
            ...m,
            status: "출석",
            newcomerStage: undefined,
            cellGroupId: targetCellGroupId,
            role: m.role === "새가족" ? "성도" : m.role,
            manualTrainings: [graduationRecord, ...m.manualTrainings],
          };
        }),
      }));
    },
    []
  );

  const addManualTraining = useCallback(
    (memberId: string, record: Omit<ManualTrainingRecord, "id">) => {
      const newRec: ManualTrainingRecord = {
        ...record,
        id: `tr-${Date.now()}`,
      };
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, manualTrainings: [newRec, ...m.manualTrainings] }
            : m
        ),
      }));
    },
    []
  );

  const deleteManualTraining = useCallback(
    (memberId: string, recordId: string) => {
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                manualTrainings: m.manualTrainings.filter(
                  (t) => t.id !== recordId
                ),
              }
            : m
        ),
      }));
    },
    []
  );

  const updatePastoralNote = useCallback((memberId: string, note: string) => {
    const today = getTodayISO();
    setData((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? { ...m, pastoralNote: note, pastoralNoteUpdatedAt: today }
          : m
      ),
    }));
  }, []);

  const reassignMemberRole = useCallback(
    (fromRole: string, toRole: string) => {
      const from = fromRole.trim();
      const to = toRole.trim();
      if (!from || !to || from === to) return;
      setData((prev) => {
        if (!prev.members.some((m) => m.role === from)) return prev;
        const toClergy = isClergyRole(to, prev.settings);
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.role === from
              ? {
                  ...m,
                  role: to,
                  ...retirementPatchForRole(m, to),
                  ...(toClergy && m.status === "출석" ? { cellGroupId: "" } : {}),
                }
              : m
          ),
        };
      });
    },
    [setData]
  );

  const updateMemberRoleItem = useCallback((name: string, next: MemberRoleItem) => {
    const from = name.trim();
    const to = next.name.trim();
    if (!from || !to) return;
    setData((prev) => {
      const items = getMemberRoleItems(prev.settings);
      if (!items.some((i) => i.name === from)) return prev;
      const renamed = from !== to;
      if (
        renamed &&
        (items.some((i) => i.name === to) ||
          prev.members.some((m) => (m.role ?? "").trim() === to))
      ) {
        return prev;
      }
      return {
        ...prev,
        members:
          renamed && prev.members.some((m) => (m.role ?? "").trim() === from)
            ? prev.members.map((m) =>
                (m.role ?? "").trim() === from ? { ...m, role: to } : m
              )
            : prev.members,
        settings: {
          ...prev.settings,
          // 제직회 포함 값은 이름을 바꿔도 그대로 (값을 안 넘기면 기존 직분의 현재 값 유지)
          memberRoles: items.map((i) =>
            i.name === from
              ? buildMemberRoleItem(to, {
                  isClergy: next.isClergy === true,
                  isOfficer:
                    typeof next.isOfficer === "boolean" ? next.isOfficer : isOfficerRoleItem(i),
                })
              : i
          ),
        },
      };
    });
  }, []);

  const updateFamilyAddresses = useCallback(
    (memberIds: string[], address: string) => {
      if (memberIds.length === 0) return;
      const targetSet = new Set(memberIds);
      const trimmed = address.trim();
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          targetSet.has(m.id) ? { ...m, address: trimmed || undefined } : m
        ),
      }));
    },
    []
  );

  const addVisitation = useCallback(
    (input: {
      memberId: string;
      date: string;
      type: VisitationType;
      memo: string;
      pinned?: boolean;
    }) => {
      const record: VisitationRecord = {
        id: `v-${Date.now()}`,
        memberId: input.memberId,
        date: input.date,
        type: input.type,
        memo: input.memo.trim(),
        pinned: Boolean(input.pinned),
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        visitations: [record, ...prev.visitations],
      }));
      return record;
    },
    []
  );

  const updateVisitation = useCallback(
    (
      id: string,
      patch: Partial<Pick<VisitationRecord, "date" | "type" | "memo" | "pinned">>
    ) => {
      setData((prev) => ({
        ...prev,
        visitations: prev.visitations.map((v) =>
          v.id === id
            ? {
                ...v,
                ...patch,
                memo:
                  patch.memo !== undefined ? patch.memo.trim() : v.memo,
              }
            : v
        ),
      }));
    },
    []
  );

  const toggleVisitationPin = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      visitations: prev.visitations.map((v) =>
        v.id === id ? { ...v, pinned: !v.pinned } : v
      ),
    }));
  }, []);

  const deleteVisitation = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      visitations: prev.visitations.filter((v) => v.id !== id),
    }));
  }, []);

  const toggleSundayMorningAttendance = useCallback(
    (date: string, memberId: string) => {
      setData((prev) => {
        // 목장 리더: 본인 담당 목장 목원의 출석만 변경 가능 (타 목장은 무시)
        const scope = leaderScopeRef.current;
        if (isAttendanceLocked(prev.attendanceLocks, date, "morning", scope)) return prev;
        if (scope !== null) {
          const target = prev.members.find((m) => m.id === memberId);
          // 소속 장결자(previousGroupId)도 리더 체크 허용 (supabase is_leader_member 와 같은 범위)
          const inScope =
            target &&
            scope &&
            (target.cellGroupId === scope ||
              (target.status === "장결자" && target.previousGroupId === scope));
          if (!inScope) return prev;
        }
        const existing = prev.sundayMorningAttendance.find(
          (r) => r.date === date
        );
        if (existing) {
          const isPresent = existing.memberIds.includes(memberId);
          const nextIds = isPresent
            ? existing.memberIds.filter((id) => id !== memberId)
            : [...existing.memberIds, memberId];
          return {
            ...prev,
            sundayMorningAttendance: prev.sundayMorningAttendance.map((r) =>
              r.date === date ? { ...r, memberIds: nextIds } : r
            ),
          };
        }
        return {
          ...prev,
          sundayMorningAttendance: [
            ...prev.sundayMorningAttendance,
            { date, memberIds: [memberId] },
          ],
        };
      });
    },
    []
  );

  const saveLeaderReport = useCallback(
    (input: LeaderReportInput) => {
      const text = input.text.replace(/\s+/g, " ").trim().slice(0, 120);
      const id = buildLeaderReportId(input);
      const now = new Date().toISOString();
      setData((prev) => {
        const scope = leaderScopeRef.current;
        if (scope !== null && (!scope || input.groupId !== scope)) return prev;
        const existing = prev.leaderReports.find((r) => r.id === id);
        if (!text) {
          return existing
            ? {
                ...prev,
                leaderReports: prev.leaderReports.filter((r) => r.id !== id),
              }
            : prev;
        }
        if (existing && existing.text === text) return prev;
        const record: LeaderReport = {
          id,
          date: input.date,
          groupId: input.groupId,
          memberId: input.kind === "absence" ? input.memberId : undefined,
          kind: input.kind,
          text,
          authorName: authorNameRef.current,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        return {
          ...prev,
          leaderReports: existing
            ? prev.leaderReports.map((r) => (r.id === id ? record : r))
            : [record, ...prev.leaderReports],
        };
      });
    },
    [setData]
  );

  const deleteLeaderReport = useCallback(
    (id: string) => {
      setData((prev) => {
        const scope = leaderScopeRef.current;
        const target = prev.leaderReports.find((r) => r.id === id);
        if (!target) return prev;
        if (scope !== null && target.groupId !== scope) return prev;
        return {
          ...prev,
          leaderReports: prev.leaderReports.filter((r) => r.id !== id),
        };
      });
    },
    [setData]
  );

  const toggleAfternoonAttendance = useCallback(
    (params: {
      date: string;
      type: "general" | "program";
      programId?: string;
      lessonNumber?: number;
      memberId: string;
      track?: AttendanceTrack;
    }) => {
      const { date, type, programId, lessonNumber, memberId, track = "integrated" } = params;
      setData((prev) => {
        const lockService = trackLockService(track, prev.afternoonSessions, date, programId);
        if (isAttendanceLocked(prev.attendanceLocks, date, lockService)) return prev;
        // 오후예배 없음(휴회) 주일에는 도장·출석을 남기지 않음 (먼저 되돌려야 함) — 따로 기록하는 과정은 무관
        if (track !== "program" && getAfternoonOffMap(prev.afternoonSessions).has(date))
          return prev;
        const isTargetSession = (s: AfternoonAttendanceSession) =>
          type === "general"
            ? s.type === "general" && s.date === date
            : s.type === "program" &&
              s.programId === programId &&
              s.lessonNumber === lessonNumber &&
              s.date === date;

        const { day: sameDaySessions, rest: otherSessions } = takeTrackDay(
          prev.afternoonSessions,
          date,
          track,
          programId
        );
        const existingTarget = sameDaySessions.find(isTargetSession);
        // 이름 한 명을 누른 것만으로 그날 명단 전체가 다른 강의로 넘어가지 않게 함
        // (강의·예배 바꾸기는 switchAfternoonDateMode 로만)
        if (!existingTarget && sameDaySessions.some((s) => s.memberIds.length > 0)) return prev;
        const carriedIdSet = new Set<string>();
        for (const s of sameDaySessions) {
          for (const id of s.memberIds) carriedIdSet.add(id);
        }

        if (carriedIdSet.has(memberId)) {
          carriedIdSet.delete(memberId);
        } else {
          carriedIdSet.add(memberId);
        }
        const nextIds = Array.from(carriedIdSet);

        // 같은 날짜의 기존 모든 오후 세션을 단일 세션으로 정리 (일반 <-> 과정 중복 방지)
        if (nextIds.length === 0) {
          return { ...prev, afternoonSessions: otherSessions };
        }

        const nextSession: AfternoonAttendanceSession = existingTarget
          ? { ...existingTarget, memberIds: nextIds }
          : {
              id:
                type === "general"
                  ? `af-gen-${date}-${Date.now()}`
                  : `af-prog-${programId}-${lessonNumber}-${date}-${Date.now()}`,
              date,
              type,
              programId: type === "program" ? programId : undefined,
              lessonNumber: type === "program" ? lessonNumber : undefined,
              title: type === "general" ? "일반 오후예배" : undefined,
              memberIds: nextIds,
              ...(track === "program" ? { serviceType: PROGRAM_SERVICE } : {}),
            };

        return {
          ...prev,
          afternoonSessions: [...otherSessions, nextSession],
        };
      });
    },
    []
  );

  const switchAfternoonDateMode = useCallback(
    (params: {
      date: string;
      targetType: "general" | "program";
      programId?: string;
      lessonNumber?: number;
      track?: AttendanceTrack;
    }) => {
      const { date, targetType, programId, lessonNumber, track = "integrated" } = params;
      setData((prev) => {
        const lockService = trackLockService(track, prev.afternoonSessions, date, programId);
        if (isAttendanceLocked(prev.attendanceLocks, date, lockService)) return prev;
        const { day: sameDaySessions, rest: otherSessions } = takeTrackDay(
          prev.afternoonSessions,
          date,
          track,
          programId
        );
        if (sameDaySessions.length === 0) return prev;

        const idSet = new Set<string>();
        for (const s of sameDaySessions) {
          for (const id of s.memberIds) idSet.add(id);
        }
        const carriedIds = Array.from(idSet);

        if (carriedIds.length === 0) {
          return { ...prev, afternoonSessions: otherSessions };
        }

        const existingTarget = sameDaySessions.find((s) =>
          targetType === "general"
            ? s.type === "general"
            : s.type === "program" &&
              s.programId === programId &&
              s.lessonNumber === lessonNumber
        );

        const nextSession: AfternoonAttendanceSession = existingTarget
          ? { ...existingTarget, memberIds: carriedIds }
          : {
              id:
                targetType === "general"
                  ? `af-gen-${date}-${Date.now()}`
                  : `af-prog-${programId}-${lessonNumber}-${date}-${Date.now()}`,
              date,
              type: targetType,
              programId: targetType === "program" ? programId : undefined,
              lessonNumber: targetType === "program" ? lessonNumber : undefined,
              title: targetType === "general" ? "일반 오후예배" : undefined,
              memberIds: carriedIds,
              ...(track === "program" ? { serviceType: PROGRAM_SERVICE } : {}),
            };

        return {
          ...prev,
          afternoonSessions: [...otherSessions, nextSession],
        };
      });
    },
    []
  );

  const setAfternoonOff = useCallback(
    (params: {
      date: string;
      off: boolean;
      reason?: string;
      track?: Exclude<AttendanceTrack, "program">;
    }) => {
      const { date, off, reason, track = "integrated" } = params;
      setData((prev) => {
        if (isAttendanceLocked(prev.attendanceLocks, date, "afternoon")) return prev;
        if (!off) {
          const rest = prev.afternoonSessions.filter(
            (s) => !(s.date === date && s.type === "none")
          );
          return rest.length === prev.afternoonSessions.length
            ? prev
            : { ...prev, afternoonSessions: rest };
        }
        return {
          ...prev,
          afternoonSessions: [
            ...takeTrackDay(prev.afternoonSessions, date, track).rest,
            buildAfternoonOff(date, reason),
          ],
          attendanceVisitors: prev.attendanceVisitors.some(
            (v) => v.date === date && v.service === "afternoon"
          )
            ? prev.attendanceVisitors.filter(
                (v) => !(v.date === date && v.service === "afternoon")
              )
            : prev.attendanceVisitors,
        };
      });
    },
    [setData]
  );

  /** 방문자 기록을 고칠 수 있는 날짜인지 — 출석 완료된 예배와 휴회한 오후예배는 제외 (목장 리더는 대상 아님) */
  const updateVisitors = useCallback(
    (
      date: string,
      service: VisitorService,
      update: (list: AttendanceVisitor[]) => AttendanceVisitor[]
    ) => {
      setData((prev) => {
        if (leaderScopeRef.current !== null) return prev;
        if (isAttendanceLocked(prev.attendanceLocks, date, service)) return prev;
        if (service === "afternoon" && getAfternoonOffMap(prev.afternoonSessions).has(date))
          return prev;
        const next = update(prev.attendanceVisitors);
        return next === prev.attendanceVisitors ? prev : { ...prev, attendanceVisitors: next };
      });
    },
    [setData]
  );

  const addAttendanceVisitors = useCallback(
    (params: { date: string; service: VisitorService; names: string[] }) => {
      if (params.names.length === 0) return;
      const added = buildNamedVisitors(params);
      updateVisitors(params.date, params.service, (list) => [...list, ...added]);
    },
    [updateVisitors]
  );

  const setAnonymousVisitors = useCallback(
    (params: { date: string; service: VisitorService; count: number }) => {
      const { date, service } = params;
      const record = buildAnonymousVisitor(date, service, clampVisitorCount(params.count));
      updateVisitors(date, service, (list) => {
        const current = list.find((v) => v.id === record.id)?.count ?? 0;
        if (current === record.count) return list;
        const rest = list.filter((v) => v.id !== record.id);
        return record.count > 0 ? [...rest, record] : rest;
      });
    },
    [updateVisitors]
  );

  const removeAttendanceVisitor = useCallback(
    (id: string) => {
      const target = dataRef.current.attendanceVisitors.find((v) => v.id === id);
      if (!target) return;
      updateVisitors(target.date, target.service, (list) => list.filter((v) => v.id !== id));
    },
    [updateVisitors]
  );

  const setAttendanceLock = useCallback(
    (params: {
      date: string;
      service: AttendanceService;
      groupId?: string;
      locked: boolean;
    }) => {
      const { date, service, groupId, locked } = params;
      setData((prev) => {
        // 목장 리더는 본인 목장의 완료만 켜고 끔 (예배 전체 완료는 담임목사, 서로 막지 않음)
        const leaderGroup = leaderScopeRef.current;
        if (leaderGroup !== null && (!leaderGroup || groupId !== leaderGroup)) return prev;
        const scope = groupId ? "group" : "church";
        const rest = prev.attendanceLocks.filter(
          (l) =>
            !(
              l.date === date &&
              l.service === service &&
              l.scope === scope &&
              (!groupId || l.groupId === groupId)
            )
        );
        if (!locked && rest.length === prev.attendanceLocks.length) return prev;
        return {
          ...prev,
          attendanceLocks: locked
            ? [
                ...rest,
                buildAttendanceLock({
                  date,
                  service,
                  groupId,
                  lockedBy: authorNameRef.current,
                }),
              ]
            : rest,
        };
      });
    },
    [setData]
  );

  // ---- Groups ----
  const addCellGroup = useCallback((input: Omit<CellGroup, "id">) => {
    setData((prev) => {
      // 새 목장은 항상 맨 끝 순서로 (기존 목장에도 현재 순서를 sortOrder로 고정)
      const ordered = prev.cellGroups.map((g, i) => ({ ...g, sortOrder: i }));
      return {
        ...prev,
        cellGroups: [
          ...ordered,
          { ...input, id: `cg-${Date.now()}`, sortOrder: ordered.length },
        ],
      };
    });
  }, []);

  /** 목장 표시 순서 저장 (새가족팀은 항상 맨 앞) */
  const reorderCellGroups = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const byId = new Map(prev.cellGroups.map((g) => [g.id, g]));
      const picked = orderedIds
        .map((id) => byId.get(id))
        .filter((g): g is CellGroup => Boolean(g));
      const rest = prev.cellGroups.filter((g) => !orderedIds.includes(g.id));
      const merged = [...picked, ...rest];
      const newcomer = merged.filter((g) => isNewcomerTeamGroup(g));
      const regular = merged.filter((g) => !isNewcomerTeamGroup(g));
      return {
        ...prev,
        cellGroups: [...newcomer, ...regular].map((g, i) => ({
          ...g,
          sortOrder: i,
        })),
      };
    });
  }, []);

  const updateCellGroup = useCallback(
    (id: string, patch: Partial<CellGroup>) => {
      setData((prev) => ({
        ...prev,
        cellGroups: prev.cellGroups.map((g) =>
          g.id === id ? { ...g, ...patch } : g
        ),
      }));
    },
    []
  );

  const deleteCellGroup = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.cellGroups.find((g) => g.id === id);
      // 새가족 전용 목장은 섬김이 배정을 지키기 위해 지우지 않음 (교회 설정에서 숨김으로 전환)
      if (!target || isNewcomerTeamGroup(target)) return prev;
      const remaining = prev.cellGroups.filter((g) => g.id !== id);
      const fallbackId =
        remaining.find((g) => !isNewcomerTeamGroup(g))?.id ??
        remaining[0]?.id ??
        "";
      return {
        ...prev,
        cellGroups: remaining,
        members: prev.members.map((m) =>
          m.cellGroupId === id ? { ...m, cellGroupId: fallbackId } : m
        ),
      };
    });
  }, []);

  const restoreNewcomerTeam = useCallback(() => {
    setData((prev) => {
      if (prev.cellGroups.some((g) => isNewcomerTeamGroup(g))) return prev;
      const team: CellGroup = { ...INITIAL_CELL_GROUPS[0], leaderName: "미정" };
      return {
        ...prev,
        // 새가족팀은 항상 맨 앞, 나머지 목장은 지금 순서 그대로
        cellGroups: [team, ...prev.cellGroups].map((g, i) => ({ ...g, sortOrder: i })),
        settings: { ...prev.settings, newcomerTeamRemoved: false },
      };
    });
  }, []);

  const saveGroupYearSnapshot = useCallback((year: number) => {
    const today = getTodayISO();
    setData((prev) => {
      const activeGroups = prev.cellGroups.filter((g) => !isHiddenGroup(g));
      const entries = activeGroups.map((cg) => {
        const groupMembers = prev.members.filter(
          (m) => m.status === "출석" && m.cellGroupId === cg.id
        );
        return {
          groupId: cg.id,
          groupName: cg.name,
          leaderName: cg.leaderName,
          color: cg.color,
          isNewcomerTeam: isNewcomerTeamGroup(cg),
          memberIds: groupMembers.map((m) => m.id),
          memberNames: groupMembers.map((m) => m.name),
        };
      });

      const newSnapshot: CellGroupYearSnapshot = {
        id: `snap-${year}`,
        year,
        savedAt: today,
        groups: entries,
      };

      const nextSnapshots = [
        newSnapshot,
        ...prev.groupSnapshots.filter((s) => s.year !== year),
      ].sort((a, b) => b.year - a.year);

      // 각 성도의 개인 목장 이력에도 해당 연도 기록 자동 반영
      const nextMembers = prev.members.map((m) => {
        if (m.status !== "출석" || !m.cellGroupId) return m;
        const cg = activeGroups.find((g) => g.id === m.cellGroupId);
        if (!cg) return m;
        const existingHistory = (m.groupHistory ?? []).filter(
          (h) => h.year !== year
        );
        const updatedHistory: MemberGroupHistoryEntry[] = [
          {
            year,
            groupName: cg.name,
            leaderName: cg.leaderName,
            color: cg.color,
          },
          ...existingHistory,
        ].sort((a, b) => b.year - a.year);
        return { ...m, groupHistory: updatedHistory };
      });

      return {
        ...prev,
        groupSnapshots: nextSnapshots,
        members: nextMembers,
      };
    });
  }, []);

  const bulkAssignCellGroups = useCallback(
    (
      assignments: Record<string, string>,
      leaderByGroupId?: Record<string, string>
    ) => {
      setData((prev) => ({
        ...prev,
        cellGroups: leaderByGroupId
          ? prev.cellGroups.map((cg) =>
              cg.id in leaderByGroupId
                ? (() => {
                    const nextName = leaderByGroupId[cg.id] || cg.leaderName;
                    // 편성 보드에서 리더 이름을 바꾸면 이전에 고른 leaderId는 해제
                    return nextName === cg.leaderName
                      ? cg
                      : { ...cg, leaderName: nextName, leaderId: undefined };
                  })()
                : cg
            )
          : prev.cellGroups,
        members: prev.members.map((m) => {
          if (m.status !== "출석" || !(m.id in assignments)) return m;
          const nextGroupId = assignments[m.id];
          if (!nextGroupId) return m;
          return { ...m, cellGroupId: nextGroupId };
        }),
      }));
    },
    []
  );

  const addMinistryTeam = useCallback((input: Omit<MinistryTeam, "id">) => {
    setData((prev) => {
      const maxOrder = prev.ministryTeams.reduce(
        (acc, t, idx) => Math.max(acc, typeof t.sortOrder === "number" ? t.sortOrder : idx),
        -1
      );
      return {
        ...prev,
        ministryTeams: [
          ...prev.ministryTeams,
          { ...input, id: `mt-${Date.now()}`, sortOrder: maxOrder + 1 },
        ],
      };
    });
  }, []);

  const updateMinistryTeam = useCallback(
    (id: string, patch: Partial<Pick<MinistryTeam, "name" | "category">>) => {
      setData((prev) => ({
        ...prev,
        ministryTeams: prev.ministryTeams.map((t) => {
          if (t.id !== id) return t;
          const name = patch.name?.trim();
          const category = patch.category?.trim();
          return {
            ...t,
            ...(name ? { name } : {}),
            ...(category ? { category } : {}),
          };
        }),
      }));
    },
    []
  );

  const reorderMinistryTeams = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const byId = new Map(prev.ministryTeams.map((t) => [t.id, t]));
      const ordered: MinistryTeam[] = [];
      for (const id of orderedIds) {
        const t = byId.get(id);
        if (t) {
          ordered.push(t);
          byId.delete(id);
        }
      }
      // 목록에 없던 팀(동시 추가 등)은 뒤에 그대로
      for (const t of prev.ministryTeams) if (byId.has(t.id)) ordered.push(t);
      return {
        ...prev,
        ministryTeams: ordered.map((t, idx) => ({ ...t, sortOrder: idx })),
      };
    });
  }, []);

  const deleteMinistryTeam = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      ministryTeams: prev.ministryTeams.filter((t) => t.id !== id),
      members: prev.members.map((m) => ({
        ...m,
        ministryTeamIds: m.ministryTeamIds.filter((tid) => tid !== id),
      })),
    }));
  }, []);

  // ---- Programs ----
  const addProgram = useCallback(
    (input: {
      title: string;
      shortTitle?: string;
      description?: string;
      totalLessons: number;
      status: Program["status"];
    }) => {
      const count = Math.max(1, Math.min(30, input.totalLessons));
      const lessons: ProgramLesson[] = Array.from(
        { length: count },
        (_, idx) => ({
          number: idx + 1,
          title: `${idx + 1}강`,
        })
      );
      const newProgram: Program = {
        id: `prog-${Date.now()}`,
        title: input.title.trim(),
        shortTitle: (input.shortTitle || input.title).trim(),
        description: input.description?.trim() ?? "",
        totalLessons: count,
        lessons,
        status: input.status,
      };
      setData((prev) => ({
        ...prev,
        programs: [
          ...prev.programs,
          // 순서를 정해 둔 교회는 새 과정을 맨 끝에 (정한 적이 없으면 기존처럼 순서 값 없이 추가)
          prev.programs.some((p) => typeof p.sortOrder === "number")
            ? {
                ...newProgram,
                sortOrder:
                  Math.max(...prev.programs.map((p, i) => p.sortOrder ?? i)) + 1,
              }
            : newProgram,
        ],
      }));
    },
    []
  );

  const updateProgram = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          Program,
          "title" | "shortTitle" | "description" | "totalLessons" | "status" | "lessons"
        >
      >
    ) => {
      setData((prev) => ({
        ...prev,
        programs: prev.programs.map((p) => {
          if (p.id !== id) return p;
          const nextTotal = patch.totalLessons
            ? Math.max(1, Math.min(30, patch.totalLessons))
            : p.totalLessons;
          const baseLessons = patch.lessons ?? p.lessons;
          const nextLessons = Array.from({ length: nextTotal }, (_, idx) => {
            const existing = baseLessons.find((l) => l.number === idx + 1);
            return existing
              ? { number: idx + 1, title: existing.title.trim() || `${idx + 1}강` }
              : { number: idx + 1, title: `${idx + 1}강` };
          });
          return {
            ...p,
            ...patch,
            totalLessons: nextTotal,
            lessons: nextLessons,
          };
        }),
      }));
    },
    []
  );

  const reorderPrograms = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const byId = new Map(prev.programs.map((p) => [p.id, p]));
      const picked = orderedIds
        .map((id) => byId.get(id))
        .filter((p): p is Program => Boolean(p));
      const rest = prev.programs.filter((p) => !orderedIds.includes(p.id));
      return {
        ...prev,
        programs: [...picked, ...rest].map((p, i) => ({ ...p, sortOrder: i })),
      };
    });
  }, []);

  const deleteProgram = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      programs: prev.programs.filter((p) => p.id !== id),
    }));
  }, []);

  // ---- Settings ----
  const updateSettings = useCallback((patch: Partial<ChurchSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const updateSupportingDocument = useCallback(
    (slotId: string, patch: Partial<SupportingDocumentSlot>) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          supportingDocuments: prev.settings.supportingDocuments.map((slot) =>
            slot.id === slotId ? { ...slot, ...patch } : slot
          ),
        },
      }));
    },
    []
  );

  const addSupportingDocumentSlot = useCallback((label: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        supportingDocuments: [
          ...prev.settings.supportingDocuments,
          { id: `doc-${Date.now()}`, label: label.trim() },
        ],
      },
    }));
  }, []);

  const deleteSupportingDocumentSlot = useCallback((slotId: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        supportingDocuments: prev.settings.supportingDocuments.filter(
          (s) => s.id !== slotId
        ),
      },
    }));
  }, []);

  const addOfferingCategory = useCallback(
    (item: Omit<OfferingCategoryItem, "id">) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...(item.name.trim() === LEGACY_SUNDAY_OFFERING_NAME
            ? { keepSundayOfferingName: true }
            : {}),
          offeringCategories: [
            ...prev.settings.offeringCategories,
            { ...item, id: `off-${Date.now()}` },
          ],
        },
      }));
    },
    []
  );

  const updateOfferingCategory = useCallback(
    (id: string, patch: Partial<OfferingCategoryItem>) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          offeringCategories: prev.settings.offeringCategories.map((c) =>
            c.id === id ? { ...c, ...patch } : c
          ),
        },
      }));
    },
    []
  );

  const deleteOfferingCategory = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        offeringCategories: prev.settings.offeringCategories.filter(
          (c) => c.id !== id
        ),
      },
    }));
  }, []);

  const renameOfferingCategory = useCallback(
    (
      id: string,
      newName: string
    ): { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string } => {
      const next = newName.trim().replace(/\s+/g, " ");
      const cur = dataRef.current;
      const target = cur.settings.offeringCategories.find((c) => c.id === id);
      if (!target) return { ok: false, reason: "항목을 찾을 수 없습니다." };
      if (!next) return { ok: false, reason: "항목 이름을 입력해 주세요." };
      if (next === target.name) return { ok: true, updated: 0, lockedKept: 0 };
      if (
        cur.settings.offeringCategories.some(
          (c) => c.id !== id && c.name.trim().toLowerCase() === next.toLowerCase()
        )
      ) {
        return { ok: false, reason: `'${next}' 이름의 수입 항목이 이미 있습니다.` };
      }
      let updated = 0;
      let lockedKept = 0;
      for (const o of cur.offerings) {
        if (o.categoryId !== id || o.categoryName === next) continue;
        if (findLockedMonths(cur.financeMonthLocks, [o.date]).length > 0) lockedKept += 1;
        else updated += 1;
      }
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...(next === LEGACY_SUNDAY_OFFERING_NAME ? { keepSundayOfferingName: true } : {}),
          offeringCategories: prev.settings.offeringCategories.map((c) =>
            c.id === id ? { ...c, name: next } : c
          ),
        },
        // 결재 완료(확인 잠금)된 달의 거래는 저장된 값 그대로 보존 (서버 잠금과 일치)
        offerings: prev.offerings.map((o) =>
          o.categoryId === id &&
          o.categoryName !== next &&
          findLockedMonths(prev.financeMonthLocks, [o.date]).length === 0
            ? { ...o, categoryName: next }
            : o
        ),
        deletedOfferings: prev.deletedOfferings.map((d) =>
          d.record.categoryId === id && d.record.categoryName !== next
            ? { ...d, record: { ...d.record, categoryName: next } }
            : d
        ),
      }));
      return { ok: true, updated, lockedKept };
    },
    []
  );

  const reorderOfferingCategories = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const next = reorderWithinSlots(prev.settings.offeringCategories, orderedIds);
      return next === prev.settings.offeringCategories
        ? prev
        : { ...prev, settings: { ...prev.settings, offeringCategories: next } };
    });
  }, []);

  const reorderExpenseCategories = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const next = groupContiguous(
        reorderWithinSlots(prev.settings.expenseCategories, orderedIds)
      );
      return next === prev.settings.expenseCategories
        ? prev
        : { ...prev, settings: { ...prev.settings, expenseCategories: next } };
    });
  }, []);

  const reorderExpenseGroups = useCallback((orderedGroupNames: string[]) => {
    setData((prev) => {
      const groups = new Map<string, ExpenseCategoryItem[]>();
      // 넘긴 순서대로 먼저 자리를 만들고, 목록에 없던 대분류(동시 추가 등)는 뒤에 그대로
      const existing = new Set(prev.settings.expenseCategories.map((c) => c.groupName));
      for (const name of orderedGroupNames) if (existing.has(name)) groups.set(name, []);
      for (const c of prev.settings.expenseCategories) {
        const list = groups.get(c.groupName);
        if (list) list.push(c);
        else groups.set(c.groupName, [c]);
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          expenseCategories: Array.from(groups.values()).flat(),
        },
      };
    });
  }, []);

  const addExpenseCategory = useCallback(
    (item: Omit<ExpenseCategoryItem, "id">) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          // 같은 대분류의 마지막 항목 바로 뒤에 (새 대분류면 맨 끝)
          expenseCategories: groupContiguous([
            ...prev.settings.expenseCategories,
            { ...item, id: `exp-${Date.now()}` },
          ]),
        },
      }));
    },
    []
  );

  const updateExpenseCategory = useCallback(
    (id: string, patch: Partial<ExpenseCategoryItem>) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          expenseCategories: prev.settings.expenseCategories.map((c) =>
            c.id === id ? { ...c, ...patch } : c
          ),
        },
      }));
    },
    []
  );

  const deleteExpenseCategory = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        expenseCategories: prev.settings.expenseCategories.filter(
          (c) => c.id !== id
        ),
      },
    }));
  }, []);

  const renameExpenseGroup = useCallback(
    (oldGroupName: string, newGroupName: string) => {
      const next = newGroupName.trim();
      if (!next || next === oldGroupName) return;
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          expenseCategories: prev.settings.expenseCategories.map((c) =>
            c.groupName === oldGroupName ? { ...c, groupName: next } : c
          ),
        },
        // 결재 완료(확인 잠금)된 달의 지출은 기존 대분류명 그대로 보존 (서버 잠금과 일치)
        expenses: prev.expenses.map((e) =>
          e.groupName === oldGroupName &&
          findLockedMonths(prev.financeMonthLocks, [e.date]).length === 0
            ? { ...e, groupName: next }
            : e
        ),
      }));
    },
    []
  );

  const renameExpenseCategory = useCallback(
    (
      id: string,
      newName: string,
      groupName?: string
    ): { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string } => {
      const next = newName.trim().replace(/\s+/g, " ");
      const cur = dataRef.current;
      const target = cur.settings.expenseCategories.find((c) => c.id === id);
      if (!target) return { ok: false, reason: "항목을 찾을 수 없습니다." };
      if (!next) return { ok: false, reason: "항목 이름을 입력해 주세요." };
      if (next === target.name) return { ok: true, updated: 0, lockedKept: 0 };
      const checkGroup = groupName ?? target.groupName;
      const dup = cur.settings.expenseCategories.some(
        (c) =>
          c.id !== id &&
          c.groupName === checkGroup &&
          c.name.trim().toLowerCase() === next.toLowerCase()
      );
      if (dup) {
        return {
          ok: false,
          reason: `'${checkGroup}' 대분류에 같은 이름의 중분류가 이미 있습니다.`,
        };
      }
      let updated = 0;
      let lockedKept = 0;
      for (const e of cur.expenses) {
        if (e.categoryId !== id || e.categoryName === next) continue;
        if (findLockedMonths(cur.financeMonthLocks, [e.date]).length > 0) lockedKept += 1;
        else updated += 1;
      }
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          expenseCategories: prev.settings.expenseCategories.map((c) =>
            c.id === id ? { ...c, name: next } : c
          ),
        },
        // 고정 지출 템플릿: 항목은 ID로 연결 — 제목을 예전 항목명 그대로 쓰던 것만 새 이름으로
        recurringExpenseTemplates: prev.recurringExpenseTemplates.map((t) =>
          t.categoryId === id && t.title?.trim() === target.name
            ? { ...t, title: next, updatedAt: new Date().toISOString() }
            : t
        ),
        // 결재 완료(확인 잠금)된 달의 지출은 저장된 값 그대로 보존 (서버 잠금과 일치)
        expenses: prev.expenses.map((e) =>
          e.categoryId === id &&
          e.categoryName !== next &&
          findLockedMonths(prev.financeMonthLocks, [e.date]).length === 0
            ? { ...e, categoryName: next }
            : e
        ),
        deletedExpenses: prev.deletedExpenses.map((d) =>
          d.record.categoryId === id && d.record.categoryName !== next
            ? { ...d, record: { ...d.record, categoryName: next } }
            : d
        ),
      }));
      return { ok: true, updated, lockedKept };
    },
    []
  );

  const deleteExpenseGroup = useCallback((groupName: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        expenseCategories: prev.settings.expenseCategories.filter(
          (c) => c.groupName !== groupName
        ),
      },
    }));
  }, []);

  const moveExpenseCategory = useCallback(
    (
      id: string,
      toGroupName: string,
      newName?: string
    ): { ok: true; updated: number; lockedKept: number } | { ok: false; reason: string } => {
      const cur = dataRef.current;
      const target = cur.settings.expenseCategories.find((c) => c.id === id);
      if (!target) return { ok: false, reason: "항목을 찾을 수 없습니다." };
      if (!canWriteKey("settings") || !canWriteKey("expenses")) {
        return { ok: false, reason: "이 화면에서 항목을 옮길 권한이 없습니다." };
      }
      const fromGroup = target.groupName;
      if (toGroupName === fromGroup) return { ok: true, updated: 0, lockedKept: 0 };
      const siblings = cur.settings.expenseCategories.filter(
        (c) => c.groupName === toGroupName
      );
      if (siblings.length === 0) {
        return { ok: false, reason: `'${toGroupName}' 대분류를 찾을 수 없습니다.` };
      }
      const key = (s: string) => s.replace(/\s+/g, "").toLowerCase();
      const dup = siblings.find((c) => key(c.name) === key(newName ?? target.name));
      if (dup) {
        return {
          ok: false,
          reason: `'${toGroupName}' 대분류에 '${dup.name}' 항목이 이미 있어${
            dup.isHidden ? "(숨김)" : ""
          } 옮길 수 없습니다. 둘 중 하나의 이름을 먼저 바꿔 주세요.`,
        };
      }
      let updated = 0;
      let lockedKept = 0;
      for (const e of cur.expenses) {
        if (e.categoryId !== id) continue;
        if (findLockedMonths(cur.financeMonthLocks, [e.date]).length > 0) lockedKept += 1;
        else updated += 1;
      }
      logAudit([
        {
          area: "expense",
          action: "update",
          targetId: `category:${id}`,
          summary: `지출 항목 '${target.name}' 대분류 이동`,
          changes: [
            { field: "groupName", label: "대분류", before: fromGroup, after: toGroupName },
          ],
          note: `지출 기록 ${updated + lockedKept}건과 모든 연도 예산이 새 대분류로 집계됩니다 (금액 변동 없음)`,
        },
      ]);
      setData((prev) => {
        const cat = prev.settings.expenseCategories.find((c) => c.id === id);
        if (!cat) return prev;
        return {
          ...prev,
          settings: {
            ...prev.settings,
            // 원래 자리에서 빼고 대상 대분류의 맨 아래로
            expenseCategories: groupContiguous([
              ...prev.settings.expenseCategories.filter((c) => c.id !== id),
              { ...cat, groupName: toGroupName },
            ]),
          },
          // 결재 완료(확인 잠금)된 달의 지출은 저장된 값 그대로 보존 (서버 잠금과 일치)
          expenses: prev.expenses.map((e) =>
            e.categoryId === id &&
            e.groupName !== toGroupName &&
            findLockedMonths(prev.financeMonthLocks, [e.date]).length === 0
              ? { ...e, groupName: toGroupName }
              : e
          ),
          deletedExpenses: prev.deletedExpenses.map((d) =>
            d.record.categoryId === id && d.record.groupName !== toGroupName
              ? { ...d, record: { ...d.record, groupName: toGroupName } }
              : d
          ),
        };
      });
      return { ok: true, updated, lockedKept };
    },
    [canWriteKey, logAudit, setData]
  );

  const saveYearBudgets = useCallback(
    (year: number, patch: BudgetPatch) => {
      if (!canWriteKey("settings")) return false;
      const settings = dataRef.current.settings;
      if (isBudgetYearLocked(settings, year)) return false;
      const changes = diffYearBudget(settings, year, patch);
      // 아직 편성 전인 새해는 바뀐 금액이 없어도 저장하면 그해 예산으로 확정
      if (changes.length === 0 && getBudgetSource(settings, year) !== "carryover") return true;
      logAudit(buildBudgetAudit(settings, year, changes));
      setData((prev) => ({
        ...prev,
        settings: writeYearBudgets(prev.settings, year, patch),
      }));
      return true;
    },
    [canWriteKey, logAudit, setData]
  );

  const setBudgetYearLock = useCallback(
    (year: number, locked: boolean) => {
      if (!canWriteKey("settings")) return false;
      logAudit([
        {
          area: "month_lock",
          action: locked ? "lock" : "unlock",
          targetId: budgetAuditTarget(year),
          summary: `${year}년 예산 확정 잠금${locked ? "" : " 해제"}`,
          changes: [],
        },
      ]);
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lockedBudgetYears: {
            ...prev.settings.lockedBudgetYears,
            [String(year)]: locked,
          },
        },
      }));
      return true;
    },
    [canWriteKey, logAudit, setData]
  );

  // ---- Bank Accounts ----
  const addBankAccount = useCallback((item: Omit<BankAccount, "id">) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        bankAccounts: [
          ...prev.settings.bankAccounts,
          { ...item, id: `acc-${Date.now()}` },
        ],
      },
    }));
  }, []);

  // 통장 기초잔액(초기 이월금) 변경 감사 로그 — 금액 입력 중 연속 변경은 1.5초 묶어서 1건 기록
  const balanceAuditRef = useRef(
    new Map<string, { name: string; before: number; after: number; timer: number }>()
  );
  const updateBankAccount = useCallback(
    (id: string, patch: Partial<BankAccount>) => {
      const acc = dataRef.current.settings.bankAccounts.find((a) => a.id === id);
      if (
        acc &&
        patch.initialBalance !== undefined &&
        patch.initialBalance !== acc.initialBalance &&
        canWriteKey("settings")
      ) {
        const pending = balanceAuditRef.current.get(id);
        if (pending) window.clearTimeout(pending.timer);
        const entry = {
          name: patch.name ?? acc.name,
          before: pending ? pending.before : acc.initialBalance,
          after: patch.initialBalance,
          timer: 0,
        };
        entry.timer = window.setTimeout(() => {
          balanceAuditRef.current.delete(id);
          if (entry.before === entry.after) return;
          const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
          logAudit([
            {
              area: "account",
              action: "update",
              targetId: id,
              summary: `${entry.name} 기초잔액(초기 이월금) 변경`,
              changes: [
                {
                  field: "initialBalance",
                  label: "기초잔액",
                  before: won(entry.before),
                  after: won(entry.after),
                },
              ],
              note: "기초잔액 변경은 전체 기간 잔액에 소급 반영됩니다",
            },
          ]);
        }, 1500);
        balanceAuditRef.current.set(id, entry);
      }
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          bankAccounts: prev.settings.bankAccounts.map((acc) =>
            acc.id === id ? { ...acc, ...patch } : acc
          ),
        },
      }));
    },
    [canWriteKey, logAudit, setData]
  );

  const setYearlyOpeningBalance = useCallback(
    (year: number, amount: number | null) => {
      if (!Number.isInteger(year) || year < 1990 || year > 2100) return;
      if (amount !== null && !Number.isFinite(amount)) return;
      const key = String(year);
      const current = dataRef.current.settings.yearlyOpeningBalances ?? {};
      const before = current[key];
      const after = amount === null ? undefined : Math.round(amount);
      if (before === after) return;
      if (canWriteKey("settings")) {
        const won = (n: number | undefined) =>
          n === undefined ? "자동 이월" : `${n.toLocaleString("ko-KR")}원`;
        logAudit([
          {
            area: "account",
            action: after === undefined ? "delete" : before === undefined ? "create" : "update",
            targetId: `opening-${key}`,
            summary: `${key}년 연초 확정 이월금(주통장) ${
              after === undefined ? "해제" : before === undefined ? "확정" : "변경"
            }`,
            changes: [
              {
                field: "yearlyOpeningBalances",
                label: `${key}년 연초 이월금`,
                before: won(before),
                after: won(after),
              },
            ],
            note: "확정 이월금이 있는 연도부터는 그 금액 + 그해 이후 수입·지출로 잔액을 계산합니다",
          },
        ]);
      }
      setData((prev) => {
        const next = { ...(prev.settings.yearlyOpeningBalances ?? {}) };
        if (after === undefined) delete next[key];
        else next[key] = after;
        return {
          ...prev,
          settings: { ...prev.settings, yearlyOpeningBalances: next },
        };
      });
    },
    [canWriteKey, logAudit, setData]
  );

  const deleteBankAccount = useCallback((id: string) => {
    setData((prev) => {
      if (prev.settings.bankAccounts.length <= 1) return prev;
      // 주통장(헌금·운영 계좌)은 삭제 불가
      if (findPrimaryOperatingAccount(prev.settings.bankAccounts)?.id === id) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          bankAccounts: prev.settings.bankAccounts.filter(
            (acc) => acc.id !== id
          ),
        },
      };
    });
  }, []);

  // ---- Offerings & External Donors ----
  // (모든 헌금·수입 변경은 월별 확인 잠금 검사 + 재정 감사 로그 자동 기록을 거칩니다)
  const addOffering = useCallback(
    (input: Omit<OfferingRecord, "id" | "createdAt">) => {
      const record: OfferingRecord = {
        ...input,
        id: `of-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      if (blockIfLocked([record.date])) return record;
      const allowed = canWriteKey("offerings");
      setData((prev) =>
        findLockedMonths(prev.financeMonthLocks, [record.date]).length
          ? prev
          : { ...prev, offerings: [record, ...prev.offerings] }
      );
      if (allowed) {
        logAudit([
          {
            area: "income",
            action: "create",
            targetId: record.id,
            targetDate: record.date,
            summary: summarizeOffering(record),
            changes: snapshotOffering(record, "after", bankAccountsRef.current),
          },
        ]);
      }
      return record;
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const addOfferingsBulk = useCallback(
    (inputs: Omit<OfferingRecord, "id" | "createdAt">[]) => {
      const now = new Date().toISOString();
      const stamp = Date.now();
      const created: OfferingRecord[] = inputs.map((input, idx) => ({
        ...input,
        id: `of-bulk-${stamp}-${idx}`,
        createdAt: now,
      }));
      if (created.length === 0) return;
      // 잠긴 달이 하나라도 섞이면 일괄 입력 전체 차단
      if (blockIfLocked(created.map((c) => c.date))) return;
      const allowed = canWriteKey("offerings");
      setData((prev) =>
        findLockedMonths(
          prev.financeMonthLocks,
          created.map((c) => c.date)
        ).length
          ? prev
          : { ...prev, offerings: [...created, ...prev.offerings] }
      );
      if (allowed) {
        logAudit(
          created.map((c) => ({
            area: "income" as const,
            action: "bulk_create" as const,
            targetId: c.id,
            targetDate: c.date,
            summary: summarizeOffering(c),
            changes: snapshotOffering(c, "after", bankAccountsRef.current),
            note: `일괄 입력 ${created.length}건 중 1건`,
          }))
        );
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const updateOffering = useCallback(
    (id: string, patch: Partial<OfferingRecord>): boolean => {
      const before = dataRef.current.offerings.find((o) => o.id === id);
      if (!before) return false;
      const after: OfferingRecord = { ...before, ...patch };
      if (blockIfLocked([before.date, after.date])) return false;
      if (!canWriteKey("offerings")) {
        notifyWriteBlocked();
        return false;
      }
      setData((prev) => {
        const cur = prev.offerings.find((o) => o.id === id);
        if (
          cur &&
          findLockedMonths(prev.financeMonthLocks, [
            cur.date,
            patch.date ?? cur.date,
          ]).length
        ) {
          return prev;
        }
        return {
          ...prev,
          offerings: prev.offerings.map((o) =>
            o.id === id ? { ...o, ...patch } : o
          ),
        };
      });
      const changes = diffOffering(before, after, bankAccountsRef.current);
      if (changes.length > 0) {
        logAudit([
          {
            area: "income",
            action: "update",
            targetId: id,
            targetDate: after.date,
            summary: summarizeOffering(after),
            changes,
          },
        ]);
      }
      return true;
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const deleteOffering = useCallback(
    (id: string) => {
      const before = dataRef.current.offerings.find((o) => o.id === id);
      if (before && blockIfLocked([before.date])) return;
      const allowed = canWriteKey("offerings");
      setData((prev) => {
        const cur = prev.offerings.find((o) => o.id === id);
        if (cur && findLockedMonths(prev.financeMonthLocks, [cur.date]).length) {
          return prev;
        }
        return { ...prev, offerings: prev.offerings.filter((o) => o.id !== id) };
      });
      if (allowed && before) {
        logAudit([
          {
            area: "income",
            action: "permanent_delete",
            targetId: id,
            targetDate: before.date,
            summary: summarizeOffering(before),
            changes: snapshotOffering(before, "before", bankAccountsRef.current),
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const softDeleteOffering = useCallback(
    (id: string, reason: string) => {
      const before = dataRef.current.offerings.find((o) => o.id === id);
      if (!before) return;
      if (blockIfLocked([before.date])) return;
      const allowed = canWriteKey("offerings") && canWriteKey("deletedOfferings");
      const finalReason = reason.trim() || "사유 미기재";
      setData((prev) => {
        const target = prev.offerings.find((o) => o.id === id);
        if (!target) return prev;
        if (findLockedMonths(prev.financeMonthLocks, [target.date]).length) {
          return prev;
        }
        const deletedEntry: DeletedOfferingRecord = {
          record: target,
          deletedAt: new Date().toISOString(),
          reason: finalReason,
        };
        return {
          ...prev,
          offerings: prev.offerings.filter((o) => o.id !== id),
          deletedOfferings: [deletedEntry, ...prev.deletedOfferings],
        };
      });
      if (allowed) {
        logAudit([
          {
            area: "income",
            action: "delete",
            targetId: id,
            targetDate: before.date,
            summary: summarizeOffering(before),
            changes: snapshotOffering(before, "before", bankAccountsRef.current),
            note: `삭제 사유: ${finalReason}`,
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const restoreOffering = useCallback(
    (offeringId: string) => {
      const entry = dataRef.current.deletedOfferings.find(
        (d) => d.record.id === offeringId
      );
      if (!entry) return;
      if (blockIfLocked([entry.record.date])) return;
      const allowed = canWriteKey("offerings") && canWriteKey("deletedOfferings");
      setData((prev) => {
        const found = prev.deletedOfferings.find(
          (d) => d.record.id === offeringId
        );
        if (!found) return prev;
        if (findLockedMonths(prev.financeMonthLocks, [found.record.date]).length) {
          return prev;
        }
        return {
          ...prev,
          offerings: [found.record, ...prev.offerings],
          deletedOfferings: prev.deletedOfferings.filter(
            (d) => d.record.id !== offeringId
          ),
        };
      });
      if (allowed) {
        logAudit([
          {
            area: "income",
            action: "restore",
            targetId: offeringId,
            targetDate: entry.record.date,
            summary: summarizeOffering(entry.record),
            changes: snapshotOffering(entry.record, "after", bankAccountsRef.current),
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const permanentlyDeleteOffering = useCallback(
    (offeringId: string) => {
      const entry = dataRef.current.deletedOfferings.find(
        (d) => d.record.id === offeringId
      );
      const allowed = canWriteKey("deletedOfferings");
      setData((prev) => ({
        ...prev,
        deletedOfferings: prev.deletedOfferings.filter(
          (d) => d.record.id !== offeringId
        ),
      }));
      if (allowed && entry) {
        logAudit([
          {
            area: "income",
            action: "permanent_delete",
            targetId: offeringId,
            targetDate: entry.record.date,
            summary: summarizeOffering(entry.record),
            changes: snapshotOffering(entry.record, "before", bankAccountsRef.current),
            note: "휴지통에서 영구 삭제",
          },
        ]);
      }
    },
    [canWriteKey, logAudit, setData]
  );

  const addExternalDonor = useCallback(
    (input: Omit<ExternalDonor, "id" | "createdAt">) => {
      const donor: ExternalDonor = {
        ...input,
        id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAt: getTodayISO(),
      };
      setData((prev) => ({
        ...prev,
        externalDonors: [donor, ...prev.externalDonors],
      }));
      return donor;
    },
    []
  );

  const updateExternalDonor = useCallback(
    (id: string, patch: Partial<ExternalDonor>) => {
      const cur = dataRef.current;
      const before = cur.externalDonors.find((d) => d.id === id);
      const oldName = before?.name.trim() ?? "";
      const newName = (patch.name ?? before?.name ?? "").trim();
      const nameChanged = Boolean(before && oldName && newName && oldName !== newName);
      // 이름이 바뀌면 이 분의 외부 헌금 기록(externalDonorId 연결 + 이름으로만 연결된 기록)의
      // 헌금자·주보 표기도 함께 변경하고, 이름으로만 연결돼 있던 기록에는 externalDonorId 를 채워 둠
      // (확인 잠금된 달은 기존 표기 유지 → 바꾸기 전 이름을 previousNames 에 보관해 영수증·누계가 계속 이어짐, 4-2.32 → 4-2.38)
      const owned =
        nameChanged && canWriteKey("offerings")
          ? getExternalDonorOfferings(cur.offerings, id, cur.externalDonors)
          : [];
      const lockedOwned = owned.filter(
        (o) => findLockedMonths(cur.financeMonthLocks, [o.date]).length > 0
      );
      const renameTargets = owned.filter(
        (o) =>
          findLockedMonths(cur.financeMonthLocks, [o.date]).length === 0 &&
          (o.donorName.trim() === oldName ||
            (o.bulletinName ?? "").trim() === oldName ||
            o.externalDonorId !== id)
      );
      const renamed = new Map<string, OfferingRecord>();
      renameTargets.forEach((o) => {
        renamed.set(o.id, {
          ...o,
          externalDonorId: id,
          donorName: o.donorName.trim() === oldName ? newName : o.donorName,
          bulletinName:
            (o.bulletinName ?? "").trim() === oldName ? newName : o.bulletinName,
        });
      });
      // 잠긴 달에 옛 이름 표기가 남는 경우에만 바꾸기 전 이름을 보관 (새 이름과 같은 항목은 정리)
      const keepsOldName = lockedOwned.some(
        (o) => o.donorName.trim() === oldName || o.externalDonorId !== id
      );
      const prevNames = nameChanged
        ? Array.from(
            new Set([...(before?.previousNames ?? []), ...(keepsOldName ? [oldName] : [])])
          ).filter((n) => n.trim() && n.trim() !== newName)
        : before?.previousNames;
      const nextPatch: Partial<ExternalDonor> = nameChanged
        ? { ...patch, previousNames: prevNames && prevNames.length > 0 ? prevNames : undefined }
        : patch;
      setData((prev) => ({
        ...prev,
        externalDonors: prev.externalDonors.map((d) => {
          if (d.id !== id) return d;
          const next: ExternalDonor = { ...d, ...nextPatch };
          // 비운 선택 항목(undefined)은 키 자체를 제거 → 클라우드 jsonb 에서도 확실히 비워짐
          (Object.keys(nextPatch) as (keyof ExternalDonor)[]).forEach((k) => {
            if (nextPatch[k] === undefined) delete (next as Partial<ExternalDonor>)[k];
          });
          return next;
        }),
        offerings:
          renamed.size > 0
            ? prev.offerings.map((o) =>
                renamed.has(o.id) &&
                findLockedMonths(prev.financeMonthLocks, [o.date]).length === 0
                  ? (renamed.get(o.id) as OfferingRecord)
                  : o
              )
            : prev.offerings,
      }));
      if (renamed.size > 0) {
        logAudit(
          renameTargets.flatMap((o) => {
            const after = renamed.get(o.id) as OfferingRecord;
            const changes = diffOffering(o, after, bankAccountsRef.current);
            return changes.length > 0
              ? [
                  {
                    area: "income" as const,
                    action: "update" as const,
                    targetId: o.id,
                    targetDate: after.date,
                    summary: summarizeOffering(after),
                    changes,
                    note: `외부 헌금자 이름 변경(${oldName} → ${newName}) 동기화`,
                  },
                ]
              : [];
          })
        );
      }
      return { renamedCount: renamed.size, lockedKept: lockedOwned.length };
    },
    [canWriteKey, logAudit, setData]
  );

  const deleteExternalDonor = useCallback(
    (id: string) => {
      const cur = dataRef.current;
      const donor = cur.externalDonors.find((d) => d.id === id);
      if (!donor) return { ok: false, message: "외부 헌금자를 찾을 수 없습니다." };
      // 올해 헌금 기록이 1건이라도 있으면 실수 삭제 차단 (연말 영수증 발급 후 정리, 4-2.38)
      const yearPrefix = `${new Date().getFullYear()}-`;
      const thisYear = getExternalDonorOfferings(cur.offerings, id, cur.externalDonors).filter(
        (o) => o.date.startsWith(yearPrefix)
      );
      if (thisYear.length > 0) {
        return { ok: false, message: THIS_YEAR_DELETE_BLOCK_MESSAGE };
      }
      if (!canWriteKey("externalDonors")) {
        notifyWriteBlocked();
        return { ok: false, message: "외부 헌금자 주소록을 수정할 권한이 없습니다." };
      }
      setData((prev) => ({
        ...prev,
        externalDonors: prev.externalDonors.filter((d) => d.id !== id),
      }));
      return { ok: true, message: `'${donor.name}'님을 외부 헌금자 주소록에서 삭제했습니다.` };
    },
    [canWriteKey, setData]
  );

  // ---- 외부 헌금자 → 성도로 합치기 ----
  //  - 이 분의 과거·올해 외부 헌금 기록 전체를 선택한 성도 명의(donorType member)로 이관
  //  - 확인 잠금된 달 기록이 하나라도 있으면 전체 중단 (잠긴 달·건수 안내 → 해제 후 진행)
  //  - 성도의 빈 연락처·이메일·주소·주민등록번호만 보충 (이미 값이 있으면 덮어쓰지 않음)
  //  - 주소록 행 삭제 + 재정 감사 로그 기록 (주민등록번호 원문은 로그에 절대 남기지 않음)
  const mergeExternalDonorIntoMember = useCallback(
    (donorId: string, memberId: string): ExternalDonorMergeResult => {
      const cur = dataRef.current;
      const empty: ExternalDonorMergeResult = {
        ok: false,
        message: "",
        movedCount: 0,
        movedSum: 0,
        lockedMonths: [],
        lockedCount: 0,
        filledFields: [],
        skippedFields: [],
      };
      const donor = cur.externalDonors.find((d) => d.id === donorId);
      const member = cur.members.find((m) => m.id === memberId);
      if (!donor || !member) {
        return { ...empty, message: "외부 헌금자 또는 합칠 성도를 찾을 수 없습니다." };
      }
      if (!canWriteKey("offerings") || !canWriteKey("externalDonors")) {
        return {
          ...empty,
          message: "헌금 기록을 옮길 권한이 없습니다. 담임목사·재정 담당자 계정에서 진행해 주세요.",
        };
      }
      const targets = getExternalDonorOfferings(cur.offerings, donorId, cur.externalDonors);
      const movedSum = targets.reduce((acc, o) => acc + (o.amount || 0), 0);
      const lockedMonths = findLockedMonths(
        cur.financeMonthLocks,
        targets.map((o) => o.date)
      );
      if (lockedMonths.length > 0) {
        const lockedSet = new Set(lockedMonths);
        const lockedCount = targets.filter((o) => lockedSet.has(o.date.slice(0, 7))).length;
        return {
          ...empty,
          movedCount: targets.length,
          movedSum,
          lockedMonths,
          lockedCount,
          message: `확인 잠금된 ${lockedMonths
            .map(formatMonthLabel)
            .join(", ")}에 이 분의 헌금 기록 ${lockedCount}건이 있어 합칠 수 없습니다. 담임목사가 해당 달의 잠금을 해제한 뒤 다시 진행해 주세요.`,
        };
      }

      // 성도 정보 보충 (빈 칸만) — 교적 수정 권한(담임목사)일 때만
      const fill: Partial<Member> = {};
      const fillable: { key: "phone" | "email" | "address" | "residentId"; label: string }[] = [
        { key: "phone", label: "연락처" },
        { key: "email", label: "이메일" },
        { key: "address", label: "주소" },
        { key: "residentId", label: "주민등록번호" },
      ];
      const candidates = fillable.filter(
        ({ key }) => !(member[key] ?? "").trim() && (donor[key] ?? "").trim()
      );
      const canFillMember = canWriteKey("members");
      if (canFillMember) {
        candidates.forEach(({ key }) => {
          const v = (donor[key] ?? "").trim();
          fill[key] = key === "residentId" ? normalizeResidentId(v) : v;
        });
      }
      const filledFields = canFillMember ? candidates.map((c) => c.label) : [];
      const skippedFields = canFillMember ? [] : candidates.map((c) => c.label);

      const donorNames = externalDonorNames(donor);
      const moved = new Map<string, OfferingRecord>();
      targets.forEach((o) => {
        const next: OfferingRecord = {
          ...o,
          donorType: "member",
          memberId: member.id,
          donorName: member.name,
          bulletinName:
            o.bulletinName && donorNames.includes(o.bulletinName.trim())
              ? member.name
              : o.bulletinName,
        };
        delete next.externalDonorId;
        if (!next.bulletinName) delete next.bulletinName;
        moved.set(o.id, next);
      });

      // setData 갱신 함수는 나중에 실행될 수 있으므로 그 안에서 바꾼 값으로 성공 여부를 판단하지 않음
      // (잠금 여부는 위에서 이미 확인, 아래는 동시 변경 대비 이중 방어)
      setData((prev) => {
        if (findLockedMonths(prev.financeMonthLocks, targets.map((o) => o.date)).length > 0) {
          return prev;
        }
        return {
          ...prev,
          offerings:
            moved.size > 0 ? prev.offerings.map((o) => moved.get(o.id) ?? o) : prev.offerings,
          externalDonors: prev.externalDonors.filter((d) => d.id !== donorId),
          ...(Object.keys(fill).length > 0
            ? {
                members: prev.members.map((m) => (m.id === member.id ? { ...m, ...fill } : m)),
              }
            : {}),
        };
      });
      const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
      const total = targets.length;
      logAudit([
        {
          area: "income",
          action: "update",
          targetId: donorId,
          summary: `외부 헌금자 '${donor.name}' → 성도 '${member.name}' 합치기 · 헌금 ${total}건 ${won(movedSum)} 이관`,
          changes: [
            {
              field: "donorType",
              label: "헌금자 구분",
              before: `외부 헌금자 ${donor.name}`,
              after: `성도 ${member.name}`,
            },
            {
              field: "movedCount",
              label: "이관한 헌금 기록",
              before: "",
              after: `${total}건 · ${won(movedSum)}${
                total > 0 ? ` (${targets[0].date} ~ ${targets[total - 1].date})` : ""
              }`,
            },
            ...(filledFields.length > 0
              ? [
                  {
                    field: "memberFill",
                    label: "성도 정보 보충(빈 칸만)",
                    before: "",
                    // 항목 이름만 기록 — 주민등록번호 등 값 원문은 남기지 않음
                    after: filledFields.join("·"),
                  },
                ]
              : []),
            {
              field: "externalDonor",
              label: "외부 헌금자 주소록",
              before: donor.name,
              after: "삭제(성도로 합침)",
            },
          ],
          note: [
            skippedFields.length > 0
              ? `교적 수정 권한이 없어 ${skippedFields.join("·")} 보충은 건너뜀`
              : "",
            "주민등록번호 원문은 기록하지 않음",
          ]
            .filter(Boolean)
            .join(" · "),
        },
        ...targets.flatMap((o) => {
          const after = moved.get(o.id) as OfferingRecord;
          const changes = diffOffering(o, after, bankAccountsRef.current);
          return changes.length > 0
            ? [
                {
                  area: "income" as const,
                  action: "update" as const,
                  targetId: o.id,
                  targetDate: o.date,
                  summary: summarizeOffering(after),
                  changes,
                  note: `외부 헌금자 → 성도 합치기 (${donor.name} → ${member.name}, ${total}건 중 1건)`,
                },
              ]
            : [];
        }),
      ]);

      return {
        ok: true,
        message: `'${donor.name}'님의 헌금 기록 ${total}건(${won(movedSum)})을 성도 '${member.name}'님 명의로 옮기고 외부 헌금자 주소록을 정리했습니다.${
          filledFields.length > 0 ? ` 성도 정보에 ${filledFields.join("·")}을(를) 보충했습니다.` : ""
        }${
          skippedFields.length > 0
            ? ` (${skippedFields.join("·")}은(는) 교적 수정 권한이 없어 보충하지 못했습니다.)`
            : ""
        }`,
        movedCount: total,
        movedSum,
        lockedMonths: [],
        lockedCount: 0,
        filledFields,
        skippedFields,
      };
    },
    [canWriteKey, logAudit, setData]
  );

  // ---- Expenses & Recurring Templates ----
  // (모든 지출 변경은 월별 확인 잠금 검사 + 재정 감사 로그 자동 기록을 거칩니다)
  const addExpense = useCallback(
    (input: Omit<ExpenseRecord, "id" | "createdAt">) => {
      const record: ExpenseRecord = {
        ...input,
        id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      if (blockIfLocked([record.date])) return record;
      const allowed = canWriteKey("expenses");
      setData((prev) =>
        findLockedMonths(prev.financeMonthLocks, [record.date]).length
          ? prev
          : { ...prev, expenses: [record, ...prev.expenses] }
      );
      if (allowed) {
        logAudit([
          {
            area: "expense",
            action: "create",
            targetId: record.id,
            targetDate: record.date,
            summary: summarizeExpense(record),
            changes: snapshotExpense(record, "after", bankAccountsRef.current),
          },
        ]);
      }
      return record;
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const addExpensesBulk = useCallback(
    (inputs: Omit<ExpenseRecord, "id" | "createdAt">[]) => {
      const now = new Date().toISOString();
      const stamp = Date.now();
      const created: ExpenseRecord[] = inputs.map((input, idx) => ({
        ...input,
        id: `ex-bulk-${stamp}-${idx}`,
        createdAt: now,
      }));
      if (created.length === 0) return;
      if (blockIfLocked(created.map((c) => c.date))) return;
      const allowed = canWriteKey("expenses");
      setData((prev) =>
        findLockedMonths(
          prev.financeMonthLocks,
          created.map((c) => c.date)
        ).length
          ? prev
          : { ...prev, expenses: [...created, ...prev.expenses] }
      );
      if (allowed) {
        logAudit(
          created.map((c) => ({
            area: "expense" as const,
            action: "bulk_create" as const,
            targetId: c.id,
            targetDate: c.date,
            summary: summarizeExpense(c),
            changes: snapshotExpense(c, "after", bankAccountsRef.current),
            note: `일괄 입력 ${created.length}건 중 1건`,
          }))
        );
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const updateExpense = useCallback(
    (id: string, patch: Partial<ExpenseRecord>): boolean => {
      const before = dataRef.current.expenses.find((e) => e.id === id);
      if (!before) return false;
      const after: ExpenseRecord = { ...before, ...patch };
      if (blockIfLocked([before.date, after.date])) return false;
      if (!canWriteKey("expenses")) {
        notifyWriteBlocked();
        return false;
      }
      setData((prev) => {
        const cur = prev.expenses.find((e) => e.id === id);
        if (
          cur &&
          findLockedMonths(prev.financeMonthLocks, [
            cur.date,
            patch.date ?? cur.date,
          ]).length
        ) {
          return prev;
        }
        return {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === id ? { ...e, ...patch } : e
          ),
        };
      });
      const changes = diffExpense(before, after, bankAccountsRef.current);
      if (changes.length > 0) {
        logAudit([
          {
            area: "expense",
            action: "update",
            targetId: id,
            targetDate: after.date,
            summary: summarizeExpense(after),
            changes,
          },
        ]);
      }
      return true;
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      const before = dataRef.current.expenses.find((e) => e.id === id);
      if (before && blockIfLocked([before.date])) return;
      const allowed = canWriteKey("expenses");
      setData((prev) => {
        const cur = prev.expenses.find((e) => e.id === id);
        if (cur && findLockedMonths(prev.financeMonthLocks, [cur.date]).length) {
          return prev;
        }
        return { ...prev, expenses: prev.expenses.filter((e) => e.id !== id) };
      });
      if (allowed && before) {
        logAudit([
          {
            area: "expense",
            action: "permanent_delete",
            targetId: id,
            targetDate: before.date,
            summary: summarizeExpense(before),
            changes: snapshotExpense(before, "before", bankAccountsRef.current),
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const softDeleteExpense = useCallback(
    (id: string, reason: string) => {
      const before = dataRef.current.expenses.find((e) => e.id === id);
      if (!before) return;
      if (blockIfLocked([before.date])) return;
      const allowed = canWriteKey("expenses") && canWriteKey("deletedExpenses");
      const finalReason = reason.trim() || "사유 미기재";
      setData((prev) => {
        const target = prev.expenses.find((e) => e.id === id);
        if (!target) return prev;
        if (findLockedMonths(prev.financeMonthLocks, [target.date]).length) {
          return prev;
        }
        const deletedEntry: DeletedExpenseRecord = {
          record: target,
          deletedAt: new Date().toISOString(),
          reason: finalReason,
        };
        return {
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== id),
          deletedExpenses: [deletedEntry, ...prev.deletedExpenses],
        };
      });
      if (allowed) {
        logAudit([
          {
            area: "expense",
            action: "delete",
            targetId: id,
            targetDate: before.date,
            summary: summarizeExpense(before),
            changes: snapshotExpense(before, "before", bankAccountsRef.current),
            note: `삭제 사유: ${finalReason}`,
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const restoreExpense = useCallback(
    (expenseId: string) => {
      const entry = dataRef.current.deletedExpenses.find(
        (d) => d.record.id === expenseId
      );
      if (!entry) return;
      if (blockIfLocked([entry.record.date])) return;
      const allowed = canWriteKey("expenses") && canWriteKey("deletedExpenses");
      setData((prev) => {
        const found = prev.deletedExpenses.find(
          (d) => d.record.id === expenseId
        );
        if (!found) return prev;
        if (findLockedMonths(prev.financeMonthLocks, [found.record.date]).length) {
          return prev;
        }
        return {
          ...prev,
          expenses: [found.record, ...prev.expenses],
          deletedExpenses: prev.deletedExpenses.filter(
            (d) => d.record.id !== expenseId
          ),
        };
      });
      if (allowed) {
        logAudit([
          {
            area: "expense",
            action: "restore",
            targetId: expenseId,
            targetDate: entry.record.date,
            summary: summarizeExpense(entry.record),
            changes: snapshotExpense(entry.record, "after", bankAccountsRef.current),
          },
        ]);
      }
    },
    [blockIfLocked, canWriteKey, logAudit, setData]
  );

  const permanentlyDeleteExpense = useCallback(
    (expenseId: string) => {
      const entry = dataRef.current.deletedExpenses.find(
        (d) => d.record.id === expenseId
      );
      const allowed = canWriteKey("deletedExpenses");
      setData((prev) => ({
        ...prev,
        deletedExpenses: prev.deletedExpenses.filter(
          (d) => d.record.id !== expenseId
        ),
      }));
      if (allowed && entry) {
        logAudit([
          {
            area: "expense",
            action: "permanent_delete",
            targetId: expenseId,
            targetDate: entry.record.date,
            summary: summarizeExpense(entry.record),
            changes: snapshotExpense(entry.record, "before", bankAccountsRef.current),
            note: "휴지통에서 영구 삭제",
          },
        ]);
      }
    },
    [canWriteKey, logAudit, setData]
  );

  const toggleOfferingDateVerified = useCallback((date: string) => {
    if (!date) return;
    setData((prev) => {
      const next = { ...(prev.verifiedOfferingDates ?? {}) };
      if (next[date]) {
        delete next[date];
      } else {
        next[date] = new Date().toISOString();
      }
      return {
        ...prev,
        verifiedOfferingDates: next,
      };
    });
  }, []);

  const addRecurringTemplate = useCallback(
    (input: Omit<RecurringExpenseTemplate, "id">) => {
      setData((prev) => ({
        ...prev,
        recurringExpenseTemplates: [
          ...prev.recurringExpenseTemplates,
          normalizeRecurringTemplate({
            ...input,
            id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            updatedAt: new Date().toISOString(),
          }),
        ],
      }));
    },
    []
  );

  const updateRecurringTemplate = useCallback(
    (id: string, patch: Partial<Omit<RecurringExpenseTemplate, "id">>) => {
      setData((prev) => ({
        ...prev,
        recurringExpenseTemplates: prev.recurringExpenseTemplates.map((t) =>
          t.id === id
            ? normalizeRecurringTemplate({
                ...t,
                ...patch,
                updatedAt: new Date().toISOString(),
              })
            : t
        ),
      }));
    },
    []
  );

  const deleteRecurringTemplate = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      recurringExpenseTemplates: prev.recurringExpenseTemplates.filter(
        (t) => t.id !== id
      ),
    }));
  }, []);

  const applySimulatedBudgets = useCallback(
    (
      offeringBudgets: Record<string, number>,
      expenseBudgets: Record<string, number>,
      targetYear: number
    ) =>
      saveYearBudgets(targetYear, {
        offering: offeringBudgets,
        expense: expenseBudgets,
      }),
    [saveYearBudgets]
  );

  const recordReceiptIssuance = useCallback(
    (input: {
      year: number;
      donorKey: string;
      donorType: "member" | "external";
      memberId?: string;
      externalDonorId?: string;
      donorName: string;
      channel: IssuedReceiptChannel;
      totalAmountSnapshot: number;
      emailedTo?: string;
      attachedDocNames?: string[];
      kind?: "standard" | "edited";
      finalContent?: ReceiptFinalContent;
      originalDonorName?: string;
      originalAmount?: number;
      originalResidentId?: string;
      serialNumber?: string;
    }): DonationReceiptIssuance => {
      const nowIso = new Date().toISOString();
      const requestedSerial = parseSerialNumber(input.serialNumber)
        ? input.serialNumber!.trim()
        : undefined;
      const isEdited = input.kind === "edited" && Boolean(input.finalContent);
      let createdOrUpdated: DonationReceiptIssuance | null = null;
      setData((prev) => {
        const existing = prev.receiptIssuances.find(
          (r) => r.year === input.year && r.donorKey === input.donorKey
        );
        // 직접 정한 번호 > 이미 받은 번호 > 발급 연도의 다음 번호
        const serialNumber =
          requestedSerial ??
          existing?.serialNumber ??
          nextSerialNumber(prev.receiptIssuances);

        const nextRecord: DonationReceiptIssuance = {
          id: existing?.id ?? `rcpt-${input.year}-${Date.now()}`,
          year: input.year,
          donorKey: input.donorKey,
          donorType: input.donorType,
          memberId: input.memberId,
          externalDonorId: input.externalDonorId,
          donorName: input.donorName,
          serialNumber,
          channel: input.channel,
          issuedAt: nowIso,
          emailedTo: input.emailedTo ?? existing?.emailedTo,
          attachedDocNames: input.attachedDocNames ?? existing?.attachedDocNames,
          totalAmountSnapshot: isEdited
            ? input.finalContent!.amount
            : input.totalAmountSnapshot,
          ...(isEdited
            ? {
                kind: "edited" as const,
                finalContent: {
                  ...input.finalContent!,
                  residentId: normalizeResidentId(input.finalContent!.residentId),
                },
                originalDonorName: input.originalDonorName,
                originalAmount: input.originalAmount,
              }
            : {}),
        };
        createdOrUpdated = nextRecord;

        return {
          ...prev,
          receiptIssuances: existing
            ? prev.receiptIssuances.map((r) =>
                r.id === existing.id ? nextRecord : r
              )
            : [nextRecord, ...prev.receiptIssuances],
        };
      });

      const issued = createdOrUpdated as DonationReceiptIssuance | null;
      if (issued && isEdited && canWriteKey("receiptIssuances")) {
        logAudit([
          buildReceiptAuditEntry(issued, "issue", {
            originalResidentId: input.originalResidentId,
          }),
        ]);
      }

      return (
        createdOrUpdated ?? {
          id: `rcpt-${input.year}-${Date.now()}`,
          year: input.year,
          donorKey: input.donorKey,
          donorType: input.donorType,
          memberId: input.memberId,
          externalDonorId: input.externalDonorId,
          donorName: input.donorName,
          serialNumber: requestedSerial ?? formatSerialNumber(currentIssueYear(), 1),
          channel: input.channel,
          issuedAt: nowIso,
          emailedTo: input.emailedTo,
          attachedDocNames: input.attachedDocNames,
          totalAmountSnapshot: input.totalAmountSnapshot,
        }
      );
    },
    [canWriteKey, logAudit]
  );

  const createManualReceipt = useCallback(
    (input: {
      year: number;
      donorType: "member" | "external";
      memberId?: string;
      externalDonorId?: string;
      linkedDonorKey?: string;
      finalContent: ReceiptFinalContent;
      emailedTo?: string;
      serialNumber?: string;
    }): DonationReceiptIssuance | null => {
      if (!canWriteKey("receiptIssuances")) return null;
      const prev = dataRef.current;
      const requestedSerial = parseSerialNumber(input.serialNumber)
        ? input.serialNumber!.trim()
        : undefined;
      const issueYear = currentIssueYear();
      const maxSeq = maxSerialSeq(prev.receiptIssuances, issueYear);
      const id = `rcpt-${input.year}-m${Date.now()}`;
      const record: DonationReceiptIssuance = {
        id,
        year: input.year,
        donorKey: `manual:${id}`,
        donorType: input.donorType,
        memberId: input.memberId,
        externalDonorId: input.externalDonorId,
        linkedDonorKey: input.linkedDonorKey,
        donorName: input.finalContent.donorName,
        serialNumber: requestedSerial ?? formatSerialNumber(issueYear, maxSeq + 1),
        channel: "PDF 발급 완료",
        issuedAt: new Date().toISOString(),
        emailedTo: input.emailedTo,
        totalAmountSnapshot: input.finalContent.amount,
        kind: "manual",
        finalContent: {
          ...input.finalContent,
          residentId: normalizeResidentId(input.finalContent.residentId),
        },
      };
      setData((p) => {
        // 자동 번호는 동시 입력으로 같은 번호가 생기지 않도록 반영 시점에 한 번 더 확인
        // (사용자가 직접 정한 번호는 그대로 둠)
        const seq = maxSerialSeq(p.receiptIssuances, issueYear);
        const fixed =
          !requestedSerial && seq > maxSeq
            ? { ...record, serialNumber: formatSerialNumber(issueYear, seq + 1) }
            : record;
        record.serialNumber = fixed.serialNumber;
        return { ...p, receiptIssuances: [fixed, ...p.receiptIssuances] };
      });
      logAudit([buildReceiptAuditEntry(record, "issue")]);
      return record;
    },
    [canWriteKey, logAudit]
  );

  const deleteManualReceipt = useCallback(
    (id: string) => {
      if (!canWriteKey("receiptIssuances")) return;
      const target = dataRef.current.receiptIssuances.find((r) => r.id === id);
      if (!target || target.kind !== "manual") return;
      setData((p) => ({
        ...p,
        receiptIssuances: p.receiptIssuances.filter((r) => r.id !== id),
      }));
      logAudit([buildReceiptAuditEntry(target, "cancel")]);
    },
    [canWriteKey, logAudit]
  );

  const updateReceiptSerialNumber = useCallback(
    (id: string, serialNumber: string): boolean => {
      if (!canWriteKey("receiptIssuances")) return false;
      const serial = serialNumber.trim();
      if (!parseSerialNumber(serial)) return false;
      if (!dataRef.current.receiptIssuances.some((r) => r.id === id)) return false;
      setData((p) => ({
        ...p,
        receiptIssuances: p.receiptIssuances.map((r) =>
          r.id === id ? { ...r, serialNumber: serial } : r
        ),
      }));
      return true;
    },
    [canWriteKey]
  );

  const recordReceiptIssuancesBulk = useCallback(
    (
      year: number,
      entries: {
        donorKey: string;
        donorType: "member" | "external";
        memberId?: string;
        externalDonorId?: string;
        donorName: string;
        channel: IssuedReceiptChannel;
        totalAmountSnapshot: number;
      }[]
    ) => {
      if (entries.length === 0) return;
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const nextList = [...prev.receiptIssuances];
        // 새 번호는 발급 연도 기준으로 이어서 부여
        const issueYear = currentIssueYear();
        let maxSeq = maxSerialSeq(nextList, issueYear);

        entries.forEach((entry, idx) => {
          const existingIdx = nextList.findIndex(
            (r) => r.year === year && r.donorKey === entry.donorKey
          );
          if (existingIdx >= 0) {
            nextList[existingIdx] = {
              ...nextList[existingIdx],
              channel: entry.channel,
              issuedAt: nowIso,
              // 직접수정·수기 발급본은 최종 발급 금액 유지
              totalAmountSnapshot: nextList[existingIdx].finalContent
                ? nextList[existingIdx].totalAmountSnapshot
                : entry.totalAmountSnapshot,
            };
          } else {
            maxSeq += 1;
            nextList.unshift({
              id: `rcpt-${year}-${Date.now()}-${idx}`,
              year,
              donorKey: entry.donorKey,
              donorType: entry.donorType,
              memberId: entry.memberId,
              externalDonorId: entry.externalDonorId,
              donorName: entry.donorName,
              serialNumber: formatSerialNumber(issueYear, maxSeq),
              channel: entry.channel,
              issuedAt: nowIso,
              totalAmountSnapshot: entry.totalAmountSnapshot,
            });
          }
        });

        return { ...prev, receiptIssuances: nextList };
      });
    },
    []
  );

  const clearReceiptIssuance = useCallback(
    (year: number, donorKey: string) => {
      const target = dataRef.current.receiptIssuances.find(
        (r) => r.year === year && r.donorKey === donorKey
      );
      setData((prev) => ({
        ...prev,
        receiptIssuances: prev.receiptIssuances.filter(
          (r) => !(r.year === year && r.donorKey === donorKey)
        ),
      }));
      if (target && needsReceiptAudit(target) && canWriteKey("receiptIssuances")) {
        logAudit([buildReceiptAuditEntry(target, "cancel")]);
      }
    },
    [canWriteKey, logAudit]
  );

  // ---- 월별 확인 잠금(결재 완료) — 담임목사 전용 ----
  const setFinanceMonthLock = useCallback(
    (month: string, locked: boolean) => {
      if (!isValidMonthKey(month)) {
        return { ok: false, message: "잠글 월(YYYY-MM)을 확인해 주세요." };
      }
      if (!isAdminRef.current) {
        return {
          ok: false,
          message: "월별 확인 잠금은 담임목사 권한에서만 켜고 끌 수 있습니다.",
        };
      }
      const cur = dataRef.current.financeMonthLocks;
      const exists = cur.some((l) => l.id === month);
      if (exists === locked) {
        return {
          ok: true,
          message: `${formatMonthLabel(month)}은 이미 ${locked ? "잠겨" : "해제되어"} 있습니다.`,
        };
      }
      const actor = actorRef.current;
      const lock: FinanceMonthLock = {
        id: month,
        month,
        lockedAt: new Date().toISOString(),
        lockedById: actor.id,
        lockedByName: actor.name,
        lockedByEmail: actor.email,
      };
      setData((prev) => ({
        ...prev,
        financeMonthLocks: locked
          ? [...prev.financeMonthLocks.filter((l) => l.id !== month), lock].sort(
              (a, b) => a.id.localeCompare(b.id)
            )
          : prev.financeMonthLocks.filter((l) => l.id !== month),
      }));
      const offeringsInMonth = dataRef.current.offerings.filter((o) =>
        o.date.startsWith(month)
      );
      const expensesInMonth = dataRef.current.expenses.filter((e) =>
        e.date.startsWith(month)
      );
      const sum = (list: { amount: number }[]) =>
        `${list.reduce((acc, r) => acc + (r.amount || 0), 0).toLocaleString("ko-KR")}원`;
      logAudit([
        {
          area: "month_lock",
          action: locked ? "lock" : "unlock",
          targetDate: month,
          summary: `${formatMonthLabel(month)} 재정 ${
            locked ? "확인 잠금(결재 완료)" : "잠금 해제"
          }`,
          changes: [
            {
              field: "locked",
              label: "확인 잠금",
              before: locked ? "해제" : "잠금",
              after: locked ? "잠금" : "해제",
            },
          ],
          note: `당시 수입 ${offeringsInMonth.length}건 ${sum(offeringsInMonth)} · 지출 ${
            expensesInMonth.length
          }건 ${sum(expensesInMonth)}`,
        },
      ]);
      return {
        ok: true,
        message: locked
          ? `${formatMonthLabel(month)} 재정이 확인 잠금(결재 완료)되었습니다. 이 달의 헌금·지출은 더 이상 수정할 수 없습니다.`
          : `${formatMonthLabel(month)} 확인 잠금이 해제되었습니다.`,
      };
    },
    [logAudit, setData]
  );

  // ---- 재정 변경 이력 조회 ----
  const fetchFinanceAuditLogs = useCallback(
    async (query: { from: string; to: string }) => {
      const inRange = (log: FinanceAuditLog) => {
        const day = kstDateOf(log.at || log.serverAt || "");
        return (!query.from || day >= query.from) && (!query.to || day <= query.to);
      };
      if (DATA_MODE !== "cloud") {
        return { ok: true, logs: loadLocalAuditLogs().filter(inRange) };
      }
      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, logs: [], message: "Supabase 연결 설정이 없습니다." };
      }
      const pending = cloudSync
        .getPendingAudits()
        .map((row) => ({ ...fromAuditRow(row as unknown as Record<string, unknown>), pending: true }))
        .filter(inRange);
      // 서버 기록 시각 기준 조회 (기기 시각 오차·오프라인 대기분을 고려해 앞뒤 하루 여유)
      const fromIso = query.from
        ? new Date(new Date(`${query.from}T00:00:00`).getTime() - 86400000).toISOString()
        : undefined;
      const toIso = query.to
        ? new Date(new Date(`${query.to}T23:59:59`).getTime() + 86400000).toISOString()
        : undefined;
      let req = client
        .from("finance_audit_logs")
        .select("*")
        .order("logged_at", { ascending: false })
        .limit(2000);
      if (fromIso) req = req.gte("logged_at", fromIso);
      if (toIso) req = req.lte("logged_at", toIso);
      const { data: rows, error } = await req;
      if (error) {
        return {
          ok: false,
          logs: pending,
          message: `변경 이력을 불러오지 못했습니다: ${error.message} (Supabase 에 supabase/install.sql 이 적용되었는지 확인해 주세요)`,
        };
      }
      const serverLogs = ((rows ?? []) as Record<string, unknown>[])
        .map(fromAuditRow)
        .filter(inRange);
      const seen = new Set(serverLogs.map((l) => l.id));
      return {
        ok: true,
        logs: [...pending.filter((p) => !seen.has(p.id)), ...serverLogs].sort(
          (a, b) => (b.at || "").localeCompare(a.at || "")
        ),
      };
    },
    [cloudSync]
  );

  // ---- 클라우드 안전 복원 (서버 최신 입력 보존 병합 / 전체 덮어쓰기) ----
  const prepareCloudRestore = useCallback(
    async (source: {
      label: string;
      backupTime: string | null;
      jsonText: string;
    }): Promise<
      | { ok: true; plan: CloudRestorePlan }
      | { ok: false; message: string }
    > => {
      if (DATA_MODE !== "cloud") {
        return { ok: false, message: "클라우드 모드에서만 사용하는 복원 방식입니다." };
      }
      if (auth.actualRole !== "pastor" || auth.isPreviewing) {
        return {
          ok: false,
          message: "담임목사 계정(권한 미리보기 해제 상태)에서만 복원할 수 있습니다.",
        };
      }
      const st = cloudSync.state;
      if (st.saveState !== "idle" || st.pendingCount > 0 || st.recovery) {
        return {
          ok: false,
          message:
            "아직 클라우드에 저장되지 않은 변경이 있습니다. 상단 경고 바에서 저장을 완료한 뒤 복원해 주세요.",
        };
      }
      let backup: ChurchStoreData;
      try {
        const parsed = JSON.parse(source.jsonText);
        if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.members)) {
          return { ok: false, message: "유효한 백업 JSON 형식이 아닙니다." };
        }
        backup = normalizeStoreData(parsed);
      } catch {
        return {
          ok: false,
          message: "백업 데이터를 읽는 중 오류가 발생했습니다. 파일 형식을 확인해 주세요.",
        };
      }
      try {
        // ① 복원 실행 직전 Supabase 서버 최신 데이터를 다시 읽어 비교
        const server = await cloudSync.fetchServerSnapshot();
        return {
          ok: true,
          plan: buildCloudRestorePlan({
            sourceLabel: source.label,
            backupTime: source.backupTime,
            backup,
            server,
            normalize: normalizeStoreData,
          }),
        };
      } catch (e) {
        return {
          ok: false,
          message: `서버 최신 데이터를 확인하지 못해 복원을 중단했습니다: ${
            e instanceof Error ? e.message : String(e)
          }`,
        };
      }
    },
    [auth.actualRole, auth.isPreviewing, cloudSync]
  );

  const executeCloudRestore = useCallback(
    async (
      plan: CloudRestorePlan,
      mode: RestoreMode,
      source: { label: string; backupTime: string | null; jsonText: string }
    ): Promise<{ ok: boolean; message: string; replan?: CloudRestorePlan }> => {
      if (mode === "overwrite" && (auth.actualRole !== "pastor" || auth.isPreviewing)) {
        return {
          ok: false,
          message: "전체 덮어쓰기 복원은 담임목사 권한에서만 실행할 수 있습니다.",
        };
      }
      // 비교 이후 서버가 바뀌었는지 실행 직전 다시 확인
      const fresh = await prepareCloudRestore(source);
      if (!fresh.ok) return { ok: false, message: fresh.message };
      const changed = !isSameSyncedState(fresh.plan.server.synced, plan.server.synced);
      if (changed) {
        return {
          ok: false,
          message:
            "비교한 뒤 서버에 새 변경이 생겼습니다. 갱신된 비교 결과를 확인한 뒤 다시 실행해 주세요.",
          replan: fresh.plan,
        };
      }
      const target = fresh.plan;

      // ② 복원 직전 서버 최신 전체 데이터 → '복원 직전 서버 자동 백업' 슬롯에 먼저 저장
      const serverJson = JSON.stringify({
        ...target.server.data,
        exportedAt: new Date().toISOString(),
      });
      const saved = recordPreRestoreBackup(
        target.server.data,
        serverJson,
        "복원 직전 서버 자동 백업"
      );
      let backupNote = "복원 직전 서버 상태는 '복원 직전 서버 자동 백업' 슬롯에 보관되었습니다.";
      if (!saved) {
        // 브라우저 저장 공간 부족 → 파일로 즉시 내려받기 (백업 없이 진행하지 않음)
        try {
          const blob = new Blob([serverJson], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `church-admin-server-pre-restore-${getTodayISO()}.json`;
          a.click();
          URL.revokeObjectURL(url);
          backupNote =
            "브라우저 저장 공간이 부족해 복원 직전 서버 상태를 JSON 파일로 내려받았습니다. 파일을 꼭 보관해 주세요.";
        } catch {
          return {
            ok: false,
            message:
              "복원 직전 서버 자동 백업을 저장하지 못해 복원을 중단했습니다. 먼저 'JSON 백업 파일 다운로드'로 현재 상태를 보관해 주세요.",
          };
        }
      }

      // ③ 서버 최신 상태를 기준점으로 채택한 뒤 복원 결과를 적용 → 차이분만 서버에 저장
      cloudSync.adoptServerSnapshot(target.server);
      const next = mode === "merge" ? target.mergedData : target.overwriteData;
      setData(next);
      setAutoBackups(loadAutoBackups());

      const lockNote =
        target.lockedMonths.length > 0
          ? ` 결재 완료(확인 잠금)된 ${target.lockedMonths.join(", ")} 재정 내역은 복원 대상에서 제외되었습니다.`
          : "";
      return {
        ok: true,
        message:
          mode === "merge"
            ? `안전 병합 복원 완료: 백업의 누락 데이터 ${target.totals.backupOnly}건 추가 · ${target.totals.backupReverted}건 되돌림, 서버 최신 입력 ${target.totals.serverOnly + target.totals.serverNewer}건은 그대로 보존했습니다. ${backupNote}${lockNote}`
            : `전체 덮어쓰기 복원 완료: 서버 최신 기록 ${target.overwriteDeleteCount}건 삭제 · ${target.overwriteRevertCount}건 되돌림. ${backupNote}${lockNote}`,
      };
    },
    [auth.actualRole, auth.isPreviewing, cloudSync, prepareCloudRestore, setData]
  );

  const createManualBackupSnapshot = useCallback(
    (label?: string) => {
      try {
        const serialized = JSON.stringify(data);
        recordManualSnapshot(data, serialized, label);
        setAutoBackups(loadAutoBackups());
      } catch {
        // ignore
      }
    },
    [data]
  );

  const restoreFromAutoBackup = useCallback(
    (backupId: string) => {
      if (!isAdminRef.current) {
        return {
          ok: false,
          message: "담임목사 권한에서만 복원할 수 있습니다.",
        };
      }
      try {
        const list = loadAutoBackups();
        const target = list.find((b) => b.id === backupId);
        if (!target) {
          return {
            ok: false,
            message: "선택한 시점 백업본을 찾을 수 없습니다.",
          };
        }

        if (!isLocalMode) {
          return {
            ok: false,
            message: "클라우드 모드에서는 '안전 복원' 창에서 서버 최신 데이터와 비교한 뒤 복원합니다.",
          };
        }

        // 이중 안전장치: 복원 직전 현재 데이터를 '복원 직전 자동 임시백업' 슬롯에 먼저 저장
        if (target.kind !== "pre_restore") {
          recordPreRestoreBackup(data, JSON.stringify(data));
        }

        const parsed = JSON.parse(target.jsonPayload);
        // 잠긴 달의 재정 내역과 잠금 목록은 현재 상태 그대로 유지
        const normalized = protectLockedMonths(normalizeStoreData(parsed), data);
        setData(normalized);
        if (isLocalMode && !safeSetLocalItem(STORAGE_KEY, JSON.stringify(normalized))) {
          notifyStorageQuota();
        }
        setAutoBackups(loadAutoBackups());

        return {
          ok: true,
          message: `'${target.label ?? target.dateKey}' 시점(성도 ${
            normalized.members.length
          }명 · 헌금 ${normalized.offerings.length}건 · 지출 ${
            normalized.expenses.length
          }건)으로 복원되었습니다. (복원 직전 상태는 임시백업에 안전 보관됨)`,
        };
      } catch {
        return {
          ok: false,
          message: "시점 백업 복원 중 오류가 발생했습니다.",
        };
      }
    },
    [data, isLocalMode, setData]
  );

  const exportAllDataJson = useCallback(() => {
    // exportedAt: 클라우드 안전 복원 시 "백업 이후 서버에서 수정된 건" 판별 기준
    return JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2);
  }, [data]);

  const importAllDataJson = useCallback(
    (jsonText: string) => {
      if (!isAdminRef.current) {
        return {
          ok: false,
          message: "담임목사 권한에서만 복원할 수 있습니다.",
        };
      }
      try {
        const parsed = JSON.parse(jsonText);
        if (
          !parsed ||
          typeof parsed !== "object" ||
          !Array.isArray(parsed.members)
        ) {
          return {
            ok: false,
            message: "유효한 백업 JSON 형식이 아닙니다.",
          };
        }
        if (!isLocalMode) {
          return {
            ok: false,
            message: "클라우드 모드에서는 '안전 복원' 창에서 서버 최신 데이터와 비교한 뒤 복원합니다.",
          };
        }
        const normalized = protectLockedMonths(
          normalizeStoreData(parsed),
          dataRef.current
        );
        recordPreRestoreBackup(dataRef.current, JSON.stringify(dataRef.current));
        setAutoBackups(loadAutoBackups());
        setData(normalized);
        const persisted = safeSetLocalItem(STORAGE_KEY, JSON.stringify(normalized));
        return {
          ok: true,
          message: persisted
            ? `복원 완료: 성도 ${normalized.members.length}명, 심방 ${normalized.visitations.length}건이 반영되었습니다.`
            : `복원은 화면에 반영되었지만(성도 ${normalized.members.length}명), 데이터가 브라우저 저장 한도(약 5MB)를 넘어 이 기기에 저장되지 않았습니다. 새로고침 전에 클라우드 모드로 전환하거나 백업 파일을 보관해 주세요.`,
        };
      } catch {
        return {
          ok: false,
          message:
            "JSON 파일을 읽는 중 오류가 발생했습니다. 파일 형식을 확인해 주세요.",
        };
      }
    },
    [isLocalMode, setData]
  );

  const resetSampleData = useCallback(() => {
    // 클라우드 모드에서는 샘플 초기화가 실제 운영 데이터 삭제로 이어질 수 있어 차단
    if (!isLocalMode || !isAdminRef.current) return;
    const fresh = createInitialData();
    setData(fresh);
    safeSetLocalItem(STORAGE_KEY, JSON.stringify(fresh));
  }, [isLocalMode, setData]);

  // 로컬 데이터 → 클라우드 업로드 (마이그레이션)
  const migrateLocalToCloud = useCallback(
    async (onProgress?: (p: UploadProgress) => void) => {
      if (DATA_MODE !== "cloud") {
        return {
          ok: false,
          message:
            ".env.local 에 Supabase 환경변수가 설정되지 않아 클라우드에 연결되어 있지 않습니다.",
        };
      }
      if (auth.actualRole !== "pastor" || auth.isPreviewing) {
        return {
          ok: false,
          message:
            "담임목사 계정(권한 미리보기 해제 상태)에서만 업로드할 수 있습니다.",
        };
      }
      const local = readLocalStoreSnapshot();
      if (!local) {
        return {
          ok: false,
          message: "이 브라우저에 업로드할 로컬 데이터가 없습니다.",
        };
      }
      if (snapshotContainsSampleData(local)) {
        return {
          ok: false,
          message:
            "이 브라우저의 로컬 데이터에 체험용 가상 샘플(샘플 성도·헌금)이 섞여 있어 운영 클라우드에 업로드할 수 없습니다. 실제 자료는 JSON 백업 복원으로 옮겨 주세요.",
        };
      }
      const res = await cloudSync.uploadLocalData(local, onProgress);
      if (!res.ok) {
        return {
          ok: false,
          message: `일부 항목 업로드에 실패했습니다: ${res.errors.join(" / ")}`,
        };
      }
      const s = summarizeStoreData(local);
      return {
        ok: true,
        message: `클라우드 업로드 완료: 성도 ${s.members}명 · 심방 ${s.visitations}건 · 헌금 ${s.offerings}건 · 지출 ${s.expenses}건 · 출석 기록 ${s.attendanceRecords}주일`,
      };
    },
    [auth.actualRole, auth.isPreviewing, cloudSync]
  );

  // 현재 화면 권한 + 권한별 보이는 데이터 (모든 페이지는 이 필터를 통과한 데이터만 사용)
  const access = useMemo(
    () =>
      buildAccessInfo({
        roles: auth.effectiveRoles,
        leaderGroupId: auth.effectiveLeaderGroupId,
        isPreviewing: auth.isPreviewing,
        viewerPastoralAccess: data.settings.viewerPastoralAccess === true,
      }),
    [
      auth.effectiveRoles,
      auth.effectiveLeaderGroupId,
      auth.isPreviewing,
      data.settings.viewerPastoralAccess,
    ]
  );
  // 화면용 데이터: 거래의 항목명은 항목 ID 기준 현재 이름으로 (저장·동기화는 원본 data 그대로)
  //  숨긴(미운영) 새가족 전용 목장은 여기서 빼므로 모든 화면에서 한 번에 숨겨짐
  const accessData = useMemo(() => applyAccessView(data, access), [data, access]);
  const viewData = useMemo(
    () => withCurrentCategoryNames(withoutHiddenGroups(accessData)),
    [accessData]
  );
  const hiddenCellGroups = useMemo(() => listHiddenGroups(accessData), [accessData]);

  const cloud = useMemo<CloudStatusInfo>(
    () => ({
      ...cloudSync.state,
      retry: cloudSync.retry,
      pullNow: cloudSync.pullNow,
      applyRecovery: cloudSync.applyRecovery,
      discardRecovery: cloudSync.discardRecovery,
      discardPendingAndReload: cloudSync.discardPendingAndReload,
    }),
    [
      cloudSync.state,
      cloudSync.retry,
      cloudSync.pullNow,
      cloudSync.applyRecovery,
      cloudSync.discardRecovery,
      cloudSync.discardPendingAndReload,
    ]
  );

  const value = useMemo<ChurchStoreContextValue>(
    () => ({
      ...viewData,
      hiddenCellGroups,
      isHydrated,
      dataMode: DATA_MODE,
      access,
      cloud,
      saveLeaderReport,
      deleteLeaderReport,
      migrateLocalToCloud,
      isFinanceDateLocked,
      guardFinanceDates,
      setFinanceMonthLock,
      fetchFinanceAuditLogs,
      prepareCloudRestore,
      executeCloudRestore,
      addMember,
      addMembersBulk,
      updateMember,
      deleteMember,
      returnMemberToActive,
      setNewcomerStage,
      completeNewcomerGraduation,
      addManualTraining,
      deleteManualTraining,
      updateFamilyAddresses,
      reassignMemberRole,
      updateMemberRoleItem,
      updatePastoralNote,
      addVisitation,
      updateVisitation,
      toggleVisitationPin,
      deleteVisitation,
      toggleSundayMorningAttendance,
      toggleAfternoonAttendance,
      switchAfternoonDateMode,
      setAfternoonOff,
      addAttendanceVisitors,
      setAnonymousVisitors,
      removeAttendanceVisitor,
      setAttendanceLock,
      addCellGroup,
      reorderCellGroups,
      updateCellGroup,
      deleteCellGroup,
      restoreNewcomerTeam,
      saveGroupYearSnapshot,
      bulkAssignCellGroups,
      addMinistryTeam,
      updateMinistryTeam,
      reorderMinistryTeams,
      deleteMinistryTeam,
      addProgram,
      updateProgram,
      reorderPrograms,
      deleteProgram,
      updateSettings,
      updateSupportingDocument,
      addSupportingDocumentSlot,
      deleteSupportingDocumentSlot,
      addOfferingCategory,
      updateOfferingCategory,
      deleteOfferingCategory,
      renameOfferingCategory,
      reorderOfferingCategories,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      reorderExpenseCategories,
      reorderExpenseGroups,
      renameExpenseGroup,
      renameExpenseCategory,
      deleteExpenseGroup,
      moveExpenseCategory,
      saveYearBudgets,
      setBudgetYearLock,
      applySimulatedBudgets,
      recordReceiptIssuance,
      recordReceiptIssuancesBulk,
      clearReceiptIssuance,
      createManualReceipt,
      deleteManualReceipt,
      updateReceiptSerialNumber,
      addBankAccount,
      updateBankAccount,
      setYearlyOpeningBalance,
      deleteBankAccount,
      addOffering,
      addOfferingsBulk,
      updateOffering,
      deleteOffering,
      softDeleteOffering,
      restoreOffering,
      permanentlyDeleteOffering,
      toggleOfferingDateVerified,
      addExternalDonor,
      updateExternalDonor,
      deleteExternalDonor,
      mergeExternalDonorIntoMember,
      addExpense,
      addExpensesBulk,
      updateExpense,
      deleteExpense,
      softDeleteExpense,
      restoreExpense,
      permanentlyDeleteExpense,
      addRecurringTemplate,
      updateRecurringTemplate,
      deleteRecurringTemplate,
      autoBackups,
      createManualBackupSnapshot,
      restoreFromAutoBackup,
      exportAllDataJson,
      importAllDataJson,
      resetSampleData,
    }),
    [
      viewData,
      hiddenCellGroups,
      isHydrated,
      access,
      cloud,
      saveLeaderReport,
      deleteLeaderReport,
      migrateLocalToCloud,
      isFinanceDateLocked,
      guardFinanceDates,
      setFinanceMonthLock,
      fetchFinanceAuditLogs,
      prepareCloudRestore,
      executeCloudRestore,
      autoBackups,
      createManualBackupSnapshot,
      restoreFromAutoBackup,
      addMember,
      addMembersBulk,
      updateMember,
      deleteMember,
      returnMemberToActive,
      setNewcomerStage,
      completeNewcomerGraduation,
      addManualTraining,
      deleteManualTraining,
      updateFamilyAddresses,
      reassignMemberRole,
      updateMemberRoleItem,
      updatePastoralNote,
      addVisitation,
      updateVisitation,
      toggleVisitationPin,
      deleteVisitation,
      toggleSundayMorningAttendance,
      toggleAfternoonAttendance,
      switchAfternoonDateMode,
      setAfternoonOff,
      addAttendanceVisitors,
      setAnonymousVisitors,
      removeAttendanceVisitor,
      setAttendanceLock,
      addCellGroup,
      reorderCellGroups,
      updateCellGroup,
      deleteCellGroup,
      restoreNewcomerTeam,
      saveGroupYearSnapshot,
      bulkAssignCellGroups,
      addMinistryTeam,
      updateMinistryTeam,
      reorderMinistryTeams,
      deleteMinistryTeam,
      addProgram,
      updateProgram,
      reorderPrograms,
      deleteProgram,
      updateSettings,
      updateSupportingDocument,
      addSupportingDocumentSlot,
      deleteSupportingDocumentSlot,
      addOfferingCategory,
      updateOfferingCategory,
      deleteOfferingCategory,
      renameOfferingCategory,
      reorderOfferingCategories,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      reorderExpenseCategories,
      reorderExpenseGroups,
      renameExpenseGroup,
      renameExpenseCategory,
      deleteExpenseGroup,
      moveExpenseCategory,
      saveYearBudgets,
      setBudgetYearLock,
      applySimulatedBudgets,
      recordReceiptIssuance,
      recordReceiptIssuancesBulk,
      clearReceiptIssuance,
      createManualReceipt,
      deleteManualReceipt,
      updateReceiptSerialNumber,
      addBankAccount,
      updateBankAccount,
      setYearlyOpeningBalance,
      deleteBankAccount,
      addOffering,
      addOfferingsBulk,
      updateOffering,
      deleteOffering,
      softDeleteOffering,
      restoreOffering,
      permanentlyDeleteOffering,
      toggleOfferingDateVerified,
      addExternalDonor,
      updateExternalDonor,
      deleteExternalDonor,
      mergeExternalDonorIntoMember,
      addExpense,
      addExpensesBulk,
      updateExpense,
      deleteExpense,
      softDeleteExpense,
      restoreExpense,
      permanentlyDeleteExpense,
      addRecurringTemplate,
      updateRecurringTemplate,
      deleteRecurringTemplate,
      exportAllDataJson,
      importAllDataJson,
      resetSampleData,
    ]
  );

  return React.createElement(ChurchStoreContext.Provider, { value }, children);
}

export function useChurchStore(): ChurchStoreContextValue {
  const ctx = useContext(ChurchStoreContext);
  if (!ctx) {
    throw new Error("useChurchStore must be used within ChurchStoreProvider");
  }
  return ctx;
}
