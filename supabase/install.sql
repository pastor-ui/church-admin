-- =====================================================================
-- 교회 교적·재정 관리 — Supabase 통합 설치 스크립트 (install.sql)
-- =====================================================================
-- 사용법
--   1) Supabase 대시보드 왼쪽 메뉴에서 [SQL Editor] 를 엽니다.
--   2) 이 파일 전체를 복사해 붙여 넣고 [Run] 을 한 번 누릅니다.
--   3) 아래 결과에 "설치 완료" 가 보이면 끝입니다.
--   · 실수로 두 번 실행해도 괜찮습니다. 이미 있는 자료는 지우거나 바꾸지 않습니다.
--   · 중간에 오류가 나면 전체가 취소되므로, 반쯤 설치된 상태가 남지 않습니다.
--
-- 권한 (profiles.role)
--   pastor  : 담임목사 — 전체 열람·입력·수정·삭제 + 사용자 권한 지정
--   viewer  : 열람 전용(당회·장로 등) — 조회만. 목회 노트·심방·리더 보고는
--             [교회 설정]의 공개 스위치(viewerPastoralAccess)를 켰을 때만 조회
--   finance : 재정 담당자 — 재정 자료 열람·입력·수정, 성도는 최소 정보(RPC)만
--   leader  : 소그룹 리더 — 담당 소그룹의 출석·보고만, 명단은 최소 정보(RPC)만
--   pending : 승인 대기 — 모든 교회 자료 차단
--   ※ 겸직(profiles.extra_roles): 기본 역할 외에 viewer·finance·leader 를 추가할 수 있고,
--     권한은 모든 역할의 합집합으로 판정합니다.
--
-- 첫 가입자
--   사용자가 한 명도 없을 때 가장 먼저 가입한 1명만 자동으로 담임목사(pastor)가 됩니다.
--   두 번째 가입자부터는 예외 없이 승인 대기(pending)로 등록됩니다.
--
-- 저장 구조
--   앱 자료 종류마다 테이블 1개(id + data jsonb). 앱 코드의 src/lib/supabase/cloud-sync.ts 와
--   1:1 로 대응합니다. 파일 저장소(Storage)는 사용하지 않습니다(직인 등 이미지는 설정 자료에 포함).
--
-- 차례
--   1. 사용자 프로필 · 권한 조회 함수      5. 보호 장치(트리거)
--   2. 데이터 테이블 · 인덱스              6. 회원가입 처리(첫 가입자 = 담임목사)
--   3. 보조 함수                           7. 최소 정보 조회 함수(RPC)
--   4. 행 단위 접근 정책(RLS)              8. 접근 권한(GRANT) · 실시간 알림
--                                          9. 확장팩 연결 안내 (yoram_addon.sql)
-- =====================================================================

begin;

-- =====================================================================
-- 1. 사용자 프로필 · 권한 조회 함수
-- =====================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'pending'
    check (role in ('pastor', 'viewer', 'finance', 'leader', 'pending')),
  leader_group_id text,
  -- 겸직 권한: 'viewer' · 'finance' · 'leader' 만 허용
  extra_roles text[] not null default '{}',
  created_at timestamptz not null default now()
);
-- 기존 DB 재실행 시 겸직 컬럼·제약 보강
alter table public.profiles
  add column if not exists extra_roles text[] not null default '{}';
alter table public.profiles
  drop constraint if exists profiles_extra_roles_check;
alter table public.profiles
  add constraint profiles_extra_roles_check
  check (extra_roles <@ array['viewer', 'finance', 'leader']::text[]);

-- 권한 조회 헬퍼 (security definer → profiles RLS 재귀 방지)
-- 기본 역할 1개
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'pending');
$$;

-- 권한 합집합 (role ∪ extra_roles). 승인 대기·프로필 없음 → {'pending'}
create or replace function public.app_roles()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select case
              when p.role = 'pending' then array['pending']::text[]
              else array(
                select distinct r
                  from unnest(array[p.role] || coalesce(p.extra_roles, '{}'::text[])) as r
                 where r in ('pastor', 'viewer', 'finance', 'leader')
              )
            end
       from public.profiles p
      where p.id = auth.uid()),
    array['pending']::text[]
  );
$$;

create or replace function public.app_has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_role <> 'pending' and p_role = any (public.app_roles());
$$;

