-- Efham Education internal credit wallet.
-- All balances, grants, debits, refunds and recharges are enforced by Postgres
-- SECURITY DEFINER functions callable only by the server-side service role.

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  free_credits integer not null default 0 check (free_credits >= 0 and free_credits <= 200),
  paid_credits integer not null default 0 check (paid_credits >= 0),
  last_daily_reward_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('daily_reward', 'debit', 'refund', 'recharge')),
  status text not null check (status in ('pending', 'completed', 'failed', 'rejected')),
  amount integer not null check (amount > 0),
  free_delta integer not null default 0,
  paid_delta integer not null default 0,
  balance_after integer,
  feature_key text,
  reference_id text,
  day_key date,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Daily rewards are idempotent per Cairo local day.
create unique index if not exists wallet_transactions_daily_unique
  on public.wallet_transactions (user_id, day_key)
  where kind = 'daily_reward';

-- A debit or refund for the same server operation can never be recorded twice.
create unique index if not exists wallet_transactions_debit_unique
  on public.wallet_transactions (user_id, reference_id)
  where kind = 'debit' and reference_id is not null;

create unique index if not exists wallet_transactions_refund_unique
  on public.wallet_transactions (user_id, reference_id)
  where kind = 'refund' and reference_id is not null;

create index if not exists wallet_transactions_user_created_idx
  on public.wallet_transactions (user_id, created_at desc, id desc);

create table if not exists public.wallet_pricing_config (
  feature_key text primary key check (feature_key ~ '^[a-z_]{3,40}$'),
  credits integer not null check (credits >= 0 and credits <= 1000),
  label_ar text not null,
  description text not null default '',
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.wallet_pricing_config (feature_key, credits, label_ar, description) values
  ('ai_tutor', 2, 'المساعد الذكي', 'طرح سؤال على المحاضرة عبر الذكاء الاصطناعي'),
  ('ai_exams', 8, 'الاختبارات الذكية', 'توليد اختبار كامل من المحاضرة'),
  ('question_generator', 5, 'مولّد الأسئلة', 'توليد أسئلة تدريبية إضافية'),
  ('pdf_summaries', 6, 'ملخصات PDF', 'تلخيص محاضرة بالذكاء الاصطناعي')
on conflict (feature_key) do nothing;

create table if not exists public.wallet_pdf_pricing_config (
  id boolean primary key default true check (id),
  base_credits integer not null default 2 check (base_credits >= 0 and base_credits <= 50),
  size_step_mb numeric(8,2) not null default 5 check (size_step_mb > 0),
  size_credits_per_step integer not null default 2 check (size_credits_per_step >= 0 and size_credits_per_step <= 20),
  pages_step integer not null default 10 check (pages_step > 0),
  pages_credits_per_step integer not null default 1 check (pages_credits_per_step >= 0 and pages_credits_per_step <= 20),
  text_step_chars integer not null default 15000 check (text_step_chars > 0),
  text_credits_per_step integer not null default 1 check (text_credits_per_step >= 0 and text_credits_per_step <= 20),
  ocr_surcharge integer not null default 5 check (ocr_surcharge >= 0 and ocr_surcharge <= 50),
  ai_analysis_surcharge integer not null default 4 check (ai_analysis_surcharge >= 0 and ai_analysis_surcharge <= 50),
  max_credits integer not null default 35 check (max_credits >= 1 and max_credits <= 500),
  updated_at timestamptz not null default now()
);

insert into public.wallet_pdf_pricing_config (id) values (true) on conflict (id) do nothing;

create table if not exists public.wallet_recharge_packages (
  package_id text primary key check (package_id ~ '^[a-z0-9_-]{3,40}$'),
  credits integer not null check (credits > 0 and credits <= 10000),
  price_egp numeric(10,2) not null check (price_egp > 0),
  label_ar text not null,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.wallet_recharge_packages (package_id, credits, price_egp, label_ar, sort_order) values
  ('starter', 100, 49.00, 'باقة البداية · 100 رصيد', 1),
  ('study', 300, 129.00, 'باقة المذاكرة · 300 رصيد', 2),
  ('plus', 700, 269.00, 'باقة إفهم بلس · 700 رصيد', 3)
on conflict (package_id) do nothing;

create table if not exists public.wallet_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.study_documents(id) on delete cascade,
  credits integer not null check (credits > 0),
  tier text not null check (tier in ('small', 'medium', 'large', 'very_large')),
  breakdown jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'failed', 'expired')),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists wallet_quotes_user_created_idx
  on public.wallet_quotes (user_id, created_at desc);

