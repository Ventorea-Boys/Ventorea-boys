-- Admin moderation controls for Efham.
create table if not exists public.user_moderation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','deactivated')),
  reason text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create table if not exists public.user_warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 3 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz
);
create table if not exists public.admin_moderation_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid,
  action text not null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists user_warnings_user_created_idx on public.user_warnings(user_id, created_at desc);
create index if not exists admin_moderation_logs_created_idx on public.admin_moderation_logs(created_at desc);
alter table public.user_moderation enable row level security;
alter table public.user_warnings enable row level security;
alter table public.admin_moderation_logs enable row level security;
drop policy if exists "Users read own moderation status" on public.user_moderation;
create policy "Users read own moderation status" on public.user_moderation for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own warnings" on public.user_warnings;
create policy "Users read own warnings" on public.user_warnings for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users acknowledge own warnings" on public.user_warnings;
create policy "Users acknowledge own warnings" on public.user_warnings for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- No client write policies. All moderation writes run through the verified Edge Function using the service role.