create or replace function public.app_has_any_role(p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not ('pending' = any (r)) and r && p_roles
    from (select public.app_roles() as r) s;
$$;

-- 목장 리더(기본 역할 또는 겸직) 담당 목장
create or replace function public.app_leader_group()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select leader_group_id from public.profiles
  where id = auth.uid()
    and role <> 'pending'
    and (role = 'leader' or 'leader' = any (coalesce(extra_roles, '{}'::text[])));
$$;
-- =====================================================================
-- 2. 데이터 테이블 · 인덱스
-- =====================================================================
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 단순 JSON 컬렉션 (id + data)
do $$
declare
  t text;
begin
  foreach t in array array[
    'cell_groups',
    'group_snapshots',
    'ministry_teams',
    'visitations',
    'programs',
    'afternoon_sessions',
    'external_donors',
    'offerings',
    'deleted_offerings',
    'expenses',
    'deleted_expenses',
    'recurring_expense_templates',
    'receipt_issuances',
    'church_meta'
  ]
  loop
    execute format(
      'create table if not exists public.%I (
         id text primary key,
         data jsonb not null default ''{}''::jsonb,
         updated_at timestamptz not null default now()
       )', t);
  end loop;
end;
$$;

-- 월별 확인 잠금(결재 완료) — id = 'YYYY-MM'
create table if not exists public.finance_month_locks (
  id text primary key check (id ~ '^[0-9]{4}-[0-9]{2}$'),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 성도 (목회 노트는 pastoral_notes 로 분리 저장)
create table if not exists public.members (
  id text primary key,
  name text not null default '',
  cell_group_id text,
  status text,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists members_cell_group_idx on public.members (cell_group_id);

-- 성도별 목회 노트 (열람 전용 공개 스위치 대상)
create table if not exists public.pastoral_notes (
  id text primary key, -- = members.id
  note text not null default '',
  note_date text,
  updated_at timestamptz not null default now()
);

-- 성도별 주민등록번호 (기부금 영수증 식별번호 — 담임목사 전용, 재정 담당자는 finance_member_directory RPC 로만)
create table if not exists public.member_identities (
  id text primary key, -- = members.id
  resident_id text not null default '',
  updated_at timestamptz not null default now()
);

-- 외부 헌금자·영수증 발급본 주민등록번호 (담임목사·재정 담당자 전용)
-- id = 'external:<외부 헌금자 id>' | 'receipt:<발급 기록 id>'
create table if not exists public.donor_identities (
  id text primary key,
  resident_id text not null default '',
  updated_at timestamptz not null default now()
);

-- 주일 오전 출석: (날짜, 성도) 1행 — id = 'YYYY-MM-DD|memberId'
create table if not exists public.sunday_attendance (
  id text primary key,
  att_date date not null,
  member_id text not null,
  updated_at timestamptz not null default now()
);
create index if not exists sunday_attendance_date_idx on public.sunday_attendance (att_date);
create index if not exists sunday_attendance_member_idx on public.sunday_attendance (member_id);

-- 목장 리더 → 담임목사 한 줄 보고 (결석 사유 · 기도제목)
create table if not exists public.leader_reports (
  id text primary key,
  group_id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists leader_reports_group_idx on public.leader_reports (group_id);

-- 재정 변경 감사 로그 (추가·조회 전용)
create table if not exists public.finance_audit_logs (
  id text primary key,
  logged_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  actor_name text,
  actor_role text,
  area text not null check (area in ('income', 'expense', 'month_lock', 'account', 'receipt')),
  action text not null,
  target_month text,
  data jsonb not null default '{}'::jsonb
);
-- 기존 DB 재실행 시에도 영수증(receipt) 영역 허용
alter table public.finance_audit_logs
  drop constraint if exists finance_audit_logs_area_check;
alter table public.finance_audit_logs
  add constraint finance_audit_logs_area_check
  check (area in ('income', 'expense', 'month_lock', 'account', 'receipt'));
create index if not exists finance_audit_logs_logged_at_idx
  on public.finance_audit_logs (logged_at desc);
create index if not exists finance_audit_logs_area_idx
  on public.finance_audit_logs (area, logged_at desc);
create index if not exists finance_audit_logs_month_idx
  on public.finance_audit_logs (target_month);

-- updated_at 자동 갱신 트리거
do $$
declare
  t text;
begin
  foreach t in array array[
    'cell_groups', 'group_snapshots', 'ministry_teams', 'members', 'pastoral_notes', 'member_identities',
    'visitations', 'programs', 'sunday_attendance', 'afternoon_sessions',
    'leader_reports', 'external_donors', 'offerings', 'deleted_offerings',
    'expenses', 'deleted_expenses', 'recurring_expense_templates',
    'receipt_issuances', 'church_meta', 'finance_month_locks', 'donor_identities'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', 'touch_' || t, t);
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.touch_updated_at()',
      'touch_' || t, t);
  end loop;
end;
$$;
-- =====================================================================
-- 3. 보조 함수
-- =====================================================================
-- 열람 전용 공개 스위치 (교회 설정 > 교회 정보)
create or replace function public.viewer_pastoral_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (data ->> 'viewerPastoralAccess')::boolean
       from public.church_meta where id = 'settings'),
    false
  );
$$;

-- 목회 노트·심방 열람 가능 여부
create or replace function public.can_view_pastoral()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_has_role('pastor')
      or (public.app_has_role('viewer') and public.viewer_pastoral_access());
$$;

-- 목장 리더 본인 목장 소속 성도인지
create or replace function public.is_leader_member(p_member_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_has_role('leader')
     and exists (
       select 1 from public.members m
       where m.id = p_member_id
         and (
           m.cell_group_id = public.app_leader_group()
           -- 소속 목장이 지정된 장결자 (목장 카드 맨 아래 표시)
           or (m.status = '장결자'
               and m.data ->> 'previousGroupId' = public.app_leader_group())
         )
     );
$$;

-- 소그룹 리더의 담당 성도 id 목록 — is_leader_member 와 같은 조건을 쿼리당 한 번에 계산
create or replace function public.app_leader_member_ids()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case
           when public.app_has_role('leader') then coalesce(
             (select array_agg(m.id)
                from public.members m
               where m.cell_group_id = public.app_leader_group()
                  or (m.status = '장결자'
                      and m.data ->> 'previousGroupId' = public.app_leader_group())),
             '{}'::text[])
           else '{}'::text[]
         end;
$$;
revoke execute on function public.app_leader_member_ids() from public, anon;
grant execute on function public.app_leader_member_ids() to authenticated;
-- =====================================================================
-- 4. 행 단위 접근 정책 (RLS)
--    권한 함수를 (select …) 로 감싸 쿼리당 한 번만 계산합니다(자료가 많아도 빠르게).
-- =====================================================================
-- 4-1. 테이블별 기본 정책 (읽기 역할 / 쓰기 역할)
create or replace function public._apply_role_policies(
  p_table text,
  p_read text[],
  p_write text[]
)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_select', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_insert', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_update', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_delete', p_table);
  execute format(
    'create policy %I on public.%I for select to authenticated using ((select public.app_has_any_role(%L::text[])))',
    p_table || '_select', p_table, p_read);
  execute format(
    'create policy %I on public.%I for insert to authenticated with check ((select public.app_has_any_role(%L::text[])))',
    p_table || '_insert', p_table, p_write);
  execute format(
    'create policy %I on public.%I for update to authenticated using ((select public.app_has_any_role(%L::text[]))) with check ((select public.app_has_any_role(%L::text[])))',
    p_table || '_update', p_table, p_write, p_write);
  execute format(
    'create policy %I on public.%I for delete to authenticated using ((select public.app_has_any_role(%L::text[])))',
    p_table || '_delete', p_table, p_write);
end;
$$;
revoke execute on function public._apply_role_policies(text, text[], text[]) from public, anon, authenticated;

do $$
declare
  rec record;
begin
  for rec in
    select * from (values
      ('group_snapshots',             array['pastor','viewer'],           array['pastor']),
      ('ministry_teams',              array['pastor','viewer'],           array['pastor']),
      ('members',                     array['pastor','viewer'],           array['pastor']),
      ('programs',                    array['pastor','viewer'],           array['pastor']),
      ('afternoon_sessions',          array['pastor','viewer'],           array['pastor']),
      ('external_donors',             array['pastor','viewer','finance'], array['pastor','finance']),
      ('offerings',                   array['pastor','viewer','finance'], array['pastor','finance']),
      ('deleted_offerings',           array['pastor','viewer','finance'], array['pastor','finance']),
      ('expenses',                    array['pastor','viewer','finance'], array['pastor','finance']),
      ('deleted_expenses',            array['pastor','viewer','finance'], array['pastor','finance']),
      ('recurring_expense_templates', array['pastor','viewer','finance'], array['pastor','finance']),
      ('receipt_issuances',           array['pastor','viewer','finance'], array['pastor','finance']),
      ('church_meta',                 array['pastor','viewer','finance'], array['pastor','finance']),
      ('finance_month_locks',         array['pastor','viewer','finance'], array['pastor']),
      ('cell_groups',                 array['pastor','viewer','finance'], array['pastor']),
      ('pastoral_notes',              array['pastor'],                    array['pastor']),
      ('visitations',                 array['pastor'],                    array['pastor']),
      ('member_identities',           array['pastor'],                    array['pastor']),
      ('donor_identities',            array['pastor','finance'],          array['pastor','finance']),
      ('sunday_attendance',           array['pastor','viewer'],           array['pastor']),
      ('leader_reports',              array['pastor'],                    array['pastor'])
    ) as t(tbl, rd, wr)
  loop
    if to_regclass('public.' || rec.tbl) is not null then
      perform public._apply_role_policies(rec.tbl, rec.rd, rec.wr);
    else
      raise notice '테이블 %이(가) 없어 건너뜁니다 (해당 SQL 패치 미실행).', rec.tbl;
    end if;
  end loop;
end;
$$;

alter table public.profiles enable row level security;
alter table public.finance_audit_logs enable row level security;

-- 4-2. 개별 정책
-- 목장: 목장 리더는 본인 목장 1행만 조회
drop policy if exists cell_groups_select_leader on public.cell_groups;
create policy cell_groups_select_leader on public.cell_groups
  for select to authenticated
  using ((select public.app_has_role('leader')) and id = (select public.app_leader_group()));

-- 목회 노트 · 심방: 담임목사 + (공개 스위치 ON 일 때) 열람 전용
drop policy if exists pastoral_notes_select on public.pastoral_notes;
create policy pastoral_notes_select on public.pastoral_notes
  for select to authenticated using ((select public.can_view_pastoral()));
drop policy if exists visitations_select on public.visitations;
create policy visitations_select on public.visitations
  for select to authenticated using ((select public.can_view_pastoral()));

-- 주일 출석: 목장 리더는 본인 목장 성도(+ 소속 장결자)만 읽기·쓰기
--   ※ `= any ((select …))` 는 Postgres 가 서브쿼리(행 집합) 비교로 해석해 text = text[] 오류가 나므로
--     `::text[]` 로 배열 값임을 명시 (스칼라 서브쿼리 → 쿼리당 1번 계산은 그대로)
drop policy if exists sunday_attendance_leader_select on public.sunday_attendance;
create policy sunday_attendance_leader_select on public.sunday_attendance
  for select to authenticated
  using (member_id = any ((select public.app_leader_member_ids())::text[]));
drop policy if exists sunday_attendance_leader_insert on public.sunday_attendance;
create policy sunday_attendance_leader_insert on public.sunday_attendance
  for insert to authenticated
  with check (member_id = any ((select public.app_leader_member_ids())::text[]));
drop policy if exists sunday_attendance_leader_update on public.sunday_attendance;
create policy sunday_attendance_leader_update on public.sunday_attendance
  for update to authenticated
  using (member_id = any ((select public.app_leader_member_ids())::text[]))
  with check (member_id = any ((select public.app_leader_member_ids())::text[]));
drop policy if exists sunday_attendance_leader_delete on public.sunday_attendance;
create policy sunday_attendance_leader_delete on public.sunday_attendance
  for delete to authenticated
  using (member_id = any ((select public.app_leader_member_ids())::text[]));

-- 목장 리더 보고
drop policy if exists leader_reports_select on public.leader_reports;
create policy leader_reports_select on public.leader_reports
  for select to authenticated
  using (
    (select public.can_view_pastoral())
    or ((select public.app_has_role('leader')) and group_id = (select public.app_leader_group()))
  );
drop policy if exists leader_reports_leader_insert on public.leader_reports;
create policy leader_reports_leader_insert on public.leader_reports
  for insert to authenticated
  with check ((select public.app_has_role('leader')) and group_id = (select public.app_leader_group()));
drop policy if exists leader_reports_leader_update on public.leader_reports;
create policy leader_reports_leader_update on public.leader_reports
  for update to authenticated
  using ((select public.app_has_role('leader')) and group_id = (select public.app_leader_group()))
  with check ((select public.app_has_role('leader')) and group_id = (select public.app_leader_group()));
drop policy if exists leader_reports_leader_delete on public.leader_reports;
create policy leader_reports_leader_delete on public.leader_reports
  for delete to authenticated
  using ((select public.app_has_role('leader')) and group_id = (select public.app_leader_group()));

-- 프로필: 본인 행 + 담임목사는 전체
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.app_has_role('pastor')));
drop policy if exists profiles_update_pastor on public.profiles;
create policy profiles_update_pastor on public.profiles
  for update to authenticated
  using ((select public.app_has_role('pastor')))
  with check ((select public.app_has_role('pastor')));
