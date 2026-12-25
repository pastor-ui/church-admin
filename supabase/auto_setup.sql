-- =====================================================================
-- 반석위 (BanseokWi) — 설치 단추 전용 설정 (auto_setup.sql)
-- =====================================================================
-- 직접 실행하는 파일이 아닙니다.
--   · 설치 단추로 만든 교회에서만, 배포할 때마다 scripts/setup-database.mjs 가
--     install.sql → yoram_addon.sql → 이 파일 순서로 실행합니다.
--   · SQL Editor 로 직접 설치한 교회에는 적용되지 않습니다.
--
-- 하는 일
--   · 첫 담임목사 계정을 앱 서버의 첫 화면에서만 만들 수 있게 합니다.
--     (다른 경로로 먼저 가입한 계정은 담임목사가 되지 않고 승인 대기로 남습니다)
--   · 첫 계정은 설치하고 3일 안에만 만들 수 있습니다. 지나면 다시 배포할 때 3일이 새로 열립니다.
--   · 이미 담임목사가 있는 교회에서는 아무 자료도 바꾸지 않습니다.
-- =====================================================================

begin;

create table if not exists public.app_setup (
  id integer primary key default 1 check (id = 1),
  claim_open_until timestamptz not null default (now() + interval '3 days')
);
alter table public.app_setup enable row level security;
revoke all on public.app_setup from anon, authenticated;

insert into public.app_setup (id) values (1) on conflict (id) do nothing;
update public.app_setup
   set claim_open_until = now() + interval '3 days'
 where id = 1
   and not exists (select 1 from public.profiles where role = 'pastor');

-- 새 계정은 모두 승인 대기로 시작 (첫 담임목사는 아래 app_claim_first_pastor 로만 지정)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role, extra_roles, leader_group_id)
  values (
    new.id,
    new.email,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      ''
    ), 60),
    'pending',
    '{}',
    null
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 첫 계정이 있는지, 지금 만들 수 있는지, 사용 신청을 더 받을 수 있는지
create or replace function public.app_setup_status()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'claimed', exists (select 1 from public.profiles where role = 'pastor'),
    'open', coalesce((select claim_open_until > now() from public.app_setup where id = 1), false),
    'accepting',
      (select count(*) from public.profiles where role = 'pending') < 100
      and (select count(*) from public.profiles where created_at > now() - interval '1 hour') < 30
  );
$$;

-- 첫 담임목사 지정 (한 번만 성공) + 교회 이름 · 재정 주간 기준 저장
--   p_week_basis 기본값이 있어, 배포가 끝나기 전의 이전 버전이 두 값만 보내도 그대로 동작합니다.
drop function if exists public.app_claim_first_pastor(uuid, text);
create or replace function public.app_claim_first_pastor(
  p_user_id uuid,
  p_church_name text,
  p_week_basis text default 'mon-sun'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(btrim(coalesce(p_church_name, '')), 60);
  v_pastor_name text;
begin
  perform pg_advisory_xact_lock(hashtext('church-admin:profiles-bootstrap'));
  if exists (select 1 from public.profiles where role = 'pastor')
     or not exists (select 1 from public.app_setup where id = 1 and claim_open_until > now())
  then
    return false;
  end if;

  update public.profiles set role = 'pastor' where id = p_user_id
  returning display_name into v_pastor_name;
  if not found then
    return false;
  end if;

  if v_name <> '' then
    insert into public.church_meta (id, data)
    values ('settings', jsonb_build_object(
      'officialName', v_name,
      'shortName', v_name,
      'representativeName', coalesce(nullif(v_pastor_name, ''), '담임목사'),
      'viewerPastoralAccess', false,
      'financeWeekBasis', case when p_week_basis = 'sun-sat' then 'sun-sat' else 'mon-sun' end
    ))
    on conflict (id) do nothing;
  end if;
  return true;
end;
$$;

-- 위 두 함수는 앱 서버(비밀 키)만 부를 수 있음
revoke execute on function public.app_setup_status() from public, anon, authenticated;
revoke execute on function public.app_claim_first_pastor(uuid, text, text) from public, anon, authenticated;
grant execute on function public.app_setup_status() to service_role;
grant execute on function public.app_claim_first_pastor(uuid, text, text) to service_role;

commit;

select '자동 설정 완료' as "결과";