create table if not exists public.wallet_recharge_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id text not null references public.wallet_recharge_packages(package_id),
  credits integer not null check (credits > 0),
  price_egp numeric(10,2) not null check (price_egp > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists wallet_recharge_requests_status_idx
  on public.wallet_recharge_requests (status, created_at desc);
create index if not exists wallet_recharge_requests_user_idx
  on public.wallet_recharge_requests (user_id, created_at desc);

-- Row level security: students may read only their own wallet data and prices.
-- Every mutation goes through server-side SECURITY DEFINER RPCs.
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.wallet_pricing_config enable row level security;
alter table public.wallet_pdf_pricing_config enable row level security;
alter table public.wallet_recharge_packages enable row level security;
alter table public.wallet_quotes enable row level security;
alter table public.wallet_recharge_requests enable row level security;

revoke all on public.wallets, public.wallet_transactions, public.wallet_quotes,
  public.wallet_recharge_requests, public.wallet_pricing_config,
  public.wallet_pdf_pricing_config, public.wallet_recharge_packages
  from anon, authenticated, public;

grant select on public.wallets, public.wallet_transactions, public.wallet_quotes,
  public.wallet_recharge_requests to authenticated;
grant select on public.wallet_pricing_config, public.wallet_pdf_pricing_config,
  public.wallet_recharge_packages to authenticated;

create policy "Students read own wallet" on public.wallets for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Students read own wallet transactions" on public.wallet_transactions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Students read own wallet quotes" on public.wallet_quotes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Students read own recharge requests" on public.wallet_recharge_requests for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Students read feature prices" on public.wallet_pricing_config for select to authenticated
  using (true);
create policy "Students read PDF pricing config" on public.wallet_pdf_pricing_config for select to authenticated
  using (true);
create policy "Students read recharge packages" on public.wallet_recharge_packages for select to authenticated
  using (true);

-- Shared helper: create wallet + grant the daily allowance at most once per Cairo day.
create or replace function public.wallet_ensure_and_grant_daily(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_next_refresh timestamptz;
  v_wallet public.wallets%rowtype;
  v_grant integer;
  v_balance integer;
begin
  if p_user_id is null then
    raise exception 'invalid_wallet_user';
  end if;

  insert into public.wallets (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  select * into v_wallet from public.wallets where user_id = p_user_id for update;
  v_today := (pg_catalog.now() at time zone 'Africa/Cairo')::date;
  v_next_refresh := ((v_today + 1)::timestamp at time zone 'Africa/Cairo');
  v_grant := 0;

  if v_wallet.last_daily_reward_date is distinct from v_today
     and v_wallet.free_credits < 200 then
    v_grant := least(100, 200 - v_wallet.free_credits);
    update public.wallets
      set free_credits = free_credits + v_grant,
          last_daily_reward_date = v_today,
          updated_at = pg_catalog.now()
      where user_id = p_user_id
      returning * into v_wallet;

    insert into public.wallet_transactions
      (user_id, kind, status, amount, free_delta, balance_after, day_key, description)
    values
      (p_user_id, 'daily_reward', 'completed', v_grant, v_grant,
       v_wallet.free_credits + v_wallet.paid_credits, v_today,
       'منحة الرصيد المجاني اليومية')
    on conflict do nothing;
  end if;

  v_balance := v_wallet.free_credits + v_wallet.paid_credits;
  return pg_catalog.jsonb_build_object(
    'user_id', p_user_id,
    'free_credits', v_wallet.free_credits,
    'paid_credits', v_wallet.paid_credits,
    'balance', v_balance,
    'daily_allowance', 100,
    'free_credit_cap', 200,
    'last_daily_reward_date', v_wallet.last_daily_reward_date,
    'next_refresh_at', v_next_refresh,
    'today_granted', v_grant
  );
end;
$$;

-- Deduct credits for a server-validated feature and operation.
-- Returns the existing result when the same reference_id is submitted again.
create or replace function public.wallet_debit(
  p_user_id uuid,
  p_amount integer,
  p_feature_key text,
  p_reference_id text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet public.wallets%rowtype;
  v_existing public.wallet_transactions%rowtype;
  v_total integer;
  v_free_use integer;
  v_paid_use integer;
  v_tx_id uuid;
begin
  if p_user_id is null or p_amount is null or p_amount < 1 or p_amount > 1000
     or p_feature_key is null or length(p_feature_key) > 40
     or p_reference_id is null or length(p_reference_id) < 8 or length(p_reference_id) > 160 then
    raise exception 'invalid_debit_arguments';
  end if;

  perform public.wallet_ensure_and_grant_daily(p_user_id);
  select * into v_wallet from public.wallets where user_id = p_user_id for update;
  v_total := v_wallet.free_credits + v_wallet.paid_credits;

  select * into v_existing from public.wallet_transactions
    where user_id = p_user_id and reference_id = p_reference_id and kind = 'debit'
    limit 1;
  if found then
    return pg_catalog.jsonb_build_object(
      'transaction_id', v_existing.id,
      'debited', false,
      'amount', v_existing.amount,
      'balance', v_total,
      'free_credits', v_wallet.free_credits,
      'paid_credits', v_wallet.paid_credits
    );
  end if;

  if v_total < p_amount then
    raise exception 'insufficient_credits: available %, required %', v_total, p_amount
      using errcode = 'P0001';
  end if;

  v_free_use := least(v_wallet.free_credits, p_amount);
  v_paid_use := p_amount - v_free_use;

  -- Insert the ledger row first so a concurrent duplicate cannot touch the balance.
  insert into public.wallet_transactions
    (user_id, kind, status, amount, free_delta, paid_delta, balance_after,
     feature_key, reference_id, description)
  values
    (p_user_id, 'debit', 'completed', p_amount, -v_free_use, -v_paid_use,
     v_total - p_amount, p_feature_key, p_reference_id, p_description)
  on conflict do nothing
  returning id into v_tx_id;

  if v_tx_id is null then
    select * into v_existing from public.wallet_transactions
      where user_id = p_user_id and reference_id = p_reference_id and kind = 'debit'
      limit 1;
    return pg_catalog.jsonb_build_object(
      'transaction_id', v_existing.id,
      'debited', false,
      'amount', v_existing.amount,
      'balance', v_total,
      'free_credits', v_wallet.free_credits,
      'paid_credits', v_wallet.paid_credits
    );
  end if;

  update public.wallets
    set free_credits = free_credits - v_free_use,
        paid_credits = paid_credits - v_paid_use,
        updated_at = pg_catalog.now()
    where user_id = p_user_id;

  return pg_catalog.jsonb_build_object(
    'transaction_id', v_tx_id,
    'debited', true,
    'amount', p_amount,
    'balance', v_total - p_amount,
    'free_credits', v_wallet.free_credits - v_free_use,
    'paid_credits', v_wallet.paid_credits - v_paid_use
  );
end;
$$;

-- Refund the exact amount of a previously debited operation, at most once.
create or replace function public.wallet_refund(
  p_user_id uuid,
  p_reference_id text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debit public.wallet_transactions%rowtype;
  v_wallet public.wallets%rowtype;
  v_free_add integer;
  v_paid_add integer;
  v_refund_id uuid;
  v_balance integer;
begin
  if p_user_id is null or p_reference_id is null or length(p_reference_id) < 8 then
    raise exception 'invalid_refund_arguments';
  end if;

  select * into v_debit from public.wallet_transactions
    where user_id = p_user_id and reference_id = p_reference_id
      and kind = 'debit' and status = 'completed'
    for update;
  if not found then
    return pg_catalog.jsonb_build_object('refunded', false, 'reason', 'no_debit_found');
  end if;

  perform public.wallet_ensure_and_grant_daily(p_user_id);
  select * into v_wallet from public.wallets where user_id = p_user_id for update;

  -- Free credits are capped at 200; any overflow from the refund goes to paid credits.
  v_free_add := least(200 - v_wallet.free_credits, -v_debit.free_delta);
  if v_free_add < 0 then v_free_add := 0; end if;
  v_paid_add := (-v_debit.free_delta - v_free_add) + (-v_debit.paid_delta);

  insert into public.wallet_transactions
    (user_id, kind, status, amount, free_delta, paid_delta, balance_after,
     feature_key, reference_id, description)
  values
    (p_user_id, 'refund', 'completed', v_debit.amount, v_free_add, v_paid_add,
     v_wallet.free_credits + v_wallet.paid_credits + v_free_add + v_paid_add,
     v_debit.feature_key, p_reference_id,
     'استرداد تلقائي للرصيد: ' || pg_catalog.left(coalesce(p_reason, 'فشل المعالجة'), 160))
  on conflict do nothing
  returning id into v_refund_id;

  if v_refund_id is null then
    return pg_catalog.jsonb_build_object('refunded', false, 'reason', 'already_refunded');
  end if;

  update public.wallets
    set free_credits = free_credits + v_free_add,
        paid_credits = paid_credits + v_paid_add,
        updated_at = pg_catalog.now()
    where user_id = p_user_id;

  v_balance := v_wallet.free_credits + v_wallet.paid_credits + v_free_add + v_paid_add;
  return pg_catalog.jsonb_build_object(
    'refunded', true,
    'transaction_id', v_refund_id,
    'amount', v_debit.amount,
    'balance', v_balance,
    'free_credits', v_wallet.free_credits + v_free_add,
    'paid_credits', v_wallet.paid_credits + v_paid_add
  );
end;
$$;

-- Confirm a server-calculated PDF quote and debit its exact credit amount.
create or replace function public.wallet_confirm_quote(
  p_user_id uuid,
  p_quote_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote public.wallet_quotes%rowtype;
  v_debit jsonb;
begin
  select * into v_quote from public.wallet_quotes
    where id = p_quote_id and user_id = p_user_id for update;
  if not found then
    raise exception 'quote_not_found';
  end if;
  if v_quote.status = 'confirmed' then
    return pg_catalog.jsonb_build_object('quote', pg_catalog.to_jsonb(v_quote), 'debited', false);
  end if;
  if v_quote.status <> 'pending' or v_quote.expires_at <= pg_catalog.now() then
    raise exception 'quote_unavailable';
  end if;

  v_debit := public.wallet_debit(
    p_user_id, v_quote.credits, 'pdf_processing', v_quote.id::text,
    'معالجة ملف PDF: ' || pg_catalog.left(v_quote.tier, 20)
  );

  update public.wallet_quotes
    set status = 'confirmed', confirmed_at = pg_catalog.now()
    where id = v_quote.id
    returning * into v_quote;

  return pg_catalog.jsonb_build_object(
    'quote', pg_catalog.to_jsonb(v_quote),
    'debit', v_debit,
    'debited', (v_debit->>'debited')::boolean
  );
end;
$$;

-- Recharge requests reference a server-side package; the browser never sends credit amounts.
create or replace function public.wallet_create_recharge_request(
  p_user_id uuid,
  p_package_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.wallet_recharge_packages%rowtype;
  v_request public.wallet_recharge_requests%rowtype;
  v_tx public.wallet_transactions%rowtype;
begin
  select * into v_package from public.wallet_recharge_packages
    where package_id = p_package_id and enabled = true;
  if not found then
    raise exception 'recharge_package_unavailable';
  end if;

  perform public.wallet_ensure_and_grant_daily(p_user_id);

  insert into public.wallet_recharge_requests (user_id, package_id, credits, price_egp)
  values (p_user_id, v_package.package_id, v_package.credits, v_package.price_egp)
  returning * into v_request;

  insert into public.wallet_transactions
    (user_id, kind, status, amount, feature_key, reference_id, description, metadata)
  values
    (p_user_id, 'recharge', 'pending', v_package.credits, 'recharge',
     v_request.id::text, 'طلب شحن: ' || v_package.label_ar,
     pg_catalog.jsonb_build_object('package_id', v_package.package_id, 'price_egp', v_package.price_egp))
  returning * into v_tx;

  return pg_catalog.jsonb_build_object(
    'request', pg_catalog.to_jsonb(v_request),
    'transaction', pg_catalog.to_jsonb(v_tx)
  );
end;
$$;

-- Admin (service role only) approval or rejection of a recharge request.
create or replace function public.wallet_resolve_recharge_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.wallet_recharge_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_tx public.wallet_transactions%rowtype;
begin
  select * into v_request from public.wallet_recharge_requests
    where id = p_request_id for update;
  if not found then
    raise exception 'recharge_request_not_found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'recharge_request_already_resolved';
  end if;

  if p_approve then
    perform public.wallet_ensure_and_grant_daily(v_request.user_id);
    select * into v_wallet from public.wallets where user_id = v_request.user_id for update;

    update public.wallet_recharge_requests
      set status = 'approved', resolved_at = pg_catalog.now(),
          note = pg_catalog.left(p_note, 500)
      where id = p_request_id
      returning * into v_request;

    update public.wallet_transactions
      set status = 'completed', paid_delta = v_request.credits,
          balance_after = v_wallet.free_credits + v_wallet.paid_credits + v_request.credits,
          updated_at = pg_catalog.now()
      where user_id = v_request.user_id and reference_id = p_request_id::text
        and kind = 'recharge'
      returning * into v_tx;

    update public.wallets
      set paid_credits = paid_credits + v_request.credits,
          updated_at = pg_catalog.now()
      where user_id = v_request.user_id;
  else
    update public.wallet_recharge_requests
      set status = 'rejected', resolved_at = pg_catalog.now(),
          note = pg_catalog.left(p_note, 500)
      where id = p_request_id
      returning * into v_request;

    update public.wallet_transactions
      set status = 'rejected', updated_at = pg_catalog.now()
      where user_id = v_request.user_id and reference_id = p_request_id::text
        and kind = 'recharge'
      returning * into v_tx;
  end if;

  return pg_catalog.jsonb_build_object(
    'request', pg_catalog.to_jsonb(v_request),
    'transaction', pg_catalog.to_jsonb(v_tx)
  );
end;
$$;

-- Only server-side services may execute wallet state changes.
revoke all on function
  public.wallet_ensure_and_grant_daily(uuid),
  public.wallet_debit(uuid, integer, text, text, text),
  public.wallet_refund(uuid, text, text),
  public.wallet_confirm_quote(uuid, uuid),
  public.wallet_create_recharge_request(uuid, text),
  public.wallet_resolve_recharge_request(uuid, boolean, text)
  from public, anon, authenticated;

grant execute on function
  public.wallet_ensure_and_grant_daily(uuid),
  public.wallet_debit(uuid, integer, text, text, text),
  public.wallet_refund(uuid, text, text),
  public.wallet_confirm_quote(uuid, uuid),
  public.wallet_create_recharge_request(uuid, text),
  public.wallet_resolve_recharge_request(uuid, boolean, text)
  to service_role;
