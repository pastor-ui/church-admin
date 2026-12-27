-- =====================================================================
-- 반석위 (BanseokWi) — 모바일 요람 앱 확장팩 (yoram_addon.sql)
-- =====================================================================
-- 사용법
--   1) 먼저 기본 설치 파일(supabase/install.sql)이 실행되어 있어야 합니다.
--   2) Supabase 대시보드 왼쪽 메뉴에서 [SQL Editor] 를 엽니다.
--   3) 이 파일 전체를 복사해 붙여 넣고 [Run] 을 한 번 누릅니다.
--   4) 아래 결과에 "요람 확장팩 설치 완료" 가 보이면 끝입니다.
--   · 여러 번 실행해도 안전합니다. 기존 교적·재정 자료와 install.sql 구조는 건드리지 않습니다.
--   · 중간에 오류가 나면 전체가 취소되므로 반쯤 설치된 상태가 남지 않습니다.
--
-- 보안 원칙
--   · public.members, public.member_identities, public.pastoral_notes,
--     public.visitations, 재정 테이블 원본은 일반 성도(anon)에게 절대 열지 않습니다.
--   · 성도용 요람 앱은 오직 이 파일의 공개 뷰(yoram_public_settings)·공개 테이블
--     (yoram_cards, yoram_bulletins) 및 보안 검증 RPC(security definer)로만 접근합니다.
--   · 보관함 성도(소천·이명/휴적·미정착), 요람 비공개 성도, 주민등록번호, 목회노트,
--     비출석 외부 가족(externalFamily)은 어떤 RPC에서도 반환하지 않습니다.
--   · 장결자와 해외·기타 성도도 요람을 함께 쓰지만, 교적 상태 자체는 어떤 RPC에서도 반환하지 않습니다.
-- =====================================================================

begin;

-- 랜덤 세션 토큰 생성용 확장 (Supabase 기본 설치 확장)
create extension if not exists pgcrypto;

-- =====================================================================
-- 1. 신규 테이블 9종
-- =====================================================================

-- 1-1. 요람 앱 설정 (단일 행: id = 1)
create table if not exists public.yoram_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  notice_banner_enabled boolean not null default false,
  notice_banner_text text not null default '',
  youtube_layout text not null default 'auto'
    check (youtube_layout in ('row', 'grid2', 'auto')),
  youtube_channels jsonb not null default '[]'::jsonb,
  bulletin_source text not null default 'google_drive'
    check (bulletin_source in ('google_drive', 'direct_upload')),
  bulletin_drive_folder_id text not null default '',
  bulletin_drive_api_key text not null default '',
  -- 2면 펼침 주보 좌/우 분할 호환 플래그
  -- 상세 설정(splitMode · coverSheet · templateOverlay{enabled,page1ImageUrl,page2ImageUrl,page1Adjust,page2Adjust})은
  -- 공개 테이블 yoram_cards('bulletin').link_url JSON 메타에 병행 저장해 무중단 호환
  bulletin_split_spread boolean not null default false,
  bulletin_keep_weeks integer not null default 5
    check (bulletin_keep_weeks between 1 and 52),
  bible_reading_url_template text not null default 'https://prs.app/ko/bible/{book}.{chap}.nkrv',
  bible_audio_url text not null default 'https://prs.app/ko/bible/{book}.{chap}.nkrv',
  bible_plan_enabled boolean not null default true,
  bible_plan_year integer not null default 2027,
  homepage_url text not null default '',
  offering_bank_name text not null default '',
  offering_account_number text not null default '',
  offering_account_holder text not null default '',
  offering_note text not null default '',
  updated_at timestamptz not null default now()
);

-- 기본 설정 1행 생성 (이미 있으면 유지)
insert into public.yoram_settings (id)
values (1)
on conflict (id) do nothing;

