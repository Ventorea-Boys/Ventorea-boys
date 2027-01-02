-- Efham wallet entitlement policy: one server-recorded 3-day trial,
-- then 50 free credits every 7 days with unlimited carry-over.

begin;

alter table public.wallets
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists next_weekly_reward_at timestamptz;

alter table public.wallets
  alter column free_credits set default 0;

alter table public.wallets
  drop constraint if exists wallets_free_credits_check;

alter table public.wallets
  add constraint wallets_free_credits_check check (free_credits >= 0);

alter table public.wallet_transactions
  drop constraint if exists wallet_transactions_kind_check;

alter table public.wallet_transactions
  add constraint wallet_transactions_kind_check
  check (kind in ('daily_reward', 'weekly_reward', 'debit', 'refund', 'recharge'));

-- All accounts already registered receive the same launch-time 72-hour trial.
update public.wallets
set trial_started_at = coalesce(trial_started_at, pg_catalog.now()),
    trial_ends_at = coalesce(trial_ends_at, pg_catalog.now() + interval '3 days'),
    next_weekly_reward_at = coalesce(next_weekly_reward_at, pg_catalog.now() + interval '3 days'),
    updated_at = pg_catalog.now()
where trial_started_at is null
   or trial_ends_at is null
   or next_weekly_reward_at is null;

-- Ensure every existing Auth account has a wallet and a recorded trial.
insert into public.wallets
  (user_id, free_credits, trial_started_at, trial_ends_at, next_weekly_reward_at)
select u.id, 0, pg_catalog.now(), pg_catalog.now() + interval '3 days',
       pg_catalog.now() + interval '3 days'
from auth.users u
on conflict (user_id) do nothing;

-- New accounts receive their own 72-hour trial at signup.
create or replace function private.initialize_wallet_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.wallets
    (user_id, free_credits, trial_started_at, trial_ends_at, next_weekly_reward_at)
  values
    (new.id, 0, pg_catalog.now(), pg_catalog.now() + interval '3 days',
     pg_catalog.now() + interval '3 days')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.initialize_wallet_entitlement() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_wallet_entitlement on auth.users;
create trigger on_auth_user_created_wallet_entitlement
after insert on auth.users
for each row execute function private.initialize_wallet_entitlement();

