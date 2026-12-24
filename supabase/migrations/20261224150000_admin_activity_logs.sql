create table public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_type text not null check (event_type in (
    'session_started',
    'account_created',
    'profile_updated',
    'document_uploaded',
    'document_renamed',
    'document_replaced',
    'document_deleted',
    'summary_requested',
    'question_asked',
    'summary_saved',
    'summary_deleted',
    'folder_created',
    'quiz_generated',
    'quiz_submitted',
    'quiz_abandoned',
    'lesson_completed'
  )),
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  question_count integer check (question_count is null or question_count between 1 and 200),
  score_percentage smallint check (score_percentage is null or score_percentage between 0 and 100),
  created_at timestamptz not null default now()
);

create index admin_activity_logs_created_at_idx
  on public.admin_activity_logs (created_at desc);
create index admin_activity_logs_user_created_idx
  on public.admin_activity_logs (user_id, created_at desc);

alter table public.admin_activity_logs enable row level security;

revoke all on table public.admin_activity_logs from anon, authenticated;
grant select on table public.admin_activity_logs to authenticated;
grant insert (user_id, event_type, file_size_bytes, question_count, score_percentage)
  on public.admin_activity_logs to authenticated;

create policy "Users can add their own activity log"
  on public.admin_activity_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Only the named admin can read activity logs"
  on public.admin_activity_logs
  for select to authenticated
  using (lower((select auth.jwt() ->> 'email')) = 'yoyo.mohammed.zakarea@gmail.com');

create policy "Only the named admin can read all profiles"
  on public.profiles
  for select to authenticated
  using (lower((select auth.jwt() ->> 'email')) = 'yoyo.mohammed.zakarea@gmail.com');
