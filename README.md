# 반석위 (BanseokWi)

*교회 교적 · 재정 관리 시스템*

성도 교적부터 출석, 심방, 헌금, 예산, 기부금 영수증까지 한곳에서 관리하는 **무료 교회 행정 프로그램**입니다.
우리 교회 전용 서버를 무료로 만들어 쓰기 때문에, 자료는 제작자가 아닌 **우리 교회 계정에만** 저장됩니다.

> **"모든 주의 몸된 교회들이 행정의 부담을 내려놓고<br>오직 복음의 일에 정진하길 소망하며 만들었습니다."**
>
> 만든 사람: 돈암우리교회 남태웅 목사 · 문의: [pastor@donamwoori.org](mailto:pastor@donamwoori.org)

모든 교회와 비영리 목회 현장에서 **무료로 설치하고, 고쳐 쓰고, 나누어 주셔도 좋습니다.** 유료 판매·영리 구독 서비스 등 상업적 용도로는 사용할 수 없으며, 나누실 때는 출처를 남겨 주세요. ([사용 조건](#사용-조건과-책임-안내))

사용 중이신 교회의 반가운 인사나 개선 의견은 언제든 메일 또는 GitHub Discussions로 남겨 주세요.

코딩을 몰라도 괜찮습니다. 단추를 누르고 화면을 따라가면 설치됩니다. 복사해서 붙여 넣는 일은 없습니다.

[![설치하기](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fpastor-ui%2Fchurch-admin&project-name=church-admin&repository-name=church-admin&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

> 처음이시면 누르기 전에 아래 [설치하기](#설치하기)를 한 번 읽어 주세요.

---

## 무엇을 할 수 있나요?

| 분야 | 주요 기능 |
| --- | --- |
| **교적** | 성도 카드·사진, 신앙 가계도, 새가족 과정, 전교인 명단·연락망 인쇄, CSV 일괄 등록 |
| **소그룹** | 목장·구역·셀 등 우리 교회가 쓰는 이름으로 변경, 소그룹 편성, 리더 전용 간편 화면 |
| **출석·심방** | 주일·오후 예배와 양육 과정 출석, 방문자 기록(이름 · 인원수), 결석자 돌봄, 심방 기록과 목회 노트 |
| **재정** | 빠른 헌금 입력, 지출 관리, 단식 회계, 고정 지출, 월별 결재 잠금, 변경 이력 |
| **예산·결산** | 연간 예산 편성, 결산 보고서, 제직회·공동의회용 회의 양식 인쇄 |
| **기부금 영수증** | 법정 서식 영수증, 직인 등록, 증빙 서류 함께 인쇄, 발급 대장, 홈택스용 CSV |
| **성경읽기** | 요람에서 체크한 성도별 읽기 현황(구약 · 신약 진행률, 마지막 체크), 다 읽은 성도에게 완독 인증서 인쇄 (A4, 담임목사 이름과 직인) |
| **권한** | 담임목사 · 열람 전용 · 재정 담당자 · 소그룹 리더 4종 분리 |
| **기기** | PC와 스마트폰 모두 사용, 홈 화면에 앱처럼 설치(PWA) |

---

## 설치하기

준비물은 **이메일 주소** 하나입니다. 비용은 들지 않습니다.

### ① GitHub 가입하기

[github.com](https://github.com/signup)에서 무료로 가입합니다. 가입할 때 이메일로 온 숫자를 넣는 단계가 있습니다. 이미 계정이 있으면 넘어갑니다.

직접 가입할 곳은 여기 한 곳뿐입니다. Vercel과 Supabase는 다음 단계에서 GitHub 계정으로 함께 만들어집니다.

### ② 설치 단추 누르기

1. 이 안내서 맨 위의 **Deploy** 단추를 누르고 **Continue with GitHub**로 들어갑니다. Vercel에 따로 가입하지 않아도 이때 함께 가입됩니다. 요금제를 물으면 무료인 **Hobby**를 고릅니다.
2. 이름과 자물쇠(비공개) 표시는 그대로 두고 **Create**를 누릅니다.

   <img src="docs/install/0-create.png" width="480" alt="Create 단추">

3. **Supabase** 옆의 **Add**를 누르고, 이어서 **Accept and Create**(약관 동의)를 누릅니다.

   <img src="docs/install/1-add-supabase.png" width="420" alt="Supabase 옆의 Add 단추"> <img src="docs/install/2-accept.png" width="420" alt="Accept and Create 단추">

4. ⚠️ **여기가 가장 중요합니다. 지역을 꼭 서울로 바꿔 주세요.**
   맨 위 **Primary Region** 칸을 눌러 `Seoul`을 치고 **Seoul, South Korea (Northeast)** 를 고릅니다. 눈에 잘 띄지 않아 지나치기 쉬운데, **나중에 바꿀 수 없습니다.** 요금제는 **Supabase Free Plan($0)** 그대로 두고 **Continue**를 누릅니다.

   <img src="docs/install/3-region-seoul.png" width="480" alt="Primary Region 칸에서 Seoul, 요금제에서 Free Plan을 고른 화면">

5. 확인 화면에서 **Primary Region이 Seoul인지 한 번 더** 봅니다. 다르면 **Back**을 눌러 고칩니다. 맞으면 **Create**를 누릅니다.

   <img src="docs/install/4-confirm.png" width="480" alt="Primary Region이 Seoul인지 보고 Create를 누르는 화면">

6. 저장소가 다 만들어지면 **Done**을 누릅니다. 배포가 저절로 시작되고 1~5분 걸립니다. 교회 장부 틀도 이때 자동으로 만들어지니 창을 닫지 말고 기다려 주세요.

<details>
<summary><b>빨간 글씨로 "You are already a member of an organization named …"가 나올 때</b></summary>

이미 쓰시던 Supabase 계정에 같은 이름의 조직이 있다는 뜻입니다. 새 탭에서 [Supabase 조직 설정](https://supabase.com/dashboard/org/_/general)을 열어 **Organization name**을 다른 이름으로 바꾸고 저장한 뒤, 원래 창에서 **Accept and Create**를 다시 누르세요. 이름만 바뀌고 저장된 자료는 그대로입니다. 같은 페이지에 있는 **삭제(Delete)** 단추는 누르지 마세요.

</details>

### ③ 교회 이름과 계정 만들기

1. **Deployed to Production**이 나오면 **Visit**를 누릅니다. **설치가 끝났습니다** 화면이 나옵니다.

   <img src="docs/install/5-visit.png" width="420" alt="Visit 단추">

2. 교회 이름, 담임목사님 이름, 이메일, 비밀번호를 적고 수입 · 지출을 묶는 한 주를 고른 뒤 **시작하기**를 누르면 끝입니다. 한 주의 기준은 나중에 교회 설정에서 바꿀 수 있습니다.
3. 주소를 즐겨찾기에 넣어 두세요.

> 🔒 적으신 내용은 **우리 교회 계정의 저장소에만** 저장되고, 이 앱을 만든 사람에게는 전달되지 않습니다. 비밀번호는 아무도 읽을 수 없게 암호화되어 저장됩니다.

> ⚠️ 이 화면에서 **맨 처음 계정을 만든 1명이 담임목사 권한**을 받습니다. 설치하면 바로 만들어 주세요. 3일이 지나면 안전을 위해 닫히고, Vercel에서 다시 배포(**Redeploy**)하면 열립니다.

### ④ 우리 교회에 맞추기

1. **교회 설정**에서 차례대로 입력합니다.
   - **교회 정보**: 교회 이름, 고유번호, 대표자, 주소
   - **직인 · 증빙 서류**: 영수증에 찍힐 직인 (선택 — 없으면 `(인)` 칸이 비워져 출력되어 직접 날인할 수 있습니다), 영수증 뒤에 함께 인쇄할 고유번호증 · 소속증명서 · 법인설립허가증
   - **목장 · 직분 · 사역팀 · 과정**: 소그룹 호칭(구역·목장·셀 등), 소그룹 이름과 리더, 직분, 사역팀, 오후예배 사용 여부와 양육 과정
   - **재정 · 예산 설정 > 주간 기준 · 고정 지출 · 통장 · 이월금**: 한 주의 기준(월요일~주일 또는 주일~토요일), 통장과 올해 시작 이월금
2. **기존에 다른 교적을 사용하시던 분만** 하시면 됩니다. 쓰시던 프로그램에서 **전체 교인 명단**을 엑셀 파일로 받아, **교적 관리 > CSV 일괄 등록**의 양식에 옮겨 한 번에 넣습니다.
   - 받을 항목: 이름(필수), 성별, 휴대폰 번호, 생년월일, 양력·음력, 직분, 구역(목장), 주소, 세대주 이름, 세대주와의 관계, 세례, 등록일
   - 사진, 출석 기록, 헌금 내역은 옮겨지지 않습니다. 주민등록번호는 넣지 마세요.
   - 처음 교적을 시작하는 교회는 **교적 관리 > 성도 추가**에서 한 분씩 넣습니다.
3. 직분자들도 같은 주소에서 사용 신청을 하도록 안내하고, **교회 설정 > 사용자 · 권한**에서 승인합니다.

### ⑤ 새 버전 자동으로 받기 켜기 (선택)

[새 기능 업데이트 받기](#새-기능-업데이트-받기)를 보고 한 번만 켜 두면, 새 기능과 고친 내용을 매주 저절로 받습니다.

### ⑥ 성도용 요람 앱도 쓰기 (선택)

**교회 설정 > 요람 앱 관리**에서 **요람 앱 만들기**를 누릅니다. **Create**를 누르고, Supabase 옆의 **Add**를 누른 뒤, **Existing Database**라고 적힌 줄의 **Connect**, **Acknowledge and Continue**, **Connect Project**를 차례로 누르면 됩니다. 화면 그림은 [요람 안내서](https://github.com/pastor-ui/church-yoram#readme)에 있습니다.

<details>
<summary><b>설치 단추를 쓰지 않고 직접 설치하기 (이미 Supabase를 쓰고 계신 분)</b></summary>

#### ① 자료를 저장할 서버 만들기 (Supabase)

1. [supabase.com](https://supabase.com)에서 무료로 가입합니다.
2. **New project**를 누르고 아래처럼 입력합니다.
   - **Name**: 원하는 이름 (예: `our-church`)
   - **Database Password**: 자동 생성 후 안전한 곳에 적어 두기
   - **Region**: **Northeast Asia (Seoul)** (목록에서 `Specific region`을 골라야 보일 수 있습니다)
3. 프로젝트가 만들어지면 위쪽의 **Connect** 버튼을 누릅니다. 여기서 두 값을 복사해 메모장에 붙여 둡니다.
   - **Project URL**: `https://your-project-id.supabase.co` 모양의 주소
   - **anon / Publishable key**: 공개용 키 (`Project Settings > API Keys`에서도 볼 수 있습니다)

> ⚠️ **`secret` 또는 `service_role` 키는 절대 사용하지 마세요.** 모든 자료를 열 수 있는 마스터 키입니다.

4. **이메일 인증을 꺼 주세요.** `Authentication > Sign In / Providers > Email`에서 **Confirm email**을 끄고 저장합니다. (화면에 따라 `Authentication > Providers > Email`로 보입니다.)

> 💡 **왜 끄나요?** Supabase가 기본으로 보내 주는 인증 메일은 보낼 수 있는 양이 매우 적고, 프로젝트 관리자가 아닌 사람에게는 도착하지 않습니다. 켜 두면 직분자들이 가입할 때 막히게 됩니다.
> 끄더라도 두 번째 가입자부터는 담임목사가 승인하기 전까지 교회 자료를 볼 수 없습니다. 승인하기 전에 본인이 맞는지 꼭 확인해 주세요.
> 인증을 꼭 쓰고 싶다면 외부 메일 발송 서비스(Custom SMTP)를 연결하면 됩니다.

#### ② 교회 장부 틀 만들기 (SQL 1번 실행)

1. [`supabase/install.sql`](https://github.com/pastor-ui/church-admin/blob/main/supabase/install.sql)을 열고, 오른쪽 위의 **복사 아이콘(Copy raw file)** 을 누릅니다.
2. Supabase 왼쪽 메뉴에서 **SQL Editor**를 열고 빈 칸에 붙여 넣습니다.
3. **Run**을 한 번 누릅니다. 확인 창이 뜨면 실행을 계속합니다. 처음 설치할 때 정상적으로 나올 수 있는 안내입니다.
4. 아래 결과에 **설치 완료**가 보이면 성공입니다. 실수로 두 번 실행해도 괜찮습니다.

#### ③ 우리 교회 접속 주소 만들기 (Vercel)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fpastor-ui%2Fchurch-admin&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY&envDescription=Supabase%20Project%20URL%EA%B3%BC%20anon%20%2F%20Publishable%20key%EB%A5%BC%20%EB%B6%99%EC%97%AC%EB%84%A3%EC%96%B4%20%EC%A3%BC%EC%84%B8%EC%9A%94&envLink=https%3A%2F%2Fgithub.com%2Fpastor-ui%2Fchurch-admin%23readme&project-name=church-admin&repository-name=church-admin)

1. 위 **Deploy** 버튼을 누르고 GitHub 계정으로 로그인합니다.
2. 저장소는 **Private(비공개)** 그대로 두고 만듭니다.
3. 두 칸에 ①에서 복사한 값을 붙여 넣습니다.
   - `NEXT_PUBLIC_SUPABASE_URL` → **Project URL**
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → **anon / Publishable key**
4. **Deploy**를 누르고 2~3분 기다리면 `https://church-admin-○○.vercel.app` 같은 주소가 만들어집니다.
5. 이 주소를 Supabase의 **Authentication > URL Configuration > Site URL**에 붙여 넣고 저장합니다.

#### ④ 담임목사 가입하기

**배포가 끝나면 바로** 새 주소에 접속해 **사용 신청 (회원가입)** 을 누르고 가입합니다. **맨 처음 가입한 1명이 자동으로 담임목사 권한**을 받습니다. 필요한 분들이 모두 가입했다면 Supabase의 `Authentication > Sign In / Providers`에서 새 회원가입(**Allow new users to sign up**)을 꺼 두면 더 안전합니다.

</details>

---

## 스마트폰에 앱으로 설치하기

- **갤럭시 (크롬)**: 교회 주소 접속 → 오른쪽 위 `⋮` → **홈 화면에 추가** 또는 **앱 설치**
- **아이폰 (사파리)**: 교회 주소 접속 → 공유 버튼 → **홈 화면에 추가**

## 첫 화면에 우리 교회 이름 표시하기 (선택)

로그인한 뒤에는 교회 설정에 저장한 이름이 보입니다. 교회 이름을 정하기 전에는 브라우저 탭에 프로그램 이름(`반석위 (BanseokWi) · 교회 교적·재정 관리`)이 보입니다. 로그인 전 화면과 브라우저 탭에도 교회 이름을 넣고 싶다면:

1. Vercel 프로젝트의 **Settings > Environment Variables**에서 `NEXT_PUBLIC_CHURCH_NAME`을 추가하고 교회 이름을 입력합니다.
2. **Deployments**에서 최근 배포의 `⋯` → **Redeploy**를 누릅니다.

---

## 새 기능 업데이트 받기

업데이트를 해도 성도·재정 자료는 Supabase에 따로 있으므로 그대로 유지됩니다. 그래도 업데이트 전에 **교회 설정 > 백업 · 자료**에서 백업 파일을 한 번 내려받아 두세요.

**설치 단추로 설치한 교회**는 한 번만 켜 두면 됩니다.

1. [GitHub에 로그인](https://github.com/login)합니다. 설치할 때 쓴 계정이어야 합니다. 로그인하지 않으면 다음 화면에서 404가 나옵니다.
2. 교적 앱의 **교회 설정 > 교회 정보** 맨 위에서 **교적 앱 켜기**를 누릅니다.
3. GitHub 화면이 열리면 초록색 **Commit changes…**를 누르고, 작은 창에서 **Commit changes**를 한 번 더 누릅니다. 내용은 미리 적혀 있으니 고치지 않습니다.

   <img src="docs/install/6-commit.png" alt="오른쪽 위 Commit changes 단추" width="560">

   <img src="docs/install/7-commit-confirm.png" alt="작은 창의 Commit changes 단추" width="360">

4. 요람 앱도 만드셨다면 **요람 앱 켜기**도 똑같이 합니다.

그다음부터는 매주 화요일 새벽에 새 버전이 있으면 자동으로 받습니다. 장부 틀이 바뀌어도 함께 맞춰집니다.

- 바로 받고 싶을 때: 내 GitHub 저장소의 **Actions > 새 버전 받기 > Run workflow**
- 그만 받고 싶을 때: 같은 화면의 **⋯ > Disable workflow**
- 프로그램 코드를 직접 고친 교회는 고친 내용이 지워지지 않도록 자동으로 받지 않습니다.

<details>
<summary><b>직접 설치한 교회의 업데이트 방법</b></summary>

직접 설치한 교회는 새 버전을 받아도 **SQL이 자동으로 실행되지 않습니다.** 아래 방법으로 원하실 때 받으세요.

**처음 한 번만: 업데이트 통로 연결하기**

Deploy 버튼은 프로그램을 우리 교회 저장소로 복사하기 때문에, 그 저장소에는 `Sync fork` 버튼이 보이지 않습니다. 아래처럼 한 번만 연결해 주세요.

1. [이 저장소](https://github.com/pastor-ui/church-admin) 오른쪽 위의 **Fork**를 눌러 내 GitHub에 만듭니다.
2. Vercel 프로젝트의 **Settings > Git**에서 기존 저장소 연결을 끊고(**Disconnect**), 방금 만든 Fork 저장소를 연결합니다.

Fork한 저장소는 공개되지만 프로그램 코드만 들어 있습니다. 성도 자료와 접속 키는 들어가지 않으니, 백업 파일이나 키를 저장소에 직접 올리지만 마세요.

**그다음부터: 버튼 한 번**

1. 내 GitHub의 Fork 저장소에서 **Sync fork > Update branch**를 누릅니다.
2. Vercel이 자동으로 새 버전을 다시 배포합니다.
3. 업데이트 안내에 "install.sql 다시 실행"이 적혀 있을 때만 ②단계를 한 번 더 합니다.

</details>

---

## 무료로 어디까지 쓸 수 있나요?

출석 50~200명 규모의 중소형 교회는 **무료 플랜으로 충분히 운영**할 수 있습니다. 성도가 많은 교회이거나 사진 등 큰 파일을 많이 보관한다면 유료 플랜 전환을 권장합니다.

- **Supabase 무료 플랜**: 데이터베이스 500MB (2026년 12월 확인). **일주일 동안 아무도 쓰지 않으면 자동으로 멈춥니다.** 자료는 남아 있으며 Supabase 대시보드에서 다시 켤 수 있습니다.
- **Vercel 무료(Hobby) 플랜**: 개인·비상업 용도로 제공됩니다. 교회 상황에 맞는지 [이용 조건](https://vercel.com/docs/plans/hobby)을 확인해 주세요.
- 한도와 가격은 바뀔 수 있습니다: [Supabase 요금](https://supabase.com/pricing) · [Vercel 요금](https://vercel.com/pricing)

**백업은 꼭 해 주세요.** 매달 한 번 **교회 설정 > 백업 · 자료**에서 백업 파일을 내려받아 안전한 곳에 보관하시길 권합니다. 이 파일에는 개인정보가 들어 있으니 메신저나 공개된 곳에 올리지 마세요.

---

## 막힐 때 확인하세요

<details>
<summary><b>설치 중에 빨간 글씨로 배포가 실패했어요</b></summary>

방금 만든 저장소가 아직 준비되지 않았을 때 그럴 수 있습니다. 5분쯤 뒤에 Vercel의 **Deployments**에서 맨 위 줄의 `⋯` → **Redeploy**를 눌러 주세요. 계속 실패하면 화면을 찍어 문의해 주세요.
</details>

<details>
<summary><b>"로컬 미리보기 모드"라고 나오고 로그인 화면이 안 보여요</b></summary>

Supabase 키가 연결되지 않은 상태입니다. Vercel의 **Settings > Environment Variables**에서 두 값을 확인하고 **Redeploy**를 눌러 주세요. 이 상태에서 입력한 내용은 해당 브라우저에만 저장됩니다.
</details>

<details>
<summary><b>가입했는데 인증 메일이 오지 않아요</b></summary>

직접 설치한 교회라면 직접 설치하기 ①단계 4번처럼 **Confirm email**을 꺼 주세요. 이미 가입한 계정이 계속 막히면 **SQL Editor**에서 아래를 실행합니다. (이메일 주소만 바꿔 주세요.)

```sql
update auth.users set email_confirmed_at = now()
where email = 'admin@church.org' and email_confirmed_at is null;
```
</details>

<details>
<summary><b>처음 가입했는데 승인 대기로 나와요 / 첫 가입 때 이메일을 잘못 적었어요</b></summary>

이미 다른 계정이 먼저 가입된 경우입니다. 올바른 이메일로 다시 가입한 뒤 **SQL Editor**에서 아래를 실행하고 화면을 새로고침해 주세요. (이메일 주소만 바꿔 주세요.)

```sql
update public.profiles set role = 'pastor' where email = 'admin@church.org';
```

그다음 **교회 설정 > 사용자 · 권한**에서 잘못 만들어진 계정을 삭제합니다.
</details>

<details>
<summary><b>"클라우드 데이터를 불러오지 못했습니다"라고 나와요</b></summary>

설치 단추로 설치한 교회는 Vercel의 **Deployments**에서 맨 위 줄의 `⋯` → **Redeploy**를 눌러 주세요. 직접 설치한 교회는 `install.sql`을 다시 실행해 주세요. Supabase 프로젝트가 멈춰 있다면 대시보드에서 다시 켜 주세요.
</details>

---

## 사용 조건과 책임 안내

### 사용 범위

- **무료 사용 · 수정 · 배포 환영**: 모든 교회와 비영리 목회 현장에서 무료로 자유롭게 설치·사용하고, 각 교회 형편에 맞게 수정하거나 다른 교회에 나누어 주셔도 좋습니다.
- **상업적 용도 금지**: 본 프로그램이나 수정본을 유료로 판매하거나 영리 목적의 구독 서비스(SaaS)·대행 사업에 사용하는 것은 금지합니다.
- **출처 유지**: 수정·재배포 시 프로그램 이름(반석위 (BanseokWi))과 원 제작 출처(돈암우리교회 남태웅 목사)를 남겨 주시기 바랍니다.

자세한 내용은 [LICENSE](LICENSE)를 확인해 주세요. 앱 안에서는 메뉴 맨 아래의 **프로그램·버전 정보**에서 같은 내용을 볼 수 있습니다.

### 면책 조항

각 교회는 자체 클라우드 계정(Supabase·Vercel) 또는 자체 환경에 데이터를 독립적으로 보관·운영하며, 성도 개인정보(주민등록번호 등) 보호, 정기 백업 관리, 세무 신고(기부금 영수증·종교인소득 등)의 적정성 확인 및 법적 책임은 프로그램을 운영하는 해당 교회에 있습니다. 제작자는 무료 배포 소프트웨어 사용 과정에서 발생하는 데이터 손실이나 세무·행정상 문제에 대해 법적 책임을 지지 않습니다.

---

## 개발자용 안내

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

`.env.example`을 `.env.local`로 복사해 키를 입력하면 클라우드 모드로, 비워 두면 가상 자료가 들어 있는 로컬 체험 모드로 실행됩니다. 구조는 [PROJECT_MAP.md](PROJECT_MAP.md), 설계 규칙은 [PLAN.md](PLAN.md)에 있습니다.