-- Kept under its historical name because existing server routes call this RPC.
-- It now grants 50 credits every 7 days, starting when the trial ends.
-- Unused credits carry over and there is no balance cap.
create or replace function public.wallet_ensure_and_grant_daily(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wallet public.wallets%rowtype;
  v_now timestamptz := pg_catalog.now();
  v_due_weeks bigint := 0;
  v_grant_bigint bigint := 0;
  v_grant integer := 0;
  v_balance bigint;
  v_trial_active boolean;
  v_next_refresh timestamptz;
begin
  if p_user_id is null then
    raise exception 'invalid_wallet_user';
  end if;

  insert into public.wallets
    (user_id, free_credits, trial_started_at, trial_ends_at, next_weekly_reward_at)
  values
    (p_user_id, 0, v_now, v_now + interval '3 days', v_now + interval '3 days')
  on conflict (user_id) do nothing;

  select * into v_wallet
  from public.wallets
  where user_id = p_user_id
  for update;

  if v_wallet.trial_started_at is null or v_wallet.trial_ends_at is null then
    update public.wallets
    set trial_started_at = v_now,
        trial_ends_at = v_now + interval '3 days',
        next_weekly_reward_at = v_now + interval '3 days',
        updated_at = v_now
    where user_id = p_user_id
    returning * into v_wallet;
  end if;

  if v_wallet.next_weekly_reward_at is null then
    update public.wallets
    set next_weekly_reward_at = v_wallet.trial_ends_at,
        updated_at = v_now
    where user_id = p_user_id
    returning * into v_wallet;
  end if;

  v_trial_active := v_now < v_wallet.trial_ends_at;

  if not v_trial_active and v_wallet.next_weekly_reward_at <= v_now then
    v_due_weeks := floor(extract(epoch from (v_now - v_wallet.next_weekly_reward_at)) / 604800)::bigint + 1;
    v_grant_bigint := v_due_weeks * 50;

    if v_grant_bigint > 2147483647 - v_wallet.free_credits then
      raise exception 'wallet_balance_limit_reached';
    end if;

    v_grant := v_grant_bigint::integer;

    update public.wallets
    set free_credits = free_credits + v_grant,
        next_weekly_reward_at = next_weekly_reward_at + pg_catalog.make_interval(days => (v_due_weeks * 7)::integer),
        updated_at = v_now
    where user_id = p_user_id
    returning * into v_wallet;

    insert into public.wallet_transactions
      (user_id, kind, status, amount, free_delta, balance_after, description, metadata)
    values
      (p_user_id, 'weekly_reward', 'completed', v_grant, v_grant,
       v_wallet.free_credits + v_wallet.paid_credits,
       case when v_due_weeks = 1 then 'المنحة الأسبوعية المجانية'
            else 'المنح الأسبوعية المتراكمة (' || v_due_weeks::text || ' أسابيع)' end,
       pg_catalog.jsonb_build_object('weeks_granted', v_due_weeks, 'allowance_per_week', 50));
  end if;

  v_trial_active := v_now < v_wallet.trial_ends_at;
  v_next_refresh := case when v_trial_active then v_wallet.trial_ends_at
                         else v_wallet.next_weekly_reward_at end;
  v_balance := v_wallet.free_credits::bigint + v_wallet.paid_credits::bigint;

  return pg_catalog.jsonb_build_object(
    'user_id', p_user_id,
    'free_credits', v_wallet.free_credits,
    'paid_credits', v_wallet.paid_credits,
    'balance', v_balance,
    'trial_active', v_trial_active,
    'trial_started_at', v_wallet.trial_started_at,
    'trial_ends_at', v_wallet.trial_ends_at,
    'weekly_allowance', 50,
    'free_credit_cap', null,
    'last_daily_reward_date', v_wallet.last_daily_reward_date,
    'next_refresh_at', v_next_refresh,
    'weeks_granted', v_due_weeks,
    'credits_granted', v_grant
  );
end;
$$;

-- Trial requests pass through the same server-side debit gate as all paid-credit
-- operations. During the recorded trial, no credits are deducted.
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
    where user_id = p_user_id and reference_id = p_reference_id
      and kind = 'debit' and status in ('completed', 'refunded')
    limit 1;
  if found then
    return pg_catalog.jsonb_build_object(
      'transaction_id', v_existing.id, 'debited', false,
      'amount', v_existing.amount, 'balance', v_total,
      'free_credits', v_wallet.free_credits, 'paid_credits', v_wallet.paid_credits
    );
  end if;

  if pg_catalog.now() < v_wallet.trial_ends_at then
    return pg_catalog.jsonb_build_object(
      'debited', false, 'trial_bypass', true, 'trial_active', true,
      'amount', p_amount, 'balance', v_total,
      'free_credits', v_wallet.free_credits, 'paid_credits', v_wallet.paid_credits,
      'trial_ends_at', v_wallet.trial_ends_at
    );
  end if;

  if v_total < p_amount then
    raise exception 'insufficient_credits: available %, required %', v_total, p_amount
      using errcode = 'P0001';
  end if;

  v_free_use := least(v_wallet.free_credits, p_amount);
  v_paid_use := p_amount - v_free_use;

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
      where user_id = p_user_id and reference_id = p_reference_id
        and kind = 'debit' and status in ('completed', 'refunded')
      limit 1;
    return pg_catalog.jsonb_build_object(
      'transaction_id', v_existing.id, 'debited', false,
      'amount', v_existing.amount, 'balance', v_total,
      'free_credits', v_wallet.free_credits, 'paid_credits', v_wallet.paid_credits
    );
  end if;

  update public.wallets
  set free_credits = free_credits - v_free_use,
      paid_credits = paid_credits - v_paid_use,
      updated_at = pg_catalog.now()
  where user_id = p_user_id;

  return pg_catalog.jsonb_build_object(
    'transaction_id', v_tx_id, 'debited', true,
    'amount', p_amount, 'balance', v_total - p_amount,
    'free_credits', v_wallet.free_credits - v_free_use,
    'paid_credits', v_wallet.paid_credits - v_paid_use
  );
end;
$$;

-- Refunds restore the exact original free/paid split. Free balance has no cap.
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
  v_balance bigint;
begin
  if p_user_id is null or p_reference_id is null or length(p_reference_id) < 8 then
    raise exception 'invalid_refund_arguments';
  end if;

  select * into v_debit from public.wallet_transactions
    where user_id = p_user_id and reference_id = p_reference_id
      and kind = 'debit' and status = 'completed'
    for update;
  if not found then
    return pg_catalog.jsonb_build_object('refunded', false, 'reason', 'no_active_debit');
  end if;

  perform public.wallet_ensure_and_grant_daily(p_user_id);
  select * into v_wallet from public.wallets where user_id = p_user_id for update;

  v_free_add := -v_debit.free_delta;
  v_paid_add := -v_debit.paid_delta;

  insert into public.wallet_transactions
    (user_id, kind, status, amount, free_delta, paid_delta, balance_after,
     feature_key, reference_id, description)
  values
    (p_user_id, 'refund', 'completed', v_debit.amount, v_free_add, v_paid_add,
     v_wallet.free_credits::bigint + v_wallet.paid_credits::bigint + v_free_add + v_paid_add,
     v_debit.feature_key, p_reference_id,
     'استرداد تلقائي للرصيد: ' || pg_catalog.left(coalesce(p_reason, 'فشل المعالجة'), 160))
  on conflict do nothing
  returning id into v_refund_id;

  if v_refund_id is null then
    return pg_catalog.jsonb_build_object('refunded', false, 'reason', 'already_refunded');
  end if;

  update public.wallet_transactions set status = 'refunded' where id = v_debit.id;

  update public.wallets
  set free_credits = free_credits + v_free_add,
      paid_credits = paid_credits + v_paid_add,
      updated_at = pg_catalog.now()
  where user_id = p_user_id;

  v_balance := v_wallet.free_credits::bigint + v_wallet.paid_credits::bigint + v_free_add + v_paid_add;
  return pg_catalog.jsonb_build_object(
    'refunded', true, 'transaction_id', v_refund_id,
    'amount', v_debit.amount, 'balance', v_balance,
    'free_credits', v_wallet.free_credits + v_free_add,
    'paid_credits', v_wallet.paid_credits + v_paid_add
  );
end;
$$;

commit;