drop policy if exists profiles_delete_pastor on public.profiles;
create policy profiles_delete_pastor on public.profiles
  for delete to authenticated
  using ((select public.app_has_role('pastor')) and id <> (select auth.uid()));

-- 재정 감사 로그: 추가·조회 전용 (수정·삭제는 기존 트리거가 거부)
drop policy if exists finance_audit_logs_select on public.finance_audit_logs;
create policy finance_audit_logs_select on public.finance_audit_logs
  for select to authenticated
  using ((select public.app_has_any_role(array['pastor', 'viewer', 'finance'])));
drop policy if exists finance_audit_logs_insert on public.finance_audit_logs;
create policy finance_audit_logs_insert on public.finance_audit_logs
  for insert to authenticated
  with check ((select public.app_has_any_role(array['pastor', 'finance'])));
-- =====================================================================
-- 5. 보호 장치 (트리거)
-- =====================================================================
-- 5-1. 재정 담당자는 교회 설정을 저장할 수 있지만 `열람 전용 공개 스위치`는 담임목사만 변경
create or replace function public.guard_church_meta_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id = 'settings'
     and not public.app_has_role('pastor')
     and (new.data -> 'viewerPastoralAccess')
         is distinct from (case when tg_op = 'UPDATE' then old.data -> 'viewerPastoralAccess' else 'false'::jsonb end)
  then
    raise exception '열람 전용 공개 설정은 담임목사만 변경할 수 있습니다.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_church_meta_settings on public.church_meta;
