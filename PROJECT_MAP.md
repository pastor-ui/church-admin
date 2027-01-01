# 반석위 (BanseokWi) — 프로젝트 구조 (PROJECT_MAP.md)

## 1. 기술 구성

- Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · `lucide-react`
- Supabase: Auth, Postgres(RLS), Realtime. 기본 교적·재정 기능은 파일 저장소(Storage)를 쓰지 않으며, 모바일 요람 확장팩(`yoram_addon.sql`)의 주보 직접 업로드 모드에서만 `yoram-bulletins` 버킷을 선택적으로 사용합니다.
- PWA: `public/manifest.json`과 아이콘

## 2. 폴더

```text
church-admin/
├── README.md                설치 안내서 (비개발자용)
├── PLAN.md                  설계 규칙
├── LICENSE                  사용 조건 (비영리 무료)
├── .env.example             환경변수 예시 → .env.local 로 복사
├── docs/install/            안내서(README)에 쓰는 설치 화면 그림
├── scripts/
│   ├── setup-database.mjs   배포할 때 자료 저장소 자동 준비 (npm run build 가 먼저 실행)
│   └── update-from-upstream.sh  새 버전 반영 (직접 고친 코드는 건너뜀)
├── supabase/
│   ├── install.sql          통합 설치 SQL (테이블·RLS·트리거·RPC·실시간)
│   ├── yoram_addon.sql      모바일 요람 확장팩 SQL (테이블 9종·보안 RPC 13종·인증 목록·끊기 RPC 2종·교회 암호 RPC 2종·읽기 현황·완독 명단 RPC 2종·Storage 버킷)
│   ├── auto_setup.sql       설치 단추로 만든 교회 전용 (첫 담임목사 지정 · 가입 제한)
│   └── supabase-ca.crt      Supabase 접속 확인용 공개 인증서
├── public/                  아이콘 · 웹앱 매니페스트 · 완독 인증서 바탕 그림(certificates/)
└── src/
    ├── app/                 화면 주소
    ├── components/          공통 화면 요소
    ├── lib/                 저장소 · 동기화 · 공통 함수
    └── modules/             업무별 모듈
```

### 화면 (`src/app`)

| 주소 | 화면 |
| --- | --- |
| `/` | 메인 홈 |
| `/login` | 로그인 · 사용 신청 (로컬 모드: 권한별 미리보기) |
| `/attendance` | 출석 체크 |
| `/members` | 교적 관리 |
| `/pastoral` | 심방 관리 |
| `/attendance-reports` | 출석 통계 분석 · 주일 출석 현황(`?tab=sunday`) · 명단 · 연락망 출력(`?tab=print`) |
| `/finance` | 수입 · 지출 입력 |
| `/finance-reports` | 일계표 · 주계표 · 결산 · 예산 · 회의용 양식 |
| `/tax-receipts` | 기부금 영수증 · 홈택스 |
| `/settings` | 교회 설정 |
| `/my-group` | 소그룹 리더 화면 |

### 업무 모듈 (`src/modules`)

`auth`(로그인·권한) · `members`(교적) · `groups`(소그룹) · `attendance`(출석) · `programs`(양육 과정) · `pastoral`(심방) · `offerings`(수입) · `expenses`(지출) · `finance`(잔액·월 잠금·변경 이력) · `reports`(보고서) · `receipts`(영수증) · `settings`(교회 설정) · `yoram`(모바일 요람 연동·기도요청·정보 수정요청)

