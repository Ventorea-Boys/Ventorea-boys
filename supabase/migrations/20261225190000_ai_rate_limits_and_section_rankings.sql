-- Per-user, server-enforced limits for paid AI provider calls.
create table if not exists public.ai_api_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, endpoint, window_start)
);

alter table public.ai_api_rate_limits enable row level security;
revoke all on public.ai_api_rate_limits from anon, authenticated, public;

create or replace function public.consume_ai_api_rate_limit(
  p_user_id uuid,
  p_endpoint text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window_start timestamptz;
  v_request_count integer;
begin
  if p_user_id is null or p_endpoint not in ('nvidia-study', 'nvidia-exam')
     or p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'invalid_rate_limit_arguments';
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.ai_api_rate_limits (user_id, endpoint, window_start, request_count)
  values (p_user_id, p_endpoint, v_window_start, 1)
  on conflict (user_id, endpoint, window_start)
  do update set request_count = public.ai_api_rate_limits.request_count + 1
  where public.ai_api_rate_limits.request_count < p_limit
  returning request_count into v_request_count;

  return v_request_count is not null;
end;
$$;

revoke all on function public.consume_ai_api_rate_limit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_api_rate_limit(uuid, text, integer, integer) to service_role;

create index if not exists ai_api_rate_limits_window_idx
  on public.ai_api_rate_limits (window_start);

-- A usage event represents a student's meaningful visit/progress update in a study section.
create table if not exists public.study_section_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  section_key text not null check (section_key ~ '^[a-zA-Z0-9_-]{1,100}$'),
  section_title text not null check (char_length(section_title) between 1 and 160),
  created_at timestamptz not null default now()
);

create index if not exists study_section_usage_created_idx
  on public.study_section_usage (created_at desc);
create index if not exists study_section_usage_section_created_idx
  on public.study_section_usage (section_key, created_at desc);

alter table public.study_section_usage enable row level security;
revoke all on public.study_section_usage from anon, public;
grant insert (user_id, section_key, section_title) on public.study_section_usage to authenticated;
create policy "Students record their own section usage"
  on public.study_section_usage for insert to authenticated
  with check ((select auth.uid()) = user_id);

create table if not exists public.study_section_rankings (
  section_key text primary key,
  section_title text not null,
  student_count bigint not null default 0,
  usage_count bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.study_section_rankings enable row level security;
grant select on public.study_section_rankings to anon, authenticated;
create policy "Section rankings are public"
  on public.study_section_rankings for select to anon, authenticated
  using (true);

create or replace function public.refresh_study_section_rankings()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.study_section_rankings;

  insert into public.study_section_rankings
    (section_key, section_title, student_count, usage_count, updated_at)
  select
    section_key,
    (array_agg(section_title order by created_at desc))[1],
    count(distinct user_id),
    count(*),
    now()
  from public.study_section_usage
  where created_at >= now() - interval '30 days'
  group by section_key
  order by count(*) desc, count(distinct user_id) desc;
end;
$$;

revoke all on function public.refresh_study_section_rankings() from public, anon, authenticated;
grant execute on function public.refresh_study_section_rankings() to service_role;


-- Run the aggregate refresh hourly inside Postgres, independent of Vercel plan limits.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'efham-section-ranking-hourly',
  '0 * * * *',
  'select public.refresh_study_section_rankings();'
);