create trigger guard_church_meta_settings
  before insert or update on public.church_meta
  for each row execute function public.guard_church_meta_settings();

-- 5-2. 프로필 권한 변경 보호 (등록 / 변경 / 삭제)
create or replace function public.guard_profiles_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- 담임목사 보호 판정은 한 번에 하나씩 (두 담임목사가 서로 동시에 강등하는 경쟁 방지)
  perform pg_advisory_xact_lock(hashtext('church-admin:last-pastor-guard'));

  if tg_op = 'INSERT' then
    if new.role = 'pastor' and exists (select 1 from public.profiles) then
      raise exception '신규 프로필은 담임목사(최고 권한)로 생성할 수 없습니다. 승인 대기로 가입한 뒤 담임목사가 권한을 지정해야 합니다.'
        using errcode = '42501';
    end if;
    -- 신규 계정은 어떤 경우에도 승인 대기 · 겸직 없음 · 담당 목장 없음 (최초 담임목사 부트스트랩만 예외)
    if new.role is distinct from 'pastor' then
      new.role := 'pending';
    end if;
    new.extra_roles := '{}';
    new.leader_group_id := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- 겸직 정리: 중복·기본 역할과 같은 값 제거 (허용 외 값은 그대로 두어 CHECK 제약이 거부)
    new.extra_roles := array(
      select distinct r
        from unnest(coalesce(new.extra_roles, '{}'::text[])) as r
       where r is distinct from new.role
       order by r
    );
    -- 승인 대기·담임목사는 겸직 없음 (담임목사는 이미 전체 권한)
    if new.role in ('pending', 'pastor') then
      new.extra_roles := '{}';
    end if;
    -- 목장 리더(기본·겸직)가 아니면 담당 목장 비움
    if not (new.role = 'leader' or 'leader' = any (new.extra_roles)) then
      new.leader_group_id := null;
    end if;

    -- 담임목사 아닌 로그인 사용자가 누구든(자기 자신 포함) 권한·겸직·담당 목장을 바꾸려 하면 거부 (RLS 2중 방어)
    if (new.role is distinct from old.role
        or new.extra_roles is distinct from coalesce(old.extra_roles, '{}'::text[])
        or new.leader_group_id is distinct from old.leader_group_id)
       and v_uid is not null
       and coalesce((select p.role from public.profiles p where p.id = v_uid), 'pending') <> 'pastor' then
      raise exception '권한 변경은 담임목사만 할 수 있습니다.' using errcode = '42501';
    end if;

    if old.role = 'pastor' and new.role is distinct from 'pastor' then
      if v_uid is not null and old.id = v_uid then
        raise exception '본인 계정의 담임목사 권한은 해제할 수 없습니다. 다른 담임목사 계정에서 변경해 주세요.'
          using errcode = '42501';
      end if;
      if not exists (
        select 1 from public.profiles p where p.role = 'pastor' and p.id <> old.id
      ) then
        raise exception '마지막 남은 담임목사 계정은 다른 권한으로 바꿀 수 없습니다.'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  -- DELETE (auth.users 삭제에 따른 연쇄 삭제 포함)
  if old.role = 'pastor' then
    if v_uid is not null and old.id = v_uid then
      raise exception '본인 담임목사 계정은 삭제할 수 없습니다.' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.profiles p where p.role = 'pastor' and p.id <> old.id
    ) then
      raise exception '마지막 남은 담임목사 계정은 삭제할 수 없습니다.' using errcode = '42501';
    end if;
  end if;
  return old;
