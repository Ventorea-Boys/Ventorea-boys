-- Follow-up on the credit wallet migrations (applies the corrected function bodies).
--
-- The earlier migrations referenced pg_catalog.least(...) and pg_catalog.least/coalesce
-- through an explicit schema. LEAST, GREATEST, COALESCE and NULLIF are parser
-- constructs in PostgreSQL, not real functions in pg_catalog, so a schema-qualified
-- call fails at run time (42883) inside SECURITY DEFINER functions that run with
-- search_path = ''. The wallet functions below are the same logic with the unqualified
-- (and correct) spellings, including the refunded-debit rules from the previous file.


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

  -- Duplicate submission of the same operation: never deduct twice.
  select * into v_existing from public.wallet_transactions
    where user_id = p_user_id and reference_id = p_reference_id
      and kind = 'debit' and status = 'completed'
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

  -- The ledger row is inserted before the balance moves, so a concurrent duplicate
  -- of the same operation cannot deduct twice.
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
        and kind = 'debit' and status = 'completed'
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
    raise exception 'debit_conflict';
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
    return pg_catalog.jsonb_build_object('refunded', false, 'reason', 'no_active_debit');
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

  -- Release the operation id so a genuine retry of the same operation is charged again.
  update public.wallet_transactions
    set status = 'refunded'
    where id = v_debit.id;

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


grant execute on function public.wallet_ensure_and_grant_daily(uuid) to service_role;
grant execute on function public.wallet_debit(uuid, integer, text, text, text) to service_role;
grant execute on function public.wallet_refund(uuid, text, text) to service_role;
revoke execute on function public.wallet_ensure_and_grant_daily(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_debit(uuid, integer, text, text, text) from public, anon, authenticated;
revoke execute on function public.wallet_refund(uuid, text, text) from public, anon, authenticated;
