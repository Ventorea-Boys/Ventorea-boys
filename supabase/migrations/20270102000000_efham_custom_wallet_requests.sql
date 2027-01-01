-- Custom credit requests are manual review requests, not payments.
alter table public.wallet_recharge_packages
  drop constraint if exists wallet_recharge_packages_price_egp_check;
alter table public.wallet_recharge_packages
  add constraint wallet_recharge_packages_price_egp_check check (price_egp >= 0);

alter table public.wallet_recharge_requests
  drop constraint if exists wallet_recharge_requests_price_egp_check;
alter table public.wallet_recharge_requests
  add constraint wallet_recharge_requests_price_egp_check check (price_egp >= 0);

insert into public.wallet_recharge_packages
  (package_id, credits, price_egp, label_ar, enabled, sort_order)
values ('custom', 1, 0, 'طلب رصيد مخصص', false, 999)
on conflict (package_id) do update
set price_egp = 0, enabled = false, label_ar = 'طلب رصيد مخصص';

create or replace function public.wallet_create_custom_recharge_request(
  p_user_id uuid,
  p_credits integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.wallet_recharge_requests%rowtype;
  v_tx public.wallet_transactions%rowtype;
begin
  if p_user_id is null or p_credits is null or p_credits < 1 or p_credits > 5000 then
    raise exception 'invalid_custom_recharge_amount';
  end if;

  perform public.wallet_ensure_and_grant_daily(p_user_id);

  insert into public.wallet_recharge_requests
    (user_id, package_id, credits, price_egp, note)
  values
    (p_user_id, 'custom', p_credits, 0, 'طلب رصيد مخصص. الدفع الإلكتروني غير متاح حاليًا.')
  returning * into v_request;

  insert into public.wallet_transactions
    (user_id, kind, status, amount, feature_key, reference_id, description, metadata)
  values
    (p_user_id, 'recharge', 'pending', p_credits, 'recharge',
     v_request.id::text, 'طلب رصيد مخصص بانتظار مراجعة الإدارة',
     pg_catalog.jsonb_build_object('request_type', 'custom', 'payment_available', false))
  returning * into v_tx;

  return pg_catalog.jsonb_build_object(
    'request', pg_catalog.to_jsonb(v_request),
    'transaction', pg_catalog.to_jsonb(v_tx)
  );
end;
$$;

revoke all on function public.wallet_create_custom_recharge_request(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.wallet_create_custom_recharge_request(uuid, integer)
  to service_role;