end;
$$;

drop trigger if exists guard_profiles_role on public.profiles;
create trigger guard_profiles_role
  before insert or update or delete on public.profiles
  for each row execute function public.guard_profiles_role();

-- 5-3. 잠긴 월(YYYY-MM)의 헌금·지출 INSERT / UPDATE / DELETE 거부 (담임목사 포함 모든 권한)
create or replace function public.guard_finance_month_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old text := '';
  v_new text := '';
begin
  -- 내용이 같은 재저장(일괄 업로드 등)은 통과
  if tg_op = 'UPDATE' and new.data = old.data then
    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    v_old := left(coalesce(old.data ->> 'date', ''), 7);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := left(coalesce(new.data ->> 'date', ''), 7);
  end if;

  if (v_old <> '' and exists (select 1 from public.finance_month_locks l where l.id = v_old))
     or (v_new <> '' and exists (select 1 from public.finance_month_locks l where l.id = v_new)) then
    raise exception '결재 완료(확인 잠금)된 월의 재정 내역은 수정할 수 없습니다. 수정이 필요하면 담임목사 잠금 해제 후 진행해 주세요. (%)',
      case when v_new <> '' and exists (select 1 from public.finance_month_locks l where l.id = v_new)
           then v_new else v_old end
      using errcode = 'P0001';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_finance_month_lock on public.offerings;
