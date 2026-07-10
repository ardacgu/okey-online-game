-- Server-only admin coin adjustments.
--
-- Browser clients must never write wallet balances directly. Admin APIs call
-- public.admin_adjust_shop_coins with a server-side service-role client after
-- independently verifying that the caller is an application admin.

create table if not exists public.admin_coin_adjustments (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.profiles(user_id) on delete restrict,
  target_user_id uuid not null references public.profiles(user_id) on delete cascade,
  amount_delta integer not null,
  balance_before integer not null,
  balance_after integer not null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint admin_coin_adjustments_amount_delta_non_zero check (amount_delta <> 0),
  constraint admin_coin_adjustments_balance_before_non_negative check (balance_before >= 0),
  constraint admin_coin_adjustments_balance_after_non_negative check (balance_after >= 0),
  constraint admin_coin_adjustments_reason_length check (
    char_length(btrim(reason)) between 3 and 240
  )
);

create index if not exists admin_coin_adjustments_target_created_idx
  on public.admin_coin_adjustments(target_user_id, created_at desc);

create index if not exists admin_coin_adjustments_admin_created_idx
  on public.admin_coin_adjustments(admin_user_id, created_at desc);

alter table public.admin_coin_adjustments enable row level security;

-- No browser role gets direct access. Server API routes read/write this table
-- with the service role only after server-side admin authorization.
revoke all on table public.admin_coin_adjustments from anon, authenticated;
grant select, insert on table public.admin_coin_adjustments to service_role;

create or replace function public.admin_adjust_shop_coins(
  p_admin_user_id uuid,
  p_target_user_id uuid,
  p_amount_delta integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reason text;
  v_balance_before integer;
  v_balance_after integer;
  v_adjustment_id uuid;
  v_created_at timestamptz;
begin
  v_reason := btrim(coalesce(p_reason, ''));

  if p_admin_user_id is null
    or p_target_user_id is null
    or p_amount_delta is null
    or p_amount_delta = 0
    or char_length(v_reason) < 3
    or char_length(v_reason) > 240
  then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  if not exists (
    select 1 from public.profiles as profile where profile.user_id = p_admin_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'ADMIN_NOT_FOUND');
  end if;

  if not exists (
    select 1 from public.profiles as profile where profile.user_id = p_target_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  end if;

  insert into public.shop_wallets (user_id, coin_balance)
  values (p_target_user_id, 0)
  on conflict (user_id) do nothing;

  select wallet.coin_balance
  into v_balance_before
  from public.shop_wallets as wallet
  where wallet.user_id = p_target_user_id
  for update;

  v_balance_after := v_balance_before + p_amount_delta;

  if v_balance_after < 0 then
    return jsonb_build_object(
      'ok', false,
      'error', 'NEGATIVE_BALANCE',
      'coinBalance', v_balance_before
    );
  end if;

  update public.shop_wallets as wallet
  set coin_balance = v_balance_after,
      updated_at = now()
  where wallet.user_id = p_target_user_id;

  insert into public.admin_coin_adjustments (
    admin_user_id,
    target_user_id,
    amount_delta,
    balance_before,
    balance_after,
    reason
  )
  values (
    p_admin_user_id,
    p_target_user_id,
    p_amount_delta,
    v_balance_before,
    v_balance_after,
    v_reason
  )
  returning id, created_at into v_adjustment_id, v_created_at;

  return jsonb_build_object(
    'ok', true,
    'adjustmentId', v_adjustment_id,
    'adminUserId', p_admin_user_id,
    'targetUserId', p_target_user_id,
    'amountDelta', p_amount_delta,
    'balanceBefore', v_balance_before,
    'balanceAfter', v_balance_after,
    'reason', v_reason,
    'createdAt', v_created_at
  );
exception
  when others then
    -- Do not expose SQL details to clients. Server logs may add a safe wrapper.
    return jsonb_build_object('ok', false, 'error', 'ADMIN_COIN_ADJUSTMENT_FAILED');
end;
$function$;

revoke all on function public.admin_adjust_shop_coins(uuid, uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.admin_adjust_shop_coins(uuid, uuid, integer, text)
  to service_role;

comment on table public.admin_coin_adjustments is
  'Server-created audit log for manual admin coin changes.';
comment on function public.admin_adjust_shop_coins(uuid, uuid, integer, text) is
  'Atomically adjusts a user wallet and records the admin audit entry. Must be called only by server-side admin APIs.';
