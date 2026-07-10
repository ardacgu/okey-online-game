-- Atomic online-shop writes. Browser clients may invoke these functions with
-- their own authenticated JWT, but may not write wallets, ownership,
-- transactions, or selections directly.

create or replace function public.purchase_shop_item(
  p_user_id uuid,
  p_item_id text,
  p_request_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item public.shop_items%rowtype;
  v_existing_transaction public.shop_purchase_transactions%rowtype;
  v_coin_balance integer;
  v_owned_item_ids jsonb;
begin
  if p_user_id is null
    or auth.uid() is null
    or auth.uid() <> p_user_id
  then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHENTICATED');
  end if;

  if (auth.jwt() ->> 'is_anonymous') is distinct from 'false' then
    return jsonb_build_object('ok', false, 'error', 'GUEST_NOT_ALLOWED');
  end if;

  p_item_id := btrim(coalesce(p_item_id, ''));
  p_request_id := btrim(coalesce(p_request_id, ''));

  if char_length(p_item_id) = 0
    or char_length(p_item_id) > 120
    or char_length(p_request_id) = 0
    or char_length(p_request_id) > 120
  then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  if not exists (
    select 1 from public.profiles as profile where profile.user_id = p_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'PURCHASE_FAILED');
  end if;

  -- Serialize equal retries before inspecting the unique request record.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_request_id, 0));

  select purchase_tx.*
  into v_existing_transaction
  from public.shop_purchase_transactions as purchase_tx
  where purchase_tx.user_id = p_user_id
    and purchase_tx.request_id = p_request_id;

  if found then
    if v_existing_transaction.item_id <> p_item_id then
      return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
    end if;

    select wallet.coin_balance
    into v_coin_balance
    from public.shop_wallets as wallet
    where wallet.user_id = p_user_id;

    select coalesce(jsonb_agg(owned.item_id order by owned.item_id), '[]'::jsonb)
    into v_owned_item_ids
    from public.shop_owned_items as owned
    where owned.user_id = p_user_id;

    return jsonb_build_object(
      'ok', true,
      'replayed', true,
      'itemId', v_existing_transaction.item_id,
      'requestId', v_existing_transaction.request_id,
      'pricePaid', v_existing_transaction.price_paid,
      'coinBalance', coalesce(v_coin_balance, 0),
      'ownedItemIds', v_owned_item_ids
    );
  end if;

  select item.*
  into v_item
  from public.shop_items as item
  where item.id = p_item_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'ITEM_NOT_FOUND');
  end if;

  if not v_item.available then
    return jsonb_build_object('ok', false, 'error', 'ITEM_NOT_AVAILABLE');
  end if;

  -- A missing wallet is a zero-balance wallet. The row is then locked so
  -- concurrent purchases for the same user cannot spend the same balance.
  insert into public.shop_wallets (user_id, coin_balance)
  values (p_user_id, 0)
  on conflict (user_id) do nothing;

  select wallet.coin_balance
  into v_coin_balance
  from public.shop_wallets as wallet
  where wallet.user_id = p_user_id
  for update;

  if exists (
    select 1
    from public.shop_owned_items as owned
    where owned.user_id = p_user_id
      and owned.item_id = p_item_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_OWNED');
  end if;

  if v_coin_balance < v_item.price then
    return jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_FUNDS');
  end if;

  update public.shop_wallets as wallet
  set coin_balance = wallet.coin_balance - v_item.price,
      updated_at = now()
  where wallet.user_id = p_user_id
  returning wallet.coin_balance into v_coin_balance;

  insert into public.shop_owned_items (user_id, item_id)
  values (p_user_id, p_item_id);

  insert into public.shop_purchase_transactions (user_id, item_id, request_id, price_paid)
  values (p_user_id, p_item_id, p_request_id, v_item.price);

  select coalesce(jsonb_agg(owned.item_id order by owned.item_id), '[]'::jsonb)
  into v_owned_item_ids
  from public.shop_owned_items as owned
  where owned.user_id = p_user_id;

  return jsonb_build_object(
    'ok', true,
    'replayed', false,
    'itemId', p_item_id,
    'requestId', p_request_id,
    'pricePaid', v_item.price,
    'coinBalance', v_coin_balance,
    'ownedItemIds', v_owned_item_ids
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
  when others then
    return jsonb_build_object('ok', false, 'error', 'PURCHASE_FAILED');
end;
$function$;

create or replace function public.select_shop_item(
  p_user_id uuid,
  p_item_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_category text;
  v_selection public.shop_selections%rowtype;
begin
  if p_user_id is null
    or auth.uid() is null
    or auth.uid() <> p_user_id
  then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHENTICATED');
  end if;

  if (auth.jwt() ->> 'is_anonymous') is distinct from 'false' then
    return jsonb_build_object('ok', false, 'error', 'GUEST_NOT_ALLOWED');
  end if;

  p_item_id := btrim(coalesce(p_item_id, ''));

  if char_length(p_item_id) = 0 or char_length(p_item_id) > 120 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  select item.category
  into v_category
  from public.shop_items as item
  where item.id = p_item_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'ITEM_NOT_FOUND');
  end if;

  if not exists (
    select 1
    from public.shop_owned_items as owned
    where owned.user_id = p_user_id
      and owned.item_id = p_item_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'ITEM_NOT_OWNED');
  end if;

  insert into public.shop_selections (
    user_id,
    selected_avatar_id,
    selected_frame_id,
    selected_table_design_id,
    updated_at
  )
  values (
    p_user_id,
    case when v_category = 'avatar' then p_item_id end,
    case when v_category = 'frame' then p_item_id end,
    case when v_category = 'table' then p_item_id end,
    now()
  )
  on conflict (user_id) do update
  set selected_avatar_id = case
        when v_category = 'avatar' then p_item_id
        else public.shop_selections.selected_avatar_id
      end,
      selected_frame_id = case
        when v_category = 'frame' then p_item_id
        else public.shop_selections.selected_frame_id
      end,
      selected_table_design_id = case
        when v_category = 'table' then p_item_id
        else public.shop_selections.selected_table_design_id
      end,
      updated_at = now()
  returning * into v_selection;

  return jsonb_build_object(
    'ok', true,
    'itemId', p_item_id,
    'category', v_category,
    'selectedAvatarId', v_selection.selected_avatar_id,
    'selectedFrameId', v_selection.selected_frame_id,
    'selectedTableDesignId', v_selection.selected_table_design_id
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', 'SELECTION_FAILED');
end;
$function$;

revoke all on function public.purchase_shop_item(uuid, text, text) from public, anon;
revoke all on function public.select_shop_item(uuid, text) from public, anon;
grant execute on function public.purchase_shop_item(uuid, text, text) to authenticated;
grant execute on function public.select_shop_item(uuid, text) to authenticated;

comment on function public.purchase_shop_item(uuid, text, text) is
  'Atomically validates and records an authenticated non-anonymous shop purchase.';
comment on function public.select_shop_item(uuid, text) is
  'Selects one already-owned cosmetic per category for an authenticated non-anonymous user.';
