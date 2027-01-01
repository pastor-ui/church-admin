import type { ChurchStoreData } from "@/lib/mock-store";
import type { Member } from "@/modules/members/types";
import type { AccessInfo } from "./permissions";

/**
 * 권한별 "보이는 데이터" 필터.
 *  - 저장·동기화는 원본 데이터로, 화면(모든 페이지)은 이 필터를 통과한 데이터만 사용합니다.
 *  - 클라우드 모드에서는 RLS 가 서버에서 이미 같은 범위로 제한하므로 이중 안전망이며,
 *    로컬 미리보기 모드에서는 이 필터가 권한별 화면을 시뮬레이션합니다.
 */

function stubMemberForFinance(m: Member): Member {
  // 재정 담당자: 헌금 입력용 이름 자동완성 + 영수증 발급에 필요한 최소 정보만 허용
  return {
    id: m.id,
    name: m.name,
    gender: m.gender,
    phone: "",
    role: m.role,
    isRetired: m.isRetired,
    registeredDate: m.registeredDate,
    status: m.status,
    cellGroupId: m.cellGroupId,
    ministryTeamIds: [],
    household: m.household,
    email: m.email,
    address: m.address,
    residentId: m.residentId, // 기부금 영수증 법정 서식·홈택스 일괄발급용 (화면에는 항상 마스킹)
    familyLinks: m.familyLinks,
    manualTrainings: [],
    deceasedDate: m.deceasedDate,
    pastoralNote: "",
    pastoralNoteUpdatedAt: "",
  };
}

function stubMemberForLeader(m: Member): Member {
  // 목장 리더: 이름·연락처·생일·직분만 (주소·이메일·가족·목회 노트 비공개)
  return {
    id: m.id,
    name: m.name,
    gender: m.gender,
    phone: m.phone,
    role: m.role,
    isRetired: m.isRetired,
    registeredDate: m.registeredDate,
    status: m.status,
    cellGroupId: m.cellGroupId,
    ministryTeamIds: [],
    birthDate: m.birthDate,
    birthCalendar: m.birthCalendar,
    household: m.household,
    // 장결자: 소속 목장 (리더 화면 목원 목록 맨 아래 표시용)
    previousGroupId: m.status === "장결자" ? m.previousGroupId : undefined,
    familyLinks: [],
    manualTrainings: [],
    pastoralNote: "",
    pastoralNoteUpdatedAt: "",
  };
}

/** 목장 리더 담당 범위: 담당 목장 출석 성도 + 소속 장결자 (supabase leader_roster 와 같은 범위) */
function isLeaderScopeMember(m: Member, groupId: string | null): boolean {
  return Boolean(
    groupId &&
      ((m.cellGroupId === groupId && m.status === "출석") ||
        (m.status === "장결자" && m.previousGroupId === groupId))
  );
}

/** 열람 전용 화면 (keepIdentity: 재정 담당자 겸직이면 영수증용 주민등록번호 유지) */
function viewerView(
  data: ChurchStoreData,
  canViewPastoral: boolean,
  keepIdentity: boolean
): ChurchStoreData {
  // 열람 전용: 주민등록번호는 비공개 (서버에서도 member_identities 테이블 접근 불가)
  const members = keepIdentity
    ? data.members
    : data.members.map((m) => (m.residentId ? { ...m, residentId: undefined } : m));
  // 외부 헌금자·영수증 발급본의 주민등록번호도 비공개 (서버에서는 donor_identities 접근 불가)
  const identityFree = keepIdentity
    ? {}
    : {
        externalDonors: data.externalDonors.map((d) =>
          d.residentId ? { ...d, residentId: undefined } : d
        ),
        receiptIssuances: data.receiptIssuances.map((r) =>
          r.finalContent?.residentId
            ? { ...r, finalContent: { ...r.finalContent, residentId: undefined } }
            : r
        ),
      };
  if (canViewPastoral) return { ...data, ...identityFree, members };
  return {
    ...data,
    ...identityFree,
    visitations: [],
    leaderReports: [],
    members: members.map((m) =>
      m.pastoralNote || m.pastoralNoteUpdatedAt
        ? { ...m, pastoralNote: "", pastoralNoteUpdatedAt: "" }
        : m
    ),
  };
}