create trigger guard_finance_month_lock
  before insert or update or delete on public.offerings
  for each row execute function public.guard_finance_month_lock();

drop trigger if exists guard_finance_month_lock on public.expenses;
create trigger guard_finance_month_lock
  before insert or update or delete on public.expenses
  for each row execute function public.guard_finance_month_lock();

-- 5-4. 재정 변경 감사 로그: 작업자·시각은 서버가 직접 기록 (클라이언트 값 위조 불가)
create or replace function public.stamp_finance_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_role text;
begin
  new.logged_at := now();
  if v_uid is not null then
    select p.email,
           coalesce(nullif(p.display_name, ''), split_part(coalesce(p.email, ''), '@', 1)),
           p.role || case
             when p.role <> 'pending' and cardinality(coalesce(p.extra_roles, '{}'::text[])) > 0
               then '+' || array_to_string(p.extra_roles, '+')
             else ''
           end
      into v_email, v_name, v_role
      from public.profiles p
     where p.id = v_uid;
    new.actor_id := v_uid;
    new.actor_email := v_email;
    new.actor_name := coalesce(nullif(v_name, ''), new.actor_name);
    new.actor_role := coalesce(v_role, 'pending');
  else
    new.actor_id := null;
    new.actor_role := coalesce(new.actor_role, 'system');
  end if;
  return new;
end;
$$;

drop trigger if exists stamp_finance_audit_log on public.finance_audit_logs;
create trigger stamp_finance_audit_log
  before insert on public.finance_audit_logs
  for each row execute function public.stamp_finance_audit_log();

-- 수정·삭제·전체 비우기 원천 차단 (대시보드·서비스 키 포함)
create or replace function public.block_finance_audit_log_change()
returns trigger
language plpgsql
as $$
begin
  raise exception '재정 변경 감사 로그는 추가·조회만 가능하며 수정·삭제할 수 없습니다.'
    using errcode = '42501';
end;
$$;

drop trigger if exists block_finance_audit_log_change on public.finance_audit_logs;
create trigger block_finance_audit_log_change
  before update or delete on public.finance_audit_logs
  for each row execute function public.block_finance_audit_log_change();

drop trigger if exists block_finance_audit_log_truncate on public.finance_audit_logs;
create trigger block_finance_audit_log_truncate
  before truncate on public.finance_audit_logs
  for each statement execute function public.block_finance_audit_log_change();
-- =====================================================================
-- 6. 회원가입 처리 — 첫 가입자 1명 = 담임목사, 그 다음부터 = 승인 대기
-- =====================================================================
-- 가입 화면에서 입력한 이름(실명)을 display_name 에 저장합니다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := 'pending';
  v_name text;
begin
  -- 동시 가입 경쟁 방지
  perform pg_advisory_xact_lock(hashtext('church-admin:profiles-bootstrap'));
  if not exists (select 1 from public.profiles) then
    v_role := 'pastor';
  end if;

  v_name := left(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    ''
  ), 60);

  insert into public.profiles (id, email, display_name, role, extra_roles, leader_group_id)
  values (new.id, new.email, v_name, v_role, '{}', null)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 이 파일을 실행하기 전에 이미 가입한 사람이 있으면 프로필을 채워 줍니다.
