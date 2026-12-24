-- Expand EFHAM admin audit events without rewriting the original migration.
alter table public.admin_activity_logs alter column user_id drop not null;
alter table public.admin_activity_logs add column if not exists attempted_email text;

alter table public.admin_activity_logs drop constraint if exists admin_activity_logs_event_type_check;
alter table public.admin_activity_logs add constraint admin_activity_logs_event_type_check check (event_type in (
  'session_started','session_ended','auth_failed','account_created','profile_updated',
  'document_uploaded','document_upload_failed','document_renamed','document_replaced','document_replace_failed','document_deleted','document_delete_failed',
  'summary_requested','summary_started','summary_completed','summary_failed','question_asked','pdf_extraction_started','pdf_extraction_completed','pdf_extraction_failed',
  'summary_saved','summary_deleted','folder_created','quiz_generated','quiz_submitted','quiz_abandoned','lesson_completed','system_error'
));

grant insert (event_type, attempted_email) on public.admin_activity_logs to anon;