-- 1-2. 레고형 메인 카드박스 엔진
create table if not exists public.yoram_cards (
  id uuid primary key default gen_random_uuid(),
  card_key text not null unique,
  title text not null,
  subtitle text not null default '',
  icon text not null default 'sparkles',
  section text not null default 'primary'
    check (section in ('hero', 'primary', 'media', 'secondary', 'footer')),
  visibility text not null default 'member'
    check (visibility in ('public', 'member', 'leader')),
  link_url text not null default '',
  enabled boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists yoram_cards_sort_idx
  on public.yoram_cards (sort_order asc, card_key asc);

-- 기본 카드 10종 시드 (범용 문구만 포함 · 이미 있으면 건드리지 않음)
insert into public.yoram_cards (card_key, title, subtitle, icon, section, visibility, link_url, enabled, sort_order)
values
  ('verse_card',  '올 한해의 말씀',     '올해의 표어와 말씀 묵상',       'book-open',       'hero',      'public', '', true, 10),
  ('directory',   '교인 요람',          '성도 연락처와 소속 확인',       'users',           'primary',   'member', '', true, 20),
  ('bible_check', '성경읽기 체크',      '매일 말씀 읽기와 1독 진도',     'book-check',      'primary',   'member', '', true, 30),
  ('youtube',     '유튜브 채널',        '예배 실황과 설교 다시보기',     'youtube',         'media',     'public', '', true, 40),
  ('bulletin',    '이번주 주보',        '주일 예배 순서와 교회 소식',    'file-text',       'media',     'public', '{"splitMode":"single","coverSheet":1,"templateOverlay":{"enabled":false,"page1ImageUrl":"","page2ImageUrl":"","page1Adjust":{"x":0,"y":0,"scaleX":100,"scaleY":100},"page2Adjust":{"x":0,"y":0,"scaleX":100,"scaleY":100}}}', true, 50),
  ('prayer',      '실시간 기도요청',    '목사님과 리더에게 기도 부탁',   'heart-handshake', 'secondary', 'member', '', true, 60),
  ('birthdays',   '이번 달 생일 성도',  '함께 축하하고 축복해요',        'cake',            'secondary', 'member', '', true, 70),
  ('group_care',  '목장 돌봄·출석체크', '리더 전용 출석·돌봄 관리',      'clipboard-check', 'secondary', 'leader', '', true, 80),
  ('homepage',    '홈페이지',           '교회 공식 홈페이지 바로가기',   'globe',           'footer',    'public', '', true, 90),
  ('offering',    '헌금 계좌',          '온라인 헌금 계좌 안내',         'landmark',        'footer',    'public', '', true, 100)
on conflict (card_key) do nothing;

-- 1-3. 직접 업로드 모드용 주보 메타데이터
create table if not exists public.yoram_bulletins (
  id uuid primary key default gen_random_uuid(),
  bulletin_date date not null,
  title text not null default '',
  page_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists yoram_bulletins_date_idx
  on public.yoram_bulletins (bulletin_date desc, created_at desc);

-- 1-4. 교인 간편 인증 세션 (members.id = text)
--   ※ 요람을 쓸 때마다 그날부터 다시 1년으로 이어집니다(_yoram_resolve_session).
create table if not exists public.yoram_sessions (
  token text primary key,
  member_id text not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 year'),
  last_used_at timestamptz not null default now()
);
create index if not exists yoram_sessions_member_idx on public.yoram_sessions (member_id);
create index if not exists yoram_sessions_expires_idx on public.yoram_sessions (expires_at);
-- 90일이던 때 만든 표와 이미 인증한 휴대폰도 마지막으로 쓴 날부터 1년으로 맞춤
alter table public.yoram_sessions
  alter column expires_at set default (now() + interval '1 year');
update public.yoram_sessions
   set expires_at = last_used_at + interval '1 year'
 where expires_at > now()
   and expires_at < last_used_at + interval '1 year';

-- 1-5. 개인별 66권 1,189장 성경읽기 기록 (해마다 따로 저장 · 지난해 기록은 그대로 남음)
create table if not exists public.yoram_bible_progress (
  member_id text not null references public.members (id) on delete cascade,
  plan_year integer not null,
  chapter_key text not null,
  checked_at timestamptz not null default now(),
  primary key (member_id, plan_year, chapter_key)
);
-- 연도 칸이 없던 때 만든 표는 칸을 더하고, 이미 읽은 장은 그때 화면에 보이던 해의 기록으로 둠
--   ※ 연도 칸이 없을 때 한 번만 실행되며, 기록을 지우지 않습니다.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'yoram_bible_progress'
       and column_name = 'plan_year'
  ) then
    alter table public.yoram_bible_progress add column plan_year integer;
    update public.yoram_bible_progress
       set plan_year = greatest(
             (select bible_plan_year from public.yoram_settings where id = 1),
             extract(year from checked_at at time zone 'Asia/Seoul')::integer
           );
    alter table public.yoram_bible_progress
      alter column plan_year set not null,
      drop constraint yoram_bible_progress_pkey,
      add constraint yoram_bible_progress_pkey primary key (member_id, plan_year, chapter_key);
  end if;
end;
$$;

-- 1-6. 실시간 기도요청
create table if not exists public.yoram_prayer_requests (
  id uuid primary key default gen_random_uuid(),
  member_id text not null references public.members (id) on delete cascade,
  member_name text not null default '',
  group_id text,
  target text not null default 'pastor_only'
    check (target in ('pastor_only', 'pastor_and_leader')),
  content text not null,
  is_read_by_pastor boolean not null default false,
  is_read_by_leader boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists yoram_prayer_requests_created_idx
  on public.yoram_prayer_requests (created_at desc);
create index if not exists yoram_prayer_requests_group_idx
  on public.yoram_prayer_requests (group_id, created_at desc);

-- 1-7. 성도 본인 연락처·사진 수정요청
create table if not exists public.yoram_profile_requests (
  id uuid primary key default gen_random_uuid(),
  member_id text not null references public.members (id) on delete cascade,
  member_name text not null default '',
  requested_phone text,
  requested_photo_url text,
  note text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists yoram_profile_requests_status_idx
  on public.yoram_profile_requests (status, created_at desc);

-- 1-8. 교인 인증 실패 기록 (생년월일을 계속 바꿔 넣어 맞히는 시도를 막는 용도)
--   · 휴대폰 번호는 그대로 남기지 않고 해시로만 보관하며, 하루가 지난 기록은 자동으로 지웁니다.
create table if not exists public.yoram_auth_attempts (
  id bigint generated always as identity primary key,
  phone_hash text not null,
  failed_at timestamptz not null default now()
);
create index if not exists yoram_auth_attempts_phone_idx
  on public.yoram_auth_attempts (phone_hash, failed_at desc);
create index if not exists yoram_auth_attempts_failed_at_idx
  on public.yoram_auth_attempts (failed_at);

-- 1-9. 교회 암호 (처음 인증할 때 이름 · 휴대폰 번호 · 생년월일과 함께 적는 말)
--   · 줄이 없으면 암호를 묻지 않습니다. 이미 인증을 마친 휴대폰에는 다시 묻지 않습니다.
--   · 예배나 단체 대화방에서 함께 알리는 말이라 담임목사가 다시 볼 수 있게 그대로 보관하되,
--     직접 접근은 모두 막고 담임목사 전용 함수로만 읽고 바꿉니다.
create table if not exists public.yoram_church_password (
  id integer primary key default 1 check (id = 1),
  password text not null,
  updated_at timestamptz not null default now()
);

-- updated_at 자동 갱신 트리거 (install.sql 의 public.touch_updated_at 재사용)
drop trigger if exists touch_yoram_settings on public.yoram_settings;
create trigger touch_yoram_settings
  before update on public.yoram_settings
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_yoram_cards on public.yoram_cards;
create trigger touch_yoram_cards
  before update on public.yoram_cards
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- 2. 공개 설정 뷰 (bulletin_drive_api_key 제외 · security_invoker)
-- =====================================================================
-- 요람 첫 화면에 보일 교회 이름 (교회 설정의 이름 한 가지만 공개)
create or replace function public.yoram_church_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(btrim(data ->> 'shortName'), '')
    from public.church_meta
   where id = 'settings';
$$;
revoke execute on function public.yoram_church_name() from public;
grant execute on function public.yoram_church_name() to anon, authenticated;

-- 처음 인증할 때 교회 암호를 묻는지 (암호 자체는 내보내지 않음)
create or replace function public.yoram_password_required()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.yoram_church_password where id = 1);
$$;
revoke execute on function public.yoram_password_required() from public;
grant execute on function public.yoram_password_required() to anon, authenticated;

create or replace view public.yoram_public_settings
with (security_invoker = true)
as
select
  id,
  enabled,
  notice_banner_enabled,
  notice_banner_text,
  youtube_layout,
  youtube_channels,
  bulletin_source,
  bulletin_drive_folder_id,
  bulletin_split_spread,
  bulletin_keep_weeks,
  bible_reading_url_template,
  bible_audio_url,
  bible_plan_enabled,
  bible_plan_year,
  homepage_url,
  offering_bank_name,
  offering_account_number,
  offering_account_holder,
  offering_note,
  updated_at,
  public.yoram_church_name() as church_name,
  public.yoram_password_required() as church_password_required
from public.yoram_settings;

-- =====================================================================
-- 3. 주보 이미지 Storage 버킷 (yoram-bulletins)
--    공개 읽기 · 담임목사(pastor)만 업로드·수정·삭제
-- =====================================================================
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'yoram-bulletins',
      'yoram-bulletins',
      true,
      10485760,
      array['image/jpeg', 'image/png', 'image/webp']::text[]
    )
    on conflict (id) do update
      set public = true,
          file_size_limit = 10485760,
          allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[];
  end if;
end;
$$;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists yoram_bulletins_storage_select on storage.objects';
    execute 'create policy yoram_bulletins_storage_select on storage.objects
      for select to anon, authenticated
      using (bucket_id = ''yoram-bulletins'')';

    execute 'drop policy if exists yoram_bulletins_storage_insert on storage.objects';
    execute 'create policy yoram_bulletins_storage_insert on storage.objects
      for insert to authenticated
      with check (bucket_id = ''yoram-bulletins'' and (select public.app_has_role(''pastor'')))';

    execute 'drop policy if exists yoram_bulletins_storage_update on storage.objects';
    execute 'create policy yoram_bulletins_storage_update on storage.objects
      for update to authenticated
      using (bucket_id = ''yoram-bulletins'' and (select public.app_has_role(''pastor'')))
      with check (bucket_id = ''yoram-bulletins'' and (select public.app_has_role(''pastor'')))';

    execute 'drop policy if exists yoram_bulletins_storage_delete on storage.objects';
    execute 'create policy yoram_bulletins_storage_delete on storage.objects
      for delete to authenticated
      using (bucket_id = ''yoram-bulletins'' and (select public.app_has_role(''pastor'')))';
  end if;
end;
$$;

-- =====================================================================
-- 4. 행 단위 접근 정책 (RLS) 및 보호 트리거
-- =====================================================================
alter table public.yoram_settings enable row level security;
alter table public.yoram_cards enable row level security;
alter table public.yoram_bulletins enable row level security;
alter table public.yoram_sessions enable row level security;
alter table public.yoram_bible_progress enable row level security;
alter table public.yoram_prayer_requests enable row level security;
alter table public.yoram_profile_requests enable row level security;
alter table public.yoram_auth_attempts enable row level security;
alter table public.yoram_church_password enable row level security;

-- 4-1. yoram_settings:
--   · anon 은 아래 GRANT 단계에서 bulletin_drive_api_key 컬럼을 제외한 SELECT 만 부여
--   · 담임목사(pastor)는 전체 읽기·수정
drop policy if exists yoram_settings_select_anon on public.yoram_settings;
create policy yoram_settings_select_anon on public.yoram_settings
  for select to anon using (true);

drop policy if exists yoram_settings_select_pastor on public.yoram_settings;
create policy yoram_settings_select_pastor on public.yoram_settings
  for select to authenticated
  using ((select public.app_has_role('pastor')));

drop policy if exists yoram_settings_insert_pastor on public.yoram_settings;
create policy yoram_settings_insert_pastor on public.yoram_settings
  for insert to authenticated
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_settings_update_pastor on public.yoram_settings;
create policy yoram_settings_update_pastor on public.yoram_settings
  for update to authenticated
  using ((select public.app_has_role('pastor')))
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_settings_delete_pastor on public.yoram_settings;
create policy yoram_settings_delete_pastor on public.yoram_settings
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- 4-2. yoram_cards: 공개 조회 허용 · 담임목사 전체 관리
drop policy if exists yoram_cards_select_public on public.yoram_cards;
create policy yoram_cards_select_public on public.yoram_cards
  for select to anon, authenticated using (true);

drop policy if exists yoram_cards_insert_pastor on public.yoram_cards;
create policy yoram_cards_insert_pastor on public.yoram_cards
  for insert to authenticated
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_cards_update_pastor on public.yoram_cards;
create policy yoram_cards_update_pastor on public.yoram_cards
  for update to authenticated
  using ((select public.app_has_role('pastor')))
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_cards_delete_pastor on public.yoram_cards;
create policy yoram_cards_delete_pastor on public.yoram_cards
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- 4-3. yoram_bulletins: 공개 조회 허용 · 담임목사 전체 관리
drop policy if exists yoram_bulletins_select_public on public.yoram_bulletins;
create policy yoram_bulletins_select_public on public.yoram_bulletins
  for select to anon, authenticated using (true);

drop policy if exists yoram_bulletins_insert_pastor on public.yoram_bulletins;
create policy yoram_bulletins_insert_pastor on public.yoram_bulletins
  for insert to authenticated
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_bulletins_update_pastor on public.yoram_bulletins;
create policy yoram_bulletins_update_pastor on public.yoram_bulletins
  for update to authenticated
  using ((select public.app_has_role('pastor')))
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_bulletins_delete_pastor on public.yoram_bulletins;
create policy yoram_bulletins_delete_pastor on public.yoram_bulletins
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- 4-4. yoram_sessions · yoram_auth_attempts · yoram_church_password: 일반 사용자 전면 차단 (정책 없음 + REVOKE ALL, SECURITY DEFINER RPC 전용)

-- 4-5. yoram_bible_progress: 담임목사 조회·정리만 허용, 교인은 RPC 전용
drop policy if exists yoram_bible_progress_select_pastor on public.yoram_bible_progress;
create policy yoram_bible_progress_select_pastor on public.yoram_bible_progress
  for select to authenticated
  using ((select public.app_has_role('pastor')));

drop policy if exists yoram_bible_progress_delete_pastor on public.yoram_bible_progress;
create policy yoram_bible_progress_delete_pastor on public.yoram_bible_progress
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- 4-6. yoram_prayer_requests:
--   · 담임목사: 전체 조회·읽음 처리·삭제
--   · 목장 리더: target = 'pastor_and_leader' 이면서 본인 담당 소그룹(group_id)만 조회·읽음 처리
--   · pastor_only 요청은 리더에게 원천 차단
drop policy if exists yoram_prayer_requests_select on public.yoram_prayer_requests;
create policy yoram_prayer_requests_select on public.yoram_prayer_requests
  for select to authenticated
  using (
    (select public.app_has_role('pastor'))
    or (
      (select public.app_has_role('leader'))
      and target = 'pastor_and_leader'
      and group_id is not null
      and group_id = (select public.app_leader_group())
    )
  );

drop policy if exists yoram_prayer_requests_update on public.yoram_prayer_requests;
create policy yoram_prayer_requests_update on public.yoram_prayer_requests
  for update to authenticated
  using (
    (select public.app_has_role('pastor'))
    or (
      (select public.app_has_role('leader'))
      and target = 'pastor_and_leader'
      and group_id is not null
      and group_id = (select public.app_leader_group())
    )
  )
  with check (
    (select public.app_has_role('pastor'))
    or (
      (select public.app_has_role('leader'))
      and target = 'pastor_and_leader'
      and group_id is not null
      and group_id = (select public.app_leader_group())
    )
  );

drop policy if exists yoram_prayer_requests_delete_pastor on public.yoram_prayer_requests;
create policy yoram_prayer_requests_delete_pastor on public.yoram_prayer_requests
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- 리더는 is_read_by_leader 외의 컬럼(내용·대상·목사 읽음 여부 등)을 변경할 수 없음
create or replace function public.guard_yoram_prayer_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.app_has_role('pastor') then
    if new.member_id is distinct from old.member_id
       or new.member_name is distinct from old.member_name
       or new.group_id is distinct from old.group_id
       or new.target is distinct from old.target
       or new.content is distinct from old.content
       or new.is_read_by_pastor is distinct from old.is_read_by_pastor
       or new.created_at is distinct from old.created_at
    then
      raise exception '기도요청의 확인 여부만 변경할 수 있습니다.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_yoram_prayer_update on public.yoram_prayer_requests;
create trigger guard_yoram_prayer_update
  before update on public.yoram_prayer_requests
  for each row execute function public.guard_yoram_prayer_update();

-- 4-7. yoram_profile_requests: 담임목사 전체 관리
drop policy if exists yoram_profile_requests_select_pastor on public.yoram_profile_requests;
create policy yoram_profile_requests_select_pastor on public.yoram_profile_requests
  for select to authenticated
  using ((select public.app_has_role('pastor')));

drop policy if exists yoram_profile_requests_update_pastor on public.yoram_profile_requests;
create policy yoram_profile_requests_update_pastor on public.yoram_profile_requests
  for update to authenticated
  using ((select public.app_has_role('pastor')))
  with check ((select public.app_has_role('pastor')));

drop policy if exists yoram_profile_requests_delete_pastor on public.yoram_profile_requests;
create policy yoram_profile_requests_delete_pastor on public.yoram_profile_requests
  for delete to authenticated
  using ((select public.app_has_role('pastor')));

-- =====================================================================
-- 5. 교인 인증 & 보안 RPC 함수 (SECURITY DEFINER)
-- =====================================================================

-- 내부 전용: 요람 명단에 나오고 요람에 로그인할 수 있는 성도인지
--   (출석 · 새가족 · 장결자 · 해외·기타 중 요람 공개. 보관함 성도는 제외)
create or replace function public._yoram_is_member(p_status text, p_data jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_status in ('출석', '새가족', '장결자', '해외·기타')
     and coalesce((p_data ->> 'yoramVisible')::boolean, true);
$$;
revoke execute on function public._yoram_is_member(text, jsonb) from public, anon, authenticated;

-- 내부 전용: 요람에 표시할 목장
--   장결자와 해외·기타는 cell_group_id 가 비어 있고 previousGroupId 에 소속 목장이 남아 있습니다.
create or replace function public._yoram_group_id(
  p_status text,
  p_cell_group_id text,
  p_data jsonb
)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
    nullif(btrim(p_cell_group_id), ''),
    case
      when p_status in ('장결자', '해외·기타')
        then nullif(btrim(p_data ->> 'previousGroupId'), '')
    end
  );
$$;
revoke execute on function public._yoram_group_id(text, text, jsonb) from public, anon, authenticated;

-- 내부 전용: 요람에 보여 줄 사진 (사진 비공개이거나 사진이 없으면 null)
create or replace function public._yoram_photo(p_data jsonb)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce((p_data ->> 'yoramPhotoVisible')::boolean, true)
      then nullif(p_data ->> 'photoDataUrl', '')
  end;
$$;
revoke execute on function public._yoram_photo(jsonb) from public, anon, authenticated;

-- 내부 전용: 세션 토큰 검증 (활성 요람 + 유효 만료일 + 요람을 쓸 수 있는 성도인지 확인)
create or replace function public._yoram_resolve_session(p_token text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_enabled boolean;
begin
  if p_token is null or length(btrim(p_token)) < 16 then
    return null;
  end if;

  select coalesce((select enabled from public.yoram_settings where id = 1), true)
    into v_enabled;
  if not v_enabled then
    return null;
  end if;

  select s.member_id
    into v_member_id
    from public.yoram_sessions s
    join public.members m on m.id = s.member_id
   where s.token = btrim(p_token)
     and s.expires_at > now()
     and public._yoram_is_member(m.status, m.data)
   limit 1;

  if v_member_id is not null then
    update public.yoram_sessions
       set last_used_at = now(),
           expires_at = now() + interval '1 year'
     where token = btrim(p_token);
  end if;

  return v_member_id;
end;
$$;
revoke execute on function public._yoram_resolve_session(text) from public, anon, authenticated;

-- 내부 전용: 교회 암호를 견줄 때 쓰는 모양
--   띄어쓰기 · 문장 부호 · 대소문자 · 전각과 반각 차이는 없는 것으로 봅니다(휴대폰 자판이 저절로 넣는 경우가 많음).
create or replace function public._yoram_password_key(p_password text)
returns text
language sql
immutable
set search_path = public
as $$
  select lower(regexp_replace(
    normalize(coalesce(p_password, ''), NFKC),
    '[\s.,!?~''"`‘’“”·ㆍ_\-\u200b-\u200d\u2060\ufeff]', '', 'g'
  ));
$$;
revoke execute on function public._yoram_password_key(text) from public, anon, authenticated;

-- 5-1. 교인 간편 인증 (이름 + 휴대폰 번호 + 생년월일 6자리 YYMMDD + 교회 암호)
--   ※ 교회 암호는 담임목사가 정해 둔 교회에서만 묻습니다.
--   ※ 같은 휴대폰 번호로 15분에 5번, 하루에 15번 틀리면 잠시 막습니다. 틀린 암호도 함께 셉니다.
--     이미 인증을 마친 휴대폰의 로그인은 풀리지 않습니다.
create or replace function public._yoram_verify_member(
  p_name text,
  p_phone text,
  p_birth6 text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_enabled boolean;
  v_name text := regexp_replace(coalesce(p_name, ''), '\s+', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_birth6 text := regexp_replace(coalesce(p_birth6, ''), '[^0-9]', '', 'g');
  v_fail constant jsonb := jsonb_build_object(
    'ok', false,
    'message', '등록된 교인 정보와 일치하지 않습니다. 교회 사무실에 문의해 주세요.'
  );
  v_password_key text;
  v_phone_hash constant text := encode(sha256(convert_to(v_phone, 'UTF8')), 'hex');
  v_recent_fails integer;
  v_daily_fails integer;
  v_member record;
  v_token text;
begin
  select coalesce((select enabled from public.yoram_settings where id = 1), true)
    into v_enabled;
  if not v_enabled then
    return jsonb_build_object(
      'ok', false,
      'message', '현재 모바일 요람 서비스가 일시 중지되어 있습니다.'
    );
  end if;

  if v_name = '' or length(v_phone) < 8 or length(v_birth6) <> 6 then
    return v_fail;
  end if;

  select public._yoram_password_key(password)
    into v_password_key
    from public.yoram_church_password
   where id = 1;

  -- 암호를 적지 않았으면 교인 정보가 맞는지는 알려 주지 않고, 틀린 횟수로도 세지 않습니다.
  if v_password_key is not null and public._yoram_password_key(p_password) = '' then
    return jsonb_build_object(
      'ok', false,
      'password_required', true,
      'message', '교회 암호가 필요합니다. 요람을 완전히 닫았다가 다시 열어 주세요. 그래도 암호 칸이 없으면 교회 사무실에 알려 주세요.'
    );
  end if;

  -- 같은 번호로 동시에 여러 번 보내 횟수 제한을 피하지 못하도록 한 번에 하나씩 처리
  perform pg_advisory_xact_lock(hashtextextended('yoram_auth:' || v_phone_hash, 0));

  -- 하루 지난 기록 정리. 교인 조회보다 먼저 두어, 읽기 전용으로 호출하면 결과를 알 수 없이 여기서 멈춥니다.
  delete from public.yoram_auth_attempts where failed_at <= now() - interval '1 day';

  select
    count(*) filter (where failed_at > now() - interval '15 minutes'),
    count(*)
  into v_recent_fails, v_daily_fails
  from public.yoram_auth_attempts
  where phone_hash = v_phone_hash;

  if v_daily_fails >= 15 then
    return jsonb_build_object(
      'ok', false,
      'message', '오늘은 인증 시도 횟수를 모두 사용했습니다. 내일 다시 시도하시거나 교회 사무실에 문의해 주세요.'
    );
  end if;
  if v_recent_fails >= 5 then
    return jsonb_build_object(
      'ok', false,
      'message', '입력하신 정보가 여러 번 맞지 않아 잠시 멈췄습니다. 15분 뒤에 다시 시도하시거나 교회 사무실에 문의해 주세요.'
    );
  end if;

  select
    m.id,
    m.name,
    coalesce(m.data ->> 'role', '') as member_position,
    coalesce(cg.id, '') as group_id,
    coalesce(cg.data ->> 'name', '') as group_name
  into v_member
  from public.members m
  left join public.cell_groups cg
    on cg.id = public._yoram_group_id(m.status, m.cell_group_id, m.data)
  where public._yoram_is_member(m.status, m.data)
    and regexp_replace(coalesce(m.name, ''), '\s+', '', 'g') = v_name
    and regexp_replace(coalesce(m.data ->> 'phone', ''), '[^0-9]', '', 'g') = v_phone
    and coalesce(m.data ->> 'birthDate', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and right(replace(m.data ->> 'birthDate', '-', ''), 6) = v_birth6
  limit 1;

  if not found then
    insert into public.yoram_auth_attempts (phone_hash) values (v_phone_hash);
    return v_fail;
  end if;

  -- 교인 정보가 맞는 분에게만 암호가 틀렸다고 알려 줍니다.
  -- 교인 정보까지 틀렸을 때 암호가 맞는지 알려 주면, 아무 번호로나 암호를 맞혀 볼 수 있습니다.
  if v_password_key is not null
     and public._yoram_password_key(p_password) <> v_password_key
  then
    insert into public.yoram_auth_attempts (phone_hash) values (v_phone_hash);
    return jsonb_build_object(
      'ok', false,
      'password_required', true,
      'message', '교회 암호가 맞지 않습니다. 교회에서 알려 드린 암호를 다시 확인해 주세요.'
    );
  end if;

  delete from public.yoram_auth_attempts where phone_hash = v_phone_hash;

  -- 만료된 오래된 세션 정리
  delete from public.yoram_sessions where expires_at <= now();

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.yoram_sessions (token, member_id, created_at, expires_at, last_used_at)
  values (v_token, v_member.id, now(), now() + interval '1 year', now());

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'member', jsonb_build_object(
      'id', v_member.id,
      'name', v_member.name,
      'position', v_member.member_position,
      'group_id', v_member.group_id,
      'group_name', v_member.group_name
    )
  );
end;
$$;

revoke execute on function public._yoram_verify_member(text, text, text, text)
  from public, anon, authenticated;

-- 암호 없이 부르는 인증 (암호를 정하지 않은 교회와 예전 요람 앱)
create or replace function public.yoram_verify_member(
  p_name text,
  p_phone text,
  p_birth6 text
)
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select public._yoram_verify_member(p_name, p_phone, p_birth6, null);
$$;

-- 교회 암호와 함께 부르는 인증
create or replace function public.yoram_verify_member_with_password(
  p_name text,
  p_phone text,
  p_birth6 text,
  p_password text
)
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select public._yoram_verify_member(p_name, p_phone, p_birth6, p_password);
$$;

-- 5-1a. 교회 암호 보기 (담임목사 전용 · 정하지 않았으면 빈 글자)
create or replace function public.yoram_get_church_password()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 교회 암호를 볼 수 있습니다.' using errcode = '42501';
  end if;

  return coalesce((select password from public.yoram_church_password where id = 1), '');
end;
$$;
revoke execute on function public.yoram_get_church_password() from public, anon;
grant execute on function public.yoram_get_church_password() to authenticated;

-- 5-1b. 교회 암호 정하기 · 바꾸기 · 없애기 (담임목사 전용 · 빈 글자를 보내면 없앰)
--   이미 인증을 마친 휴대폰은 그대로 쓸 수 있습니다. 저장한 암호를 돌려줍니다.
create or replace function public.yoram_set_church_password(p_password text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_password text := btrim(coalesce(p_password, ''));
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 교회 암호를 바꿀 수 있습니다.' using errcode = '42501';
  end if;

  if v_password = '' then
    delete from public.yoram_church_password where id = 1;
    return '';
  end if;

  if length(public._yoram_password_key(v_password)) not between 4 and 20 then
    raise exception '띄어쓰기와 문장 부호를 빼고 4자에서 20자 사이로 정해 주세요.' using errcode = '22023';
  end if;

  insert into public.yoram_church_password (id, password, updated_at)
  values (1, v_password, now())
  on conflict (id) do update
    set password = excluded.password,
        updated_at = excluded.updated_at;
  return v_password;
end;
$$;
revoke execute on function public.yoram_set_church_password(text) from public, anon;
grant execute on function public.yoram_set_church_password(text) to authenticated;

-- 5-2. 세션 유효성 확인 및 기본 프로필 반환
create or replace function public.yoram_validate_session(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_member record;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return jsonb_build_object('ok', false);
  end if;

  select
    m.id,
    m.name,
    coalesce(m.data ->> 'role', '') as member_position,
    coalesce(cg.id, '') as group_id,
    coalesce(cg.data ->> 'name', '') as group_name
  into v_member
  from public.members m
  left join public.cell_groups cg
    on cg.id = public._yoram_group_id(m.status, m.cell_group_id, m.data)
  where m.id = v_member_id;

  if not found then
    return jsonb_build_object('ok', false);
  end if;

  return jsonb_build_object(
    'ok', true,
    'member', jsonb_build_object(
      'id', v_member.id,
      'name', v_member.name,
      'position', v_member.member_position,
      'group_id', v_member.group_id,
      'group_name', v_member.group_name
    )
  );
end;
$$;

-- 5-2a. 요람에 인증한 성도 목록 (담임목사 전용 · 토큰은 내보내지 않음)
create or replace function public.yoram_list_sessions()
returns table (
  member_id text,
  created_at timestamptz,
  last_used_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 요람 인증 목록을 볼 수 있습니다.' using errcode = '42501';
  end if;

  return query
  select s.member_id, s.created_at, s.last_used_at
    from public.yoram_sessions s
   where s.expires_at > now()
   order by s.last_used_at desc;
end;
$$;
revoke execute on function public.yoram_list_sessions() from public, anon;
grant execute on function public.yoram_list_sessions() to authenticated;

-- 5-2b. 한 성도가 인증한 휴대폰을 모두 끊기 (휴대폰 분실 등 · 담임목사 전용)
--   끊은 휴대폰 수를 돌려줍니다. 다시 인증하면 바로 쓸 수 있습니다.
create or replace function public.yoram_cut_member_sessions(p_member_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 요람 인증을 끊을 수 있습니다.' using errcode = '42501';
  end if;

  with cut as (
    delete from public.yoram_sessions
     where member_id = p_member_id
    returning expires_at
  )
  select count(*) filter (where expires_at > now()) into v_count from cut;

  return v_count;
end;
$$;
revoke execute on function public.yoram_cut_member_sessions(text) from public, anon;
grant execute on function public.yoram_cut_member_sessions(text) to authenticated;

-- 5-2c. 요람 명단에 적는 직분 이름 — 교적 앱에서 은퇴로 표시한 성도만 '은퇴장로' · '은퇴집사'처럼 바뀜
--   ※ 성도 자료의 직분(role)은 바꾸지 않습니다. 같은 규칙이 교적 앱 src/modules/members/roles.ts 의 formatMemberRole() 에도 있습니다.
--   ※ 본인에게 인사할 때 쓰는 직분(5-1 · 5-2)은 '장로'처럼 원래 직분 그대로입니다.
create or replace function public._yoram_position(p_data jsonb)
returns text
language sql
immutable
as $$
  select case
    when p_data -> 'isRetired' = 'true'::jsonb
      and btrim(coalesce(p_data ->> 'role', '')) not in ('', '사모', '성도', '청년', '학생', '어린이', '새가족')
      and p_data ->> 'role' !~ '은퇴|원로|명예|공로'
      then '은퇴' || regexp_replace(btrim(p_data ->> 'role'), '^(시무|안수|서리|담임)\s*(?=\S)', '')
    else coalesce(p_data ->> 'role', '')
  end;
$$;
revoke execute on function public._yoram_position(jsonb) from public, anon, authenticated;

-- 5-3. 교인 요람 목록 조회 (유효 세션 전용 · 안전한 요람 필드만 반환)
--   ※ 주민번호·주소·목회노트·심방·재정·보관함·교적 상태·비출석 외부가족(externalFamily) 원천 제외
--   ※ 전화번호 비공개(yoramPhoneVisible = false) 성도는 번호를 빈 값으로 돌려줍니다. 본인 인증은 그 번호로 그대로 됩니다.
--   ※ 사진까지 모두 담겨 있어 용량이 큽니다. 요람 앱은 5-3a · 5-3b 를 쓰고, 이 함수는 아직 새 버전으로 바뀌지 않은 요람 앱을 위해 남겨 둡니다.
create or replace function public.yoram_get_directory(p_token text)
returns table (
  id text,
  name text,
  "position" text,
  group_id text,
  group_name text,
  team_names text[],
  phone text,
  photo_url text,
  household_name text,
  family_member_ids text[],
  birth_mmdd text
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_member_id text;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return;
  end if;

  return query
  with visible_members as (
    select
      m.id,
      m.name,
      m.data,
      public._yoram_group_id(m.status, m.cell_group_id, m.data) as group_id
    from public.members m
    where public._yoram_is_member(m.status, m.data)
  )
  select
    vm.id,
    vm.name,
    public._yoram_position(vm.data) as "position",
    coalesce(vm.group_id, '') as group_id,
    coalesce(cg.data ->> 'name', '') as group_name,
    coalesce(
      (
        select array_agg(mt.data ->> 'name' order by mt.data ->> 'name')
          from jsonb_array_elements_text(
            case
              when jsonb_typeof(vm.data -> 'ministryTeamIds') = 'array'
                then vm.data -> 'ministryTeamIds'
              else '[]'::jsonb
            end
          ) as t(tid)
          join public.ministry_teams mt on mt.id = t.tid
         where nullif(btrim(mt.data ->> 'name'), '') is not null
      ),
      '{}'::text[]
    ) as team_names,
    case
      when coalesce((vm.data ->> 'yoramPhoneVisible')::boolean, true) = true
        then coalesce(vm.data ->> 'phone', '')
      else ''
    end as phone,
    public._yoram_photo(vm.data) as photo_url,
    coalesce(vm.data ->> 'household', '') as household_name,
    coalesce(
      (
        select array_agg(distinct (f.fl ->> 'memberId'))
          from jsonb_array_elements(
            case
              when jsonb_typeof(vm.data -> 'familyLinks') = 'array'
                then vm.data -> 'familyLinks'
              else '[]'::jsonb
            end
          ) as f(fl)
          join visible_members fm on fm.id = (f.fl ->> 'memberId')
      ),
      '{}'::text[]
    ) as family_member_ids,
    case
      when coalesce(vm.data ->> 'birthDate', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        then substring(vm.data ->> 'birthDate' from 6 for 5)
      else null
    end as birth_mmdd
  from visible_members vm
  left join public.cell_groups cg on cg.id = vm.group_id
  order by vm.name asc;
end;
$$;

-- 5-3a. 사진을 뺀 교인 요람 목록 (사진이 있는지만 has_photo 로 알려 줌)
create or replace function public.yoram_get_directory_list(p_token text)
returns table (
  id text,
  name text,
  "position" text,
  group_id text,
  group_name text,
  team_names text[],
  phone text,
  has_photo boolean,
  household_name text,
  family_member_ids text[],
  birth_mmdd text
)
language sql
security definer
set search_path = public, extensions
as $$
  select
    d.id,
    d.name,
    d."position",
    d.group_id,
    d.group_name,
    d.team_names,
    d.phone,
    d.photo_url is not null,
    d.household_name,
    d.family_member_ids,
    d.birth_mmdd
  from public.yoram_get_directory(p_token) d
  order by d.name asc;
$$;

-- 5-3b. 교인 사진 (유효 세션 전용 · 화면에 보이는 성도의 사진만 골라 받기)
create or replace function public.yoram_get_photos(p_token text, p_ids text[])
returns table (
  id text,
  photo_url text
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if public._yoram_resolve_session(p_token) is null then
    return;
  end if;

  return query
  select m.id, public._yoram_photo(m.data)
    from public.members m
   where m.id = any (p_ids)
     and public._yoram_is_member(m.status, m.data)
     and public._yoram_photo(m.data) is not null;
end;
$$;

-- 5-4. 이번 달 생일 교인 조회 (유효 세션 전용 · 출생 연도 미노출 · 일순 정렬)
create or replace function public.yoram_get_birthdays(p_token text, p_month integer)
returns table (
  id text,
  name text,
  "position" text,
  group_name text,
  birth_day integer
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_member_id text;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null or p_month is null or p_month < 1 or p_month > 12 then
    return;
  end if;

  return query
  select
    m.id,
    m.name,
    public._yoram_position(m.data) as "position",
    coalesce(cg.data ->> 'name', '') as group_name,
    cast(substring(m.data ->> 'birthDate' from 9 for 2) as integer) as birth_day
  from public.members m
  left join public.cell_groups cg
    on cg.id = public._yoram_group_id(m.status, m.cell_group_id, m.data)
  where public._yoram_is_member(m.status, m.data)
    and coalesce(m.data ->> 'birthCalendar', '양력') <> '음력'
    and coalesce(m.data ->> 'birthDate', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and cast(substring(m.data ->> 'birthDate' from 6 for 2) as integer) = p_month
  order by cast(substring(m.data ->> 'birthDate' from 9 for 2) as integer) asc, m.name asc;
end;
$$;

-- 5-4b. 음력 생일 성도 목록 (음력 월 · 일)
--   ※ 올해 양력 며칠인지는 해마다 달라지므로 요람 앱이 휴대폰에서 계산합니다.
create or replace function public.yoram_get_lunar_birthdays(p_token text)
returns table (
  id text,
  name text,
  "position" text,
  group_name text,
  birth_month integer,
  birth_day integer
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_member_id text;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return;
  end if;

  return query
  select
    m.id,
    m.name,
    public._yoram_position(m.data) as "position",
    coalesce(cg.data ->> 'name', '') as group_name,
    cast(substring(m.data ->> 'birthDate' from 6 for 2) as integer) as birth_month,
    cast(substring(m.data ->> 'birthDate' from 9 for 2) as integer) as birth_day
  from public.members m
  left join public.cell_groups cg
    on cg.id = public._yoram_group_id(m.status, m.cell_group_id, m.data)
  where public._yoram_is_member(m.status, m.data)
    and m.data ->> 'birthCalendar' = '음력'
    and coalesce(m.data ->> 'birthDate', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  order by m.name asc;
end;
$$;

-- 5-5. 개인별 성경읽기 기록 조회 (한 해의 기록만)
--   ※ 요람 앱이 화면에 보이는 해(p_year)를 함께 보냅니다. 연도를 보내지 않는 예전 앱은 지금 읽는 해로 봅니다.
--   지금 읽는 해: 교적 앱에서 정한 시작 연도가 되기 전에는 시작 연도, 그 뒤로는 올해
create or replace function public._yoram_bible_year()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    (select bible_plan_year from public.yoram_settings where id = 1),
    extract(year from now() at time zone 'Asia/Seoul')::integer
  );
$$;
revoke execute on function public._yoram_bible_year() from public, anon, authenticated;

drop function if exists public.yoram_get_bible_progress(text);
create or replace function public.yoram_get_bible_progress(
  p_token text,
  p_year integer default null
)
returns table (
  chapter_key text,
  checked_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_member_id text;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return;
  end if;

  return query
  select bp.chapter_key, bp.checked_at
    from public.yoram_bible_progress bp
   where bp.member_id = v_member_id
     and bp.plan_year = coalesce(p_year, public._yoram_bible_year())
   order by bp.chapter_key asc;
end;
$$;

-- 5-6. 개인별 성경읽기 장 단위 다중 토글 (오늘 읽기 3~4장 일괄 체크 지원)
drop function if exists public.yoram_toggle_bible_chapters(text, text[], boolean);
create or replace function public.yoram_toggle_bible_chapters(
  p_token text,
  p_chapter_keys text[],
  p_checked boolean,
  p_year integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_year integer := coalesce(p_year, public._yoram_bible_year());
  v_keys text[];
  v_total integer;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return jsonb_build_object('ok', false, 'message', '인증 세션이 만료되었습니다.');
  end if;

  -- 해가 바뀌는 때와 해외에 있는 성도를 위해 한 해 차이까지 받음
  if abs(v_year - public._yoram_bible_year()) > 1 then
    return jsonb_build_object('ok', false, 'message', '휴대폰의 날짜가 맞는지 확인해 주세요.');
  end if;

  v_keys := array(
    select distinct btrim(u.k)
      from unnest(coalesce(p_chapter_keys, '{}'::text[])) as u(k)
     where btrim(u.k) <> '' and length(btrim(u.k)) <= 20
     limit 200
  );

  if cardinality(v_keys) > 0 then
    if coalesce(p_checked, true) then
      insert into public.yoram_bible_progress (member_id, plan_year, chapter_key, checked_at)
      select v_member_id, v_year, u.k, now()
        from unnest(v_keys) as u(k)
      on conflict (member_id, plan_year, chapter_key) do nothing;
    else
      delete from public.yoram_bible_progress
       where member_id = v_member_id
         and plan_year = v_year
         and chapter_key = any (v_keys);
    end if;
  end if;

  select count(*)::integer into v_total
    from public.yoram_bible_progress
   where member_id = v_member_id
     and plan_year = v_year;

  return jsonb_build_object('ok', true, 'total_checked', v_total);
end;
$$;

-- 5-6b. 한 해에 읽은 장 수 (구약 929장 · 신약 260장)와 마지막으로 체크한 때, 체크한 성도만
create or replace function public._yoram_bible_counts(p_year integer)
returns table (
  member_id text,
  ot_count integer,
  nt_count integer,
  ot_last_at timestamptz,
  nt_last_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with read_chapters as (
    select
      bp.member_id,
      bp.checked_at,
      case
        when split_part(bp.chapter_key, '-', 1) = any (array[
        'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH',
        '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK',
        'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'
        ]) then 'OT'
        when split_part(bp.chapter_key, '-', 1) = any (array[
        'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH',
        '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD',
        'REV'
        ]) then 'NT'
      end as testament
    from public.yoram_bible_progress bp
   where bp.plan_year = p_year
  )
  select
    rc.member_id,
    (count(*) filter (where rc.testament = 'OT'))::integer,
    (count(*) filter (where rc.testament = 'NT'))::integer,
    max(rc.checked_at) filter (where rc.testament = 'OT'),
    max(rc.checked_at) filter (where rc.testament = 'NT')
  from read_chapters rc
 where rc.testament is not null
 group by rc.member_id;
$$;
revoke execute on function public._yoram_bible_counts(integer) from public, anon, authenticated;

-- 그 가운데 구약이나 신약을 다 읽은 성도와 마지막 장을 읽은 때 (다 읽지 않았으면 빈 값)
create or replace function public._yoram_bible_finishers(p_year integer)
returns table (
  member_id text,
  ot_done_at timestamptz,
  nt_done_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.member_id,
    case when c.ot_count >= 929 then c.ot_last_at end,
    case when c.nt_count >= 260 then c.nt_last_at end
  from public._yoram_bible_counts(p_year) c
 where c.ot_count >= 929 or c.nt_count >= 260;
$$;
revoke execute on function public._yoram_bible_finishers(integer) from public, anon, authenticated;

-- 5-6c. 완독 인증서에 적을 담임목사 이름과 직인 (유효 세션 전용)
--   ※ 그 범위(OT 구약 · NT 신약 · ALL 전체)를 다 읽은 본인에게만 내어 줍니다.
--   ※ 직인은 교적 앱의 요람 앱 관리에서 "휴대폰 인증서에도 직인 넣기"를 켠 교회만 내보냅니다(기본은 꺼짐).
create or replace function public.yoram_get_certificate(
  p_token text,
  p_year integer,
  p_scope text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_done record;
  v_church jsonb;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return jsonb_build_object('ok', false, 'message', '인증 세션이 만료되었습니다.');
  end if;

  select f.ot_done_at, f.nt_done_at into v_done
    from public._yoram_bible_finishers(p_year) f
   where f.member_id = v_member_id;

  if not coalesce(
    case p_scope
      when 'OT' then v_done.ot_done_at is not null
      when 'NT' then v_done.nt_done_at is not null
      when 'ALL' then v_done.ot_done_at is not null and v_done.nt_done_at is not null
    end,
    false
  ) then
    return jsonb_build_object('ok', false, 'message', '읽은 기록을 아직 확인하지 못했습니다. 잠시 후 다시 눌러 주세요.');
  end if;

  select data into v_church from public.church_meta where id = 'settings';

  return jsonb_build_object(
    'ok', true,
    'pastor_name', coalesce(v_church ->> 'representativeName', ''),
    'pastor_title', coalesce(v_church ->> 'representativeTitle', ''),
    'seal', case
      when v_church -> 'certificateSealOnPhone' = 'true'::jsonb
        then v_church ->> 'sealImageDataUrl'
    end
  );
end;
$$;

-- 5-6d. 한 해에 다 읽은 성도 명단 (담임목사 전용 · 교적 앱에서 인증서를 인쇄할 때)
create or replace function public.yoram_list_bible_finishers(p_year integer)
returns table (
  member_id text,
  ot_done_at timestamptz,
  nt_done_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 완독 명단을 볼 수 있습니다.' using errcode = '42501';
  end if;

  return query select * from public._yoram_bible_finishers(p_year);
end;
$$;
revoke execute on function public.yoram_list_bible_finishers(integer) from public, anon;
grant execute on function public.yoram_list_bible_finishers(integer) to authenticated;

-- 5-6e. 한 해의 성도별 읽기 현황 (담임목사 전용)
--   ※ 성도가 고른 읽기 범위(전체 · 구약 · 신약)는 그 휴대폰에만 있어, 구약과 신약을 나누어 셉니다.
create or replace function public.yoram_list_bible_progress(p_year integer)
returns table (
  member_id text,
  ot_count integer,
  nt_count integer,
  last_checked_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not coalesce(public.app_has_role('pastor'), false) then
    raise exception '담임목사만 성경읽기 현황을 볼 수 있습니다.' using errcode = '42501';
  end if;

  return query
  select c.member_id, c.ot_count, c.nt_count, greatest(c.ot_last_at, c.nt_last_at)
    from public._yoram_bible_counts(p_year) c;
end;
$$;
revoke execute on function public.yoram_list_bible_progress(integer) from public, anon;
grant execute on function public.yoram_list_bible_progress(integer) to authenticated;

-- 5-7. 실시간 기도요청 제출
create or replace function public.yoram_submit_prayer(
  p_token text,
  p_target text,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_member record;
  v_target text := case when p_target = 'pastor_and_leader' then 'pastor_and_leader' else 'pastor_only' end;
  v_content text := btrim(coalesce(p_content, ''));
  v_id uuid;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return jsonb_build_object('ok', false, 'message', '인증 세션이 만료되었습니다.');
  end if;

  if v_content = '' then
    return jsonb_build_object('ok', false, 'message', '기도요청 내용을 입력해 주세요.');
  end if;
  if length(v_content) > 2000 then
    v_content := left(v_content, 2000);
  end if;

  select m.name, public._yoram_group_id(m.status, m.cell_group_id, m.data) as group_id
    into v_member
    from public.members m
   where m.id = v_member_id;

  insert into public.yoram_prayer_requests (
    member_id, member_name, group_id, target, content
  )
  values (
    v_member_id,
    coalesce(v_member.name, ''),
    v_member.group_id,
    v_target,
    v_content
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- 5-8. 성도 본인 연락처·사진 수정요청 제출
create or replace function public.yoram_submit_profile_request(
  p_token text,
  p_phone text,
  p_photo_url text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id text;
  v_name text;
  v_phone text := nullif(left(btrim(coalesce(p_phone, '')), 40), '');
  v_photo text := nullif(btrim(coalesce(p_photo_url, '')), '');
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_id uuid;
begin
  v_member_id := public._yoram_resolve_session(p_token);
  if v_member_id is null then
    return jsonb_build_object('ok', false, 'message', '인증 세션이 만료되었습니다.');
  end if;

  if v_photo is not null and length(v_photo) > 600000 then
    return jsonb_build_object('ok', false, 'message', '사진 용량이 너무 큽니다. 더 작은 사진으로 다시 시도해 주세요.');
  end if;

  if v_phone is null and v_photo is null and v_note = '' then
    return jsonb_build_object('ok', false, 'message', '수정할 연락처나 사진 또는 안내 내용을 입력해 주세요.');
  end if;

  select m.name into v_name
    from public.members m
   where m.id = v_member_id;

  insert into public.yoram_profile_requests (
    member_id, member_name, requested_phone, requested_photo_url, note
  )
  values (
    v_member_id,
    coalesce(v_name, ''),
    v_phone,
    v_photo,
    v_note
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- =====================================================================
-- 6. 접근 권한 (GRANT) 및 실시간 알림 (Realtime)
-- =====================================================================
grant usage on schema public to anon, authenticated;

-- yoram_settings: anon 은 bulletin_drive_api_key 제외한 공개 컬럼만 SELECT 가능
revoke all on public.yoram_settings from public, anon, authenticated;
grant select (
  id,
  enabled,
  notice_banner_enabled,
  notice_banner_text,
  youtube_layout,
  youtube_channels,
  bulletin_source,
  bulletin_drive_folder_id,
  bulletin_split_spread,
  bulletin_keep_weeks,
  bible_reading_url_template,
  bible_audio_url,
  bible_plan_enabled,
  bible_plan_year,
  homepage_url,
  offering_bank_name,
  offering_account_number,
  offering_account_holder,
  offering_note,
  updated_at
) on public.yoram_settings to anon;
grant select, insert, update, delete on public.yoram_settings to authenticated;

-- 공개 설정 뷰: anon · authenticated 조회 허용
revoke all on public.yoram_public_settings from public, anon, authenticated;
grant select on public.yoram_public_settings to anon, authenticated;

-- 공개 카드·주보: anon SELECT, authenticated 는 RLS(pastor) 범위 내 전체 관리
revoke all on public.yoram_cards from public, anon, authenticated;
grant select on public.yoram_cards to anon;
grant select, insert, update, delete on public.yoram_cards to authenticated;

revoke all on public.yoram_bulletins from public, anon, authenticated;
grant select on public.yoram_bulletins to anon;
grant select, insert, update, delete on public.yoram_bulletins to authenticated;

-- 세션·인증 실패 기록·교회 암호 테이블: 직접 접근 전면 차단 (SECURITY DEFINER RPC 전용)
revoke all on public.yoram_sessions from public, anon, authenticated;
revoke all on public.yoram_auth_attempts from public, anon, authenticated;
revoke all on public.yoram_church_password from public, anon, authenticated;

-- 성경읽기 기록: anon 차단, authenticated 는 RLS(pastor) 범위 내 조회·정리
revoke all on public.yoram_bible_progress from public, anon, authenticated;
grant select, delete on public.yoram_bible_progress to authenticated;

-- 기도요청·수정요청: anon 차단(제출은 RPC 전용), authenticated 는 RLS 범위 내 조회·처리
revoke all on public.yoram_prayer_requests from public, anon, authenticated;
grant select, update, delete on public.yoram_prayer_requests to authenticated;

revoke all on public.yoram_profile_requests from public, anon, authenticated;
grant select, update, delete on public.yoram_profile_requests to authenticated;

-- 요람 보안 RPC 13종 실행 권한 (anon · authenticated 허용)
do $$
declare
  f text;
begin
  foreach f in array array[
    'yoram_verify_member(text, text, text)',
    'yoram_verify_member_with_password(text, text, text, text)',
    'yoram_validate_session(text)',
    'yoram_get_directory(text)',
    'yoram_get_directory_list(text)',
    'yoram_get_photos(text, text[])',
    'yoram_get_birthdays(text, integer)',
    'yoram_get_lunar_birthdays(text)',
    'yoram_get_bible_progress(text, integer)',
    'yoram_toggle_bible_chapters(text, text[], boolean, integer)',
    'yoram_get_certificate(text, integer, text)',
    'yoram_submit_prayer(text, text, text)',
    'yoram_submit_profile_request(text, text, text, text)'
  ]
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end;
$$;

-- 실시간 알림 등록 (관리자 홈·리더 화면에 기도요청·수정요청 즉시 반영)
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'yoram_settings',
    'yoram_cards',
    'yoram_bulletins',
    'yoram_prayer_requests',
    'yoram_profile_requests'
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

commit;

-- =====================================================================
-- 설치 확인 — 아래 결과에 "요람 확장팩 설치 완료" 가 보이면 정상입니다.
-- =====================================================================
select
  case
    when t.cnt = 9 and p.without_rls = 0 and c.cnt >= 10 then '요람 확장팩 설치 완료'
    else '확인 필요 — 이 파일 전체를 다시 실행해 주세요'
  end as "결과",
  t.cnt as "신규 테이블 수(9개)",
  p.without_rls as "보안 정책이 꺼진 테이블(0개)",
  c.cnt as "기본 카드 수(10개 이상)"
from
  (select count(*) as cnt from pg_tables
    where schemaname = 'public'
      and tablename = any (array[
        'yoram_settings', 'yoram_cards', 'yoram_bulletins', 'yoram_sessions',
        'yoram_bible_progress', 'yoram_prayer_requests', 'yoram_profile_requests',
        'yoram_auth_attempts', 'yoram_church_password'
      ])) t,
  (select count(*) as without_rls from pg_class cls
     join pg_namespace n on n.oid = cls.relnamespace
    where n.nspname = 'public' and not cls.relrowsecurity
      and cls.relname = any (array[
        'yoram_settings', 'yoram_cards', 'yoram_bulletins', 'yoram_sessions',
        'yoram_bible_progress', 'yoram_prayer_requests', 'yoram_profile_requests',
        'yoram_auth_attempts', 'yoram_church_password'
      ])) p,
  (select count(*) as cnt from public.yoram_cards) c;
