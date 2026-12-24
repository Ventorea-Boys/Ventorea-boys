alter table public.profiles
  add column if not exists contact_phone text;

create unique index if not exists profiles_contact_phone_unique_idx
  on public.profiles (contact_phone)
  where contact_phone is not null;

create or replace function public.enforce_unique_contact_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_phone text;
begin
  if new.contact_phone is null or btrim(new.contact_phone) = '' then
    new.contact_phone := null;
    return new;
  end if;

  normalized_phone := regexp_replace(btrim(new.contact_phone), '[[:space:]()-]', '', 'g');
  if normalized_phone !~ '^\\+[1-9][0-9]{7,14}$' then
    raise exception using errcode = '22023', message = 'invalid_phone_format';
  end if;

  new.contact_phone := normalized_phone;
  perform pg_advisory_xact_lock(hashtext(normalized_phone)::bigint);

  if exists (
    select 1 from public.profiles p
    where p.contact_phone = normalized_phone and p.id <> new.id
  ) or exists (
    select 1 from auth.users u
    where u.phone = normalized_phone and u.id <> new.id
  ) then
    raise exception using errcode = '23505', message = 'phone_already_registered';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_unique_contact_phone on public.profiles;

create trigger enforce_unique_contact_phone
  before insert or update on public.profiles
  for each row
  execute function public.enforce_unique_contact_phone();