-- Keep client-side admin navigation and database row policies aligned with the Edge Function allowlist.
drop policy if exists "Only the named admin can read activity logs" on public.admin_activity_logs;
create policy "Authorized admins can read activity logs"
  on public.admin_activity_logs
  for select to authenticated
  using (
    lower((select auth.jwt() ->> 'email')) in (
      'yoyo.mohammed.zakarea@gmail.com',
      'alielbar615@gmail.com'
    )
  );

drop policy if exists "Only the named admin can read all profiles" on public.profiles;
create policy "Authorized admins can read all profiles"
  on public.profiles
  for select to authenticated
  using (
    lower((select auth.jwt() ->> 'email')) in (
      'yoyo.mohammed.zakarea@gmail.com',
      'alielbar615@gmail.com'
    )
  );
