-- ONLINE SHOP PURCHASE RPC DRAFT ONLY
--
-- DO NOT place this file in supabase/migrations yet.
-- DO NOT execute it locally or remotely without explicit approval.
--
-- Reviewed schema source:
--   supabase/migrations/20260629000000_online_shop_storage.sql
--
-- Security rules:
-- - The browser supplies only itemId and requestId as purchase intent.
-- - Never accept a price, coin balance, ownership claim, or availability flag
--   from the frontend.
-- - The price comes from public.shop_items.
-- - Coin deduction and ownership writes happen only inside this transaction.
-- - Anonymous Supabase users must never buy.
-- - A Service Role key must never be exposed to browser code.
--
-- This draft prefers a user-JWT invocation. p_user_id is retained to match the
-- prepared TypeScript repository boundary, but it must equal auth.uid(). A
-- safer final signature may omit p_user_id and derive it only from auth.uid().
-- A separate Service-Role invocation model would require a distinct security
-- review and must remain server-only.
--
-- The current TypeScript repository expects ShopPurchaseSuccess containing a
-- complete ShopReadModel. This draft returns an atomic raw JSONB purchase
-- result. A future server-side invoker must map a successful RPC result and a
-- fresh sanitized shop read into { ok: true, shop: ShopReadModel }.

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
  v_authenticated_user_id uuid;
  v_anonymous_claim text;
  v_item public.shop_items%rowtype;
  v_existing_transaction public.shop_purchase_transactions%rowtype;
  v_coin_balance integer;
  v_owned_item_ids jsonb;
begin
  -- Request validation mirrors the current 120-character TypeScript limit.
  if p_user_id is null
    or p_item_id is null
    or char_length(btrim(p_item_id)) = 0
    or char_length(btrim(p_item_id)) > 120
    or p_request_id is null
    or char_length(btrim(p_request_id)) = 0
    or char_length(btrim(p_request_id)) > 120
  then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  p_item_id := btrim(p_item_id);
  p_request_id := btrim(p_request_id);

  -- Identity is authoritative only when it matches the authenticated JWT.
  v_authenticated_user_id := auth.uid();

  if v_authenticated_user_id is null or v_authenticated_user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHENTICATED');
  end if;

  -- TODO before implementation: verify the exact anonymous claim path against
  -- the locally installed Supabase Auth version. Missing/unknown fails closed.
  v_anonymous_claim := auth.jwt() ->> 'is_anonymous';

  if v_anonymous_claim is distinct from 'false' then
    return jsonb_build_object('ok', false, 'error', 'GUEST_NOT_ALLOWED');
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    where profile.user_id = p_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- Serialize retries for this user/request pair before checking idempotency.
  -- A hash collision can only cause additional blocking, not data corruption.
  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id::text || ':' || p_request_id, 0)
  );

  select purchase_tx.*
  into v_existing_transaction
  from public.shop_purchase_transactions as purchase_tx
  where purchase_tx.user_id = p_user_id
    and purchase_tx.request_id = p_request_id;

  if found then
    if v_existing_transaction.item_id <> p_item_id then
      return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
    end if;

    -- Stable replay: the original item and price are returned and no mutation
    -- occurs. coinBalance and ownedItemIds are current sanitized state; exact
    -- byte-for-byte replay would require a stored response snapshot.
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

  -- Price and availability are always read from the authoritative catalog.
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

  -- Lock the wallet so concurrent purchases by the same user cannot spend the
  -- same balance. Missing-wallet initialization policy must be decided before
  -- this draft becomes a migration; this draft treats it as zero balance.
  select wallet.coin_balance
  into v_coin_balance
  from public.shop_wallets as wallet
  where wallet.user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_ENOUGH_COINS');
  end if;

  -- Recheck request idempotency after the user wallet lock. This complements
  -- the advisory request lock and the existing unique (user_id, request_id).
  select purchase_tx.*
  into v_existing_transaction
  from public.shop_purchase_transactions as purchase_tx
  where purchase_tx.user_id = p_user_id
    and purchase_tx.request_id = p_request_id;

  if found then
    if v_existing_transaction.item_id <> p_item_id then
      return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
    end if;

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
      'coinBalance', v_coin_balance,
      'ownedItemIds', v_owned_item_ids
    );
  end if;

  if exists (
    select 1
    from public.shop_owned_items as owned
    where owned.user_id = p_user_id
      and owned.item_id = p_item_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_OWNED');
  end if;

  if v_coin_balance < v_item.price then
    return jsonb_build_object('ok', false, 'error', 'NOT_ENOUGH_COINS');
  end if;

  -- All following writes must commit or roll back together.
  update public.shop_wallets as wallet
  set coin_balance = wallet.coin_balance - v_item.price,
      updated_at = now()
  where wallet.user_id = p_user_id
    and wallet.coin_balance >= v_item.price
  returning wallet.coin_balance into v_coin_balance;

  if not found then
    -- Defensive guard even though the wallet row is locked.
    return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
  end if;

  insert into public.shop_owned_items (user_id, item_id)
  values (p_user_id, p_item_id);

  insert into public.shop_purchase_transactions (
    user_id,
    item_id,
    request_id,
    price_paid
  )
  values (
    p_user_id,
    p_item_id,
    p_request_id,
    v_item.price
  );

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
    -- Any writes in this PL/pgSQL exception block are rolled back before this
    -- handler runs. A final implementation should resolve known constraint
    -- races to a stable replay or PURCHASE_CONFLICT where possible.
    return jsonb_build_object('ok', false, 'error', 'PURCHASE_CONFLICT');
  when others then
    -- Never expose SQLSTATE, table names, constraints, or internal messages to
    -- the browser. Server-side trace logging must also exclude secrets/tokens.
    return jsonb_build_object('ok', false, 'error', 'SERVER_ERROR');
end;
$function$;

-- Planned permission hardening. Keep commented until the invocation model and
-- anonymous-claim behavior have been verified locally.
-- revoke all on function public.purchase_shop_item(uuid, text, text) from public;
-- revoke all on function public.purchase_shop_item(uuid, text, text) from anon;
-- grant execute on function public.purchase_shop_item(uuid, text, text) to authenticated;

-- Existing schema protections relied on by this draft:
-- - public.shop_items.price >= 0
-- - public.shop_wallets.coin_balance >= 0
-- - public.shop_owned_items primary key (user_id, item_id)
-- - public.shop_purchase_transactions unique (user_id, request_id)
-- - all user-owned foreign keys reference public.profiles(user_id)
--
-- Before promotion to a migration, test at least:
-- - missing session, anonymous session, and mismatched p_user_id
-- - missing/unknown is_anonymous claim (must fail closed)
-- - missing item, unavailable item, missing wallet, owned item, low balance
-- - same request retry, request/item conflict, concurrent equal requests
-- - concurrent different purchases against one wallet
-- - rollback after each possible write failure
-- - RLS/execute grants and absence of direct client writes