function financeView(data: ChurchStoreData): ChurchStoreData {
  return {
    ...data,
    members: data.members.map(stubMemberForFinance),
    groupSnapshots: [],
    ministryTeams: [],
    visitations: [],
    programs: [],
    sundayMorningAttendance: [],
    afternoonSessions: [],
    attendanceVisitors: [],
    leaderReports: [],
    attendanceLocks: [],
  };
}

export function applyAccessView(
  data: ChurchStoreData,
  access: AccessInfo
): ChurchStoreData {
  const roles = access.roles;
  const has = (r: (typeof roles)[number]) => roles.includes(r);
  const groupId = access.leaderGroupId;

  if (has("pastor")) return data;

  // 열람 전용 (+ 재정 담당자 · 목장 리더 겸직)
  if (has("viewer")) {
    const view = viewerView(data, access.canViewPastoral, has("finance"));
    if (has("leader") && !access.canViewPastoral) {
      // 목회 노트 비공개여도 본인 목장 리더 보고는 볼 수 있음
      return {
        ...view,
        leaderReports: data.leaderReports.filter((r) => r.groupId === groupId),
      };
    }
    return view;
  }

  // 재정 담당자 (+ 목장 리더 겸직)
  if (has("finance")) {
    const view = financeView(data);
    if (!has("leader")) return view;
    const scope = data.members.filter((m) => isLeaderScopeMember(m, groupId));
    const scopeById = new Map(scope.map((m) => [m.id, m] as const));
    return {
      ...view,
      // 재정 최소 정보 + 담당 목장 목원만 연락처·생일 추가
      members: view.members.map((m) => {
        const src = scopeById.get(m.id);
        if (!src) return m;
        const leaderStub = stubMemberForLeader(src);
        return {
          ...m,
          phone: leaderStub.phone,
          birthDate: leaderStub.birthDate,
          birthCalendar: leaderStub.birthCalendar,
          previousGroupId: leaderStub.previousGroupId,
        };
      }),
      sundayMorningAttendance: data.sundayMorningAttendance.map((r) => ({
        ...r,
        memberIds: r.memberIds.filter((id) => scopeById.has(id)),
      })),
      leaderReports: data.leaderReports.filter((r) => r.groupId === groupId),
      attendanceLocks: data.attendanceLocks.filter((l) => l.groupId === groupId),
    };
  }

  if (!has("leader")) return viewerView(data, false, false);

  // 목장 리더 단독
  const groupMembers = data.members.filter((m) => isLeaderScopeMember(m, groupId));
  const ids = new Set(groupMembers.map((m) => m.id));
  return {
    ...data,
    cellGroups: data.cellGroups.filter((g) => g.id === groupId),
    groupSnapshots: [],
    ministryTeams: [],
    members: groupMembers.map(stubMemberForLeader),
    visitations: [],
    programs: [],
    sundayMorningAttendance: data.sundayMorningAttendance.map((r) => ({
      ...r,
      memberIds: r.memberIds.filter((id) => ids.has(id)),
    })),
    afternoonSessions: [],
    attendanceVisitors: [],
    externalDonors: [],
    offerings: [],
    deletedOfferings: [],
    expenses: [],
    deletedExpenses: [],
    recurringExpenseTemplates: [],
    receiptIssuances: [],
    verifiedOfferingDates: {},
    leaderReports: data.leaderReports.filter((r) => r.groupId === groupId),
    attendanceLocks: data.attendanceLocks.filter((l) => l.groupId === groupId),
    settings: {
      ...data.settings,
      registrationNumber: "",
      representativeName: "",
      address: "",
      sealImageDataUrl: undefined,
      sealFileName: undefined,
      personalSealPageId: undefined,
      supportingDocuments: [],
      bankAccounts: [],
      offeringCategories: [],
      expenseCategories: [],
      previousYearOfferingBudgets: undefined,
      previousYearExpenseBudgets: undefined,
      budgetsByYear: undefined,
      yearlyOpeningBalances: undefined,
    },
  };
}