--   · 프로필이 한 건도 없을 때만 동작합니다. (가장 먼저 가입한 1명 = 담임목사, 나머지 = 승인 대기)
--   · 이미 운영 중인 교회에서 다시 실행하면 아무것도 바꾸지 않습니다.
do $$
declare
  u record;
  v_first boolean := true;
begin
  perform pg_advisory_xact_lock(hashtext('church-admin:profiles-bootstrap'));
  if exists (select 1 from public.profiles) then
    return;
  end if;
  for u in
    select id, email, raw_user_meta_data from auth.users order by created_at, id
  loop
    insert into public.profiles (id, email, display_name, role)
    values (
      u.id,
      u.email,
      left(coalesce(
        nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
        ''
      ), 60),
      case when v_first then 'pastor' else 'pending' end
    )
    on conflict (id) do nothing;
    v_first := false;
  end loop;
end;
$$;

-- =====================================================================
-- 7. 최소 정보 조회 함수 (RPC) — 성도 원본을 볼 수 없는 권한용
-- =====================================================================
-- 재정 담당자: 헌금 입력 이름 자동완성 + 기부금 영수증 발급용 최소 정보
create or replace function public.finance_member_directory()
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', m.id,
    'name', m.name,
    'gender', m.data -> 'gender',
    'phone', '',
    'role', m.data -> 'role',
    'isRetired', m.data -> 'isRetired',
    'registeredDate', m.data -> 'registeredDate',
    'status', m.status,
    'cellGroupId', coalesce(m.cell_group_id, ''),
    'ministryTeamIds', '[]'::jsonb,
    'household', m.data -> 'household',
    'email', m.data -> 'email',
    'address', m.data -> 'address',
    'residentId', nullif(mi.resident_id, ''),
    'familyLinks', coalesce(m.data -> 'familyLinks', '[]'::jsonb),
    'manualTrainings', '[]'::jsonb,
    'deceasedDate', m.data -> 'deceasedDate'
  ))
  from public.members m
  left join public.member_identities mi on mi.id = m.id
  where public.app_has_any_role(array['pastor', 'finance'])
  order by m.name;
$$;

-- 목장 리더: 본인 목장 출석 성도의 이름·연락처·생일·직분만
create or replace function public.leader_roster()
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', m.id,
    'name', m.name,
    'gender', m.data -> 'gender',
    'phone', coalesce(m.data -> 'phone', '""'::jsonb),
    'role', m.data -> 'role',
    'isRetired', m.data -> 'isRetired',
    'registeredDate', m.data -> 'registeredDate',
    'status', m.status,
    'cellGroupId', coalesce(m.cell_group_id, ''),
    'ministryTeamIds', '[]'::jsonb,
    'birthDate', m.data -> 'birthDate',
    'birthCalendar', m.data -> 'birthCalendar',
    'household', m.data -> 'household',
    'previousGroupId', case when m.status = '장결자' then m.data -> 'previousGroupId' end,
    'familyLinks', '[]'::jsonb,
    'manualTrainings', '[]'::jsonb
  ))
  from public.members m
  where public.app_has_role('leader')
    and (
      (m.cell_group_id = public.app_leader_group() and m.status = '출석')
      -- 소속 장결자 (리더 화면 목원 목록 맨 아래 · 출석률 분모 제외)
      or (m.status = '장결자'
          and m.data ->> 'previousGroupId' = public.app_leader_group())
    )
  order by m.name;
$$;

-- 목장 리더 화면 상단용 교회 공개 정보 (고유번호·주소·직인·계좌·재정 항목 제외)
create or replace function public.church_public_info()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.app_has_any_role(array['pastor', 'viewer', 'finance', 'leader']) then
      coalesce(
        (select data
            - 'registrationNumber' - 'representativeName' - 'address'
            - 'sealImageDataUrl' - 'sealFileName' - 'supportingDocuments'
            - 'bankAccounts' - 'offeringCategories' - 'expenseCategories'
            - 'previousYearOfferingBudgets' - 'previousYearExpenseBudgets'
           from public.church_meta where id = 'settings'),
        '{}'::jsonb
      )
    else '{}'::jsonb
  end;
$$;
-- =====================================================================
-- 8. 접근 권한 (GRANT) · 실시간 알림
-- =====================================================================
-- 로그인하지 않은 방문자(anon)는 모두 차단, 로그인 사용자는 위 RLS 정책 범위 안에서만 허용
grant usage on schema public to authenticated;
do $$
declare
  t text;
begin
  foreach t in array array[
    'cell_groups', 'group_snapshots', 'ministry_teams', 'members',
    'pastoral_notes', 'member_identities', 'visitations', 'programs',
    'sunday_attendance', 'afternoon_sessions', 'leader_reports', 'external_donors',
    'donor_identities', 'offerings', 'deleted_offerings', 'expenses',
    'deleted_expenses', 'recurring_expense_templates', 'receipt_issuances', 'church_meta',
    'finance_month_locks', 'profiles'
  ]
  loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- 감사 로그는 추가·조회만 허용