## 3. 핵심 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/supabase/client.ts` | 환경변수로 클라우드/로컬 모드 결정 (`DATA_MODE`) |
| `src/lib/managed-install.ts` | 설치 단추로 만든 교회인지(`MANAGED_INSTALL`) · 요람 설치 주소 |
| `src/lib/supabase/server-admin.ts` | 앱 서버 전용 클라이언트(비밀 키). `src/app/api/setup` · `src/app/api/signup`이 사용 |
| `src/lib/latest-version.ts` | 지금 버전과 배포용 저장소의 가장 새 버전 비교 (`최신` · `새 버전 있음` 표시) |
| `src/lib/auto-update.ts` | 새 버전 자동으로 받기를 켜는 GitHub 화면 주소 |
| `src/modules/setup/` | 설치 단추로 만든 교회의 안내 카드 (`AutoUpdateCard` 새 버전 받기 켜기 · `YoramInstallCard` 요람 앱 만들기) |
| `src/modules/auth/components/FirstSetup.tsx` | 설치하고 처음 연 화면 (교회 이름 · 담임목사 계정) |
| `src/lib/supabase/cloud-sync.ts` | 앱 자료와 DB 테이블 연결 (`SYNC_TABLES`) |
| `src/lib/supabase/use-cloud-sync.ts` | 변경분 저장 · 실시간 수신 · 저장 실패 시 임시 보관 |
| `src/lib/supabase/restore-merge.ts` | 백업 복원 전 서버 자료와 비교 · 병합 |
| `src/lib/mock-store.ts` | 앱 전체 상태와 기능. `INITIAL_SETTINGS`(설치 기본값), `DEMO_SETTINGS`(체험용) |
| `src/lib/people-seed.ts` | 체험용 가상 교적 (재적 30명 · 보관함 3명 · 출석 13주 · 심방 · 목장 리더 보고). `buildSamplePeople`은 로컬 체험 모드에만 쓰임 |
| `src/lib/finance-seed.ts` | 기본 통장·계정과 체험용 가상 재정 자료(`buildSampleFinance`, 지난해 1월 1일 ~ 최근 주일, 고정 시드 생성 · 예산) |
| `src/lib/sample-calendar.ts` | 체험용 샘플의 마지막 주일과 그해 절기 · 명절 날짜 |
| `src/lib/sample-upgrade.ts` | 저장된 체험 샘플을 손대지 않았는지 지문으로 확인 (`sampleMark` · `isLegacySample` · `upgradeSampleBudgets`, 호출은 `mock-store.ts`의 `loadLocalData`) |
| `src/lib/church-name.ts` | 프로그램 이름(`PROGRAM_NAME`) · 로그인 전 교회 이름 · 브라우저 탭 제목(교회 이름이 없으면 `반석위 (BanseokWi) · 교회 교적·재정 관리`) |
| `src/components/ChurchLogo.tsx` | 기본 로고 「모퉁잇돌」 (`public/icon.svg` · PNG 아이콘과 같은 도형) |
| `src/components/AppShell.tsx` | PC 사이드바 · 모바일 메뉴 · 화면 틀 |
| `src/components/DemoNotice.tsx` | 체험용 안내 띠 (로컬 체험 모드에만, 인쇄 제외) |
| `src/components/ProgramInfoModal.tsx` | `프로그램·버전 정보` 버튼과 창 (반석위 이름 · 버전(`package.json`의 `version`) · 제작자 · 저장소 · 사용 원칙 · 인사 안내) |
| `src/components/DateTextField.tsx` | 숫자만 이어서 치는 날짜 입력칸 (형식·날짜 확인은 `src/lib/date-input.ts`) |
| `src/lib/form-keys.ts` | 입력칸에서 엔터를 눌러도 저장되며 닫히지 않게 함 (`ignoreEnterSubmit`) |
| `src/lib/use-close-on-back.ts` | 뒤로 가기로 맨 위 창만 닫기 (`useCloseOnBack`) |
| `src/lib/auto-backup.ts` | 기기 안 자동 시점 백업 |
| `src/modules/auth/AuthProvider.tsx` | 로그인 · 가입 · 권한 · 미리보기 |
| `src/modules/auth/components/LoginScreen.tsx` | 로그인 · 사용 신청 · 승인 대기 화면 (카드 아래 프로그램 이름 한 줄) |
| `src/modules/auth/permissions.ts` | 역할별 메뉴 · 쓰기 범위 |
| `src/modules/settings/account-structure.ts` | 기본 수입 · 지출 계정 |
| `src/modules/settings/components/OrgAndProgramsTab.tsx` | 소그룹 · 직분 · 사역팀 · 과정 설정의 서브 탭 4개 |
| `src/modules/settings/components/finance/` | 헌금·기타수입·지출 항목의 한 줄 요약과 수정 패널(`IncomeItemRow` · `IncomeItemsCard` · `ExpenseItemRow`), 항목별 사용 현황(`use-item-usage`) |
| `src/modules/groups/newcomer-team.ts` | 새가족 전용 소그룹 판별 · 숨김(미운영) 처리 |
| `src/modules/settings/components/org/` | 서브 탭별 화면(`CellGroupsCard` · `MemberRolesCard`(교역자 · 제직회 포함 지정) · `MinistryTeamsCard` · `ProgramsCard`), 소그룹 호칭 · 오후예배 운영 카드(`ChurchOperationCards`)와 공통 줄·수정 패널·순서 변경(`OrgListControls`) |
| `src/modules/settings/church-labels.ts` | 소그룹 · 보조 예배 호칭 |
| `src/modules/attendance/attendance-days.ts` | 주일별 출석 자료와 출석률 계산 (개인표 · 현황 · 통계 공용) |
| `src/modules/attendance/visitors.ts` | 방문자 출석(이름 · 무명 인원수) 기록의 모양과 인원 계산, 입력 화면은 `components/VisitorSection.tsx` |
| `src/modules/members/components/MemberNoteHost.tsx` | 제자리 목회 노트 패널(`MemberNoteHostProvider` · `useInPageMemberNote`). 감싼 화면(`메인 홈` · `출석 통계·보고서`)에서 성도 이름이나 `목회 노트`를 누르면 페이지 이동 없이 목회 노트와 성도 정보 수정 창을 띄움 |
| `src/modules/members/components/MemberSearchBox.tsx` | 교적 관리 검색칸과 이름 자동찾기 목록 |
| `src/modules/members/roles.ts` | 직분 목록 공통 규칙: 교역자(`isClergyRole`) · 제직회 포함(`isOfficerRole`, 기본값 `isDefaultOfficerRoleName`) · 직분순 정렬(`getRoleRank`) · 은퇴 표시(`formatMemberRole` · `canRetireFromRole` · `getMemberRoleRank`) |
| `src/modules/members/components/AllMembersPrintModal.tsx` | 전교인 · 회의 출석 명부(대상 범위 · `제직회용`은 직분 관리의 `제직회 포함` 기준 · `직분 세부 선택` 펼침 · A4 2단/1단 인쇄 · CSV) |
| `src/modules/members/components/EmergencyDirectoryModal.tsx` | 소그룹별 연락망 인쇄 · CSV |
| `src/modules/attendance/components/MemberYearTable.tsx` | 개인별 연간 출석표. 조회·인쇄 틀은 `MemberYearAttendancePanel`, 팝업은 `MemberYearAttendanceModal` |
| `src/modules/groups/affiliation.ts` | 성도의 소속 판정 (목회자 · 소그룹 · 새가족 · 미배정) |
| `src/modules/reports/daily-ledger.ts` · `components/DailyFinanceReportSheet.tsx` | 일계표 계산(하루치 이월·수입·지출·잔액)과 화면·A4 인쇄 |
| `src/modules/reports/ledger-budget.ts` · `components/LedgerBudgetSummary.tsx` | 상세 내역 검색 목록 위의 예산 대비 요약(항목별 예산·지출·남은 예산·집행률) |
| `src/modules/reports/sunday-attendance.ts` | 주일 출석 현황의 기간 · 필터 · 정렬 · 합계 · CSV, 직분별 비교 |
| `src/modules/reports/components/attendance/` | 주일 출석 현황 탭 · 도장표 · A4 가로 인쇄, 소그룹별·직분별 비교 카드와 상세 팝업 |
| `src/components/PrintPortal.tsx` | 팝업 안에서 쓰는 인쇄 전용 서식 |
| `src/lib/church-week.ts` | 한 주의 기준(월요일~주일 · 주일~토요일)과 주간 계산 |
| `src/modules/finance/opening-balance.ts` | 이월금 · 운영 잔액 계산 |
| `src/modules/finance/week-basis-change.ts` | 주간 기준을 바꾸기 전에 합계가 달라지는 주간 계산 |
| `src/modules/receipts/receipt-content.ts` | 기부금 영수증 출력 내용 · 근거법령 표기 |
| `src/modules/receipts/serial-number.ts` | 일련번호 규칙(발급 연도 · 다음 번호 · 중복 확인), 입력 상태는 `use-serial-draft.ts` |
| `src/modules/receipts/components/OfficialReceiptSheet.tsx` | 별지 제45호의2서식(개정 2026. 1. 2.) 앞쪽 A4 1장 인쇄 양식, 화면은 축소 표시 |
| `src/modules/receipts/receipt-docs.ts` | 영수증 뒤에 붙는 증빙 서류: PDF·사진을 쪽 그림으로 바꾸기 · 저장 · 불러오기 (`public/pdf-cmaps/`는 한글 PDF용 글자표) |
| `src/modules/receipts/seal-image.ts` | 영수증에 찍는 직인 크기 · 대표자 도장(여백·종이 바탕 없애기, 불러오기) |
| `src/modules/receipts/print-file-name.ts` | 영수증을 PDF로 저장할 때의 파일 이름 |
| `src/modules/receipts/components/ReceiptPreviewModal.tsx` | 영수증 미리보기 · 출력 내용 직접 수정(일련번호 포함) · 이메일 발송 준비 |
| `src/modules/receipts/components/ManualReceiptModal.tsx` | 수기 영수증 작성 (일련번호 입력 포함) |
| `src/modules/settings/components/YoramManagementTab.tsx` | `교회 설정 > 요람 앱 관리` 탭(담임목사 전용) — 5개 서브 탭(`기본 · 공지 · 메뉴` · `주보 · 바탕 합성` · `유튜브 · 링크 · 계좌` · `교인 인증 점검` · `성경읽기 · 완독 인증서`) 및 미저장 변경사항 감지 |
| `src/modules/yoram/` | 모바일 요람 연동 API(`yoram-api.ts`) · 주보 압축/3면 접지 분할/바탕 합성(`bulletin-upload.ts`) · 실시간 알림 공유 풀 훅(`use-yoram-notifications.ts`) · 서브 탭 패널(`YoramBasicNoticeSection` · `YoramCardsSection` · `YoramBulletinSection` · `YoramTemplateOverlayPanel` · `YoramMediaLinksSection` · `YoramPasswordCard`(처음 인증할 때 묻는 교회 암호) · `YoramSessionsCard`(인증된 성도 목록) · `YoramSessionCut`(성도 정보 창의 인증 끊기) · `YoramAuthCheckCard` · `YoramReadingTab`(읽은 해 고르기) · `YoramReadingProgressSection`(성도별 성경읽기 현황) · `YoramCertificateSection`(완독 명단과 직인 설정)) · 완독 인증서 그리기(`certificate-generator.ts`, 요람 앱과 같은 파일)와 인쇄 창(`CertificateModal`) · 기도요청/수정요청 모달 · 리더 기도요청 카드 |

## 4. 지켜야 할 구조

- `src/app/layout.tsx`에서 `AuthProvider`는 반드시 `ChurchStoreProvider` **바깥**에 있어야 합니다.
- 새 자료 종류를 추가하면 `cloud-sync.ts`의 `SYNC_TABLES`와 `supabase/install.sql`의 테이블·정책·실시간 목록을 함께 고칩니다.
- 실제 교적·재정 자료, 백업 파일, `.env.local`은 저장소에 올리지 않습니다(`.gitignore`로 제외).

## 5. 실행

```bash
npm install
npm run dev          # http://localhost:3000
npx tsc --noEmit     # 타입 검사
npm run build        # 배포용 빌드
```