revoke all on public.finance_audit_logs from anon, authenticated;
grant select, insert on public.finance_audit_logs to authenticated;

-- 함수 실행 권한: 로그인 사용자만
do $$
declare
  f text;
begin
  foreach f in array array[
    'app_role()', 'app_roles()', 'app_has_role(text)', 'app_has_any_role(text[])',
    'app_leader_group()', 'app_leader_member_ids()', 'is_leader_member(text)',
    'viewer_pastoral_access()', 'can_view_pastoral()',
    'finance_member_directory()', 'leader_roster()', 'church_public_info()'
  ]
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- 다른 기기의 변경을 실시간으로 받기 (RLS 범위 안의 변경만 전달됨)
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'cell_groups', 'group_snapshots', 'ministry_teams', 'members',
    'pastoral_notes', 'member_identities', 'visitations', 'programs',
    'sunday_attendance', 'afternoon_sessions', 'leader_reports', 'external_donors',
    'donor_identities', 'offerings', 'deleted_offerings', 'expenses',
    'deleted_expenses', 'recurring_expense_templates', 'receipt_issuances', 'church_meta',
    'finance_month_locks', 'profiles'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- =====================================================================
-- 9. 확장팩 연결 안내 — 모바일 요람 앱 (yoram_addon.sql)
-- =====================================================================
-- 이 파일은 교적·재정 앱의 기본 구조만 만듭니다. 요람 앱 확장팩은 이 파일을 고치지 말고,
-- install.sql 실행이 끝난 뒤 별도 파일(yoram_addon.sql)을 한 번 더 실행하는 방식으로 연결합니다.
--
-- 확장팩이 사용할 수 있는 연결 지점
--   · 성도 기본 정보      : public.members (id, name, cell_group_id, status, data)
--   · 요람 공개 스위치     : members.data 의 yoramVisible · yoramPhotoVisible · yoramPhoneVisible · yoramAddressVisible
--                           (값이 없으면 공개, false 이면 비공개)
--   · 소그룹 · 교회 이름   : public.cell_groups, public.church_meta (id = 'settings')
--   · 권한 판정 함수       : public.app_roles(), public.app_has_role(text), public.app_has_any_role(text[])
--
-- 확장팩 작성 원칙
--   · 새 테이블·함수 이름은 yoram_ 으로 시작하고, 위 1~8장의 정책은 바꾸지 않습니다.
--   · 요람에는 공개로 허용된 항목만 돌려주는 전용 함수(security definer)를 사용하고,
--     members · member_identities · pastoral_notes 원본을 일반 성도에게 직접 열지 않습니다.

commit;

-- =====================================================================
-- 설치 확인 — 아래 결과에 "설치 완료" 가 보이면 정상입니다.
-- =====================================================================
select
  case
    when t.cnt = 23 and p.without_rls = 0 and g.ok then '설치 완료'
    else '확인 필요 — 이 파일 전체를 다시 실행해 주세요'
  end as "결과",
  t.cnt as "테이블 수(23개)",
  p.without_rls as "보안 정책이 꺼진 테이블(0개)",
  (select count(*) from public.profiles) as "가입한 사용자 수"
from
  (select count(*) as cnt from pg_tables
    where schemaname = 'public'
      and tablename = any (array['cell_groups', 'group_snapshots', 'ministry_teams', 'members', 'pastoral_notes', 'member_identities', 'visitations', 'programs', 'sunday_attendance', 'afternoon_sessions', 'leader_reports', 'external_donors', 'donor_identities', 'offerings', 'deleted_offerings', 'expenses', 'deleted_expenses', 'recurring_expense_templates', 'receipt_issuances', 'church_meta', 'finance_month_locks', 'profiles', 'finance_audit_logs'])) t,
  (select count(*) as without_rls from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and not c.relrowsecurity
      and c.relname = any (array['cell_groups', 'group_snapshots', 'ministry_teams', 'members', 'pastoral_notes', 'member_identities', 'visitations', 'programs', 'sunday_attendance', 'afternoon_sessions', 'leader_reports', 'external_donors', 'donor_identities', 'offerings', 'deleted_offerings', 'expenses', 'deleted_expenses', 'recurring_expense_templates', 'receipt_issuances', 'church_meta', 'finance_month_locks', 'profiles', 'finance_audit_logs'])) p,
  (select exists (select 1 from pg_trigger where tgname = 'on_auth_user_created') as ok) g;
