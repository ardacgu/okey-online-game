-- DRAFT ONLY.
-- Do not run directly.
-- Not a Supabase migration yet.
--
-- Purpose:
--   Technical SQL draft for a future Online Shop storage migration.
--   This file documents a possible schema, RLS shape, RPC direction, and seed data.
--
-- Scope guard:
--   - Keep this file outside supabase/migrations.
--   - Do not apply this SQL before a dedicated migration review.
--   - Do not expose direct client writes for coins, owned items, or purchases.
--   - Keep purchases and selection writes behind validated server-side RPC/API code.
--
-- Existing-project note:
--   The current profiles table uses:
--     public.profiles(user_id uuid primary key references auth.users(id))
--   Therefore this draft uses profile_id columns that reference public.profiles(user_id).
--   If a future profiles(id) surrogate key is introduced, these references must be
--   reviewed before creating a real migration.

-- Existing migrations already create pgcrypto for gen_random_uuid().
-- A future real migration should keep extension handling idempotent.
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Catalog: authoritative shop item data
-- ---------------------------------------------------------------------------
create table if not exists public.shop_items (
  id text primary key,
  name text not null,
  category text not null,
  rarity text not null,
  price integer not null default 0,
  available boolean not null default false,
  description text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint shop_items_price_non_negative check (price >= 0),
  constraint shop_items_category_check check (category in ('avatar', 'frame', 'table')),
  constraint shop_items_rarity_check check (rarity in ('common', 'wood', 'bronze', 'silver', 'gold', 'diamond'))
);

comment on table public.shop_items is
  'DRAFT: authoritative Online Shop catalog. Browser clients may read this later, but must never write catalog data.';
comment on column public.shop_items.available is
  'DRAFT: false means the item cannot be bought or newly selected. Initial seed keeps every item unavailable.';

-- ---------------------------------------------------------------------------
-- Wallet: one non-negative coin balance per permanent profile
-- ---------------------------------------------------------------------------
create table if not exists public.shop_wallets (
  profile_id uuid primary key references public.profiles(user_id) on delete cascade,
  coin_balance integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint shop_wallets_coin_balance_non_negative check (coin_balance >= 0)
);

comment on table public.shop_wallets is
  'DRAFT: one wallet per permanent profile. Coin changes must be server-side and atomic, never direct browser writes.';

-- ---------------------------------------------------------------------------
-- Ownership: normalized item inventory
-- ---------------------------------------------------------------------------
create table if not exists public.shop_owned_items (
  profile_id uuid not null references public.profiles(user_id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (profile_id, item_id)
);

comment on table public.shop_owned_items is
  'DRAFT: normalized item ownership. The primary key prevents duplicate ownership rows.';

create index if not exists shop_owned_items_item_id_idx
  on public.shop_owned_items(item_id);

-- ---------------------------------------------------------------------------
-- Active cosmetic selections
-- ---------------------------------------------------------------------------
create table if not exists public.shop_selections (
  profile_id uuid primary key references public.profiles(user_id) on delete cascade,
  selected_avatar_id text references public.shop_items(id) on delete set null,
  selected_frame_id text references public.shop_items(id) on delete set null,
  selected_table_design_id text references public.shop_items(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.shop_selections is
  'DRAFT: active shop selections. A future RPC must verify ownership, availability, and the correct category before writing.';
comment on column public.shop_selections.selected_avatar_id is
  'DRAFT: must reference an owned shop_items row with category = avatar before being accepted by RPC.';
comment on column public.shop_selections.selected_frame_id is
  'DRAFT: must reference an owned shop_items row with category = frame before being accepted by RPC.';
comment on column public.shop_selections.selected_table_design_id is
  'DRAFT: must reference an owned shop_items row with category = table before being accepted by RPC.';

-- ---------------------------------------------------------------------------
-- Purchase audit and idempotency
-- ---------------------------------------------------------------------------
create table if not exists public.shop_purchase_transactions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(user_id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete restrict,
  request_id text not null,
  price_paid integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint shop_purchase_transactions_price_paid_non_negative check (price_paid >= 0),
  constraint shop_purchase_transactions_profile_request_unique unique (profile_id, request_id)
);

comment on table public.shop_purchase_transactions is
  'DRAFT: idempotency and audit trail for future purchases. Browser clients must not insert rows directly.';
comment on column public.shop_purchase_transactions.request_id is
  'DRAFT: client-generated idempotency key. A retry with the same profile_id/request_id must not charge twice.';

create index if not exists shop_purchase_transactions_profile_created_idx
  on public.shop_purchase_transactions(profile_id, created_at desc);
create index if not exists shop_purchase_transactions_item_id_idx
  on public.shop_purchase_transactions(item_id);

-- ---------------------------------------------------------------------------
-- Row Level Security draft
-- ---------------------------------------------------------------------------
alter table public.shop_items enable row level security;
alter table public.shop_wallets enable row level security;
alter table public.shop_owned_items enable row level security;
alter table public.shop_selections enable row level security;
alter table public.shop_purchase_transactions enable row level security;

-- Catalog reads:
--   Public catalog data can be readable by anon/authenticated users if the future
--   UI loads it from Supabase. Catalog writes must remain server/admin-only.
drop policy if exists "shop items are readable" on public.shop_items;
create policy "shop items are readable"
  on public.shop_items for select
  to anon, authenticated
  using (true);

-- Wallet reads:
--   Users may read only their own wallet. There is intentionally no insert/update/
--   delete policy here; coin writes should happen through trusted server-side RPC.
drop policy if exists "shop wallets self read" on public.shop_wallets;
create policy "shop wallets self read"
  on public.shop_wallets for select
  to authenticated
  using (profile_id = auth.uid());

-- Ownership reads:
--   Users may read only their own owned items. There is intentionally no direct
--   browser write policy.
drop policy if exists "shop owned items self read" on public.shop_owned_items;
create policy "shop owned items self read"
  on public.shop_owned_items for select
  to authenticated
  using (profile_id = auth.uid());

-- Selection reads:
--   Users may read only their own selections.
--   Direct writes should preferably stay closed and be handled by select_shop_item().
--   If direct writes are ever allowed, they must be constrained very carefully.
drop policy if exists "shop selections self read" on public.shop_selections;
create policy "shop selections self read"
  on public.shop_selections for select
  to authenticated
  using (profile_id = auth.uid());

-- Purchase transaction reads:
--   Users may read only their own purchase audit rows. There is intentionally no
--   direct browser insert/update/delete policy.
drop policy if exists "shop purchase transactions self read" on public.shop_purchase_transactions;
create policy "shop purchase transactions self read"
  on public.shop_purchase_transactions for select
  to authenticated
  using (profile_id = auth.uid());

-- Privilege draft:
--   A real migration should explicitly review grants. The exact default privileges
--   in the Supabase project must be checked locally before applying.
--
--   Suggested intent:
--     - anon/authenticated: select on public.shop_items
--     - authenticated: select own rows via RLS on wallet, owned items, selections,
--       and transactions
--     - no direct client insert/update/delete on wallet, ownership, or transactions
--     - service_role or SECURITY DEFINER RPC: controlled writes only
--
-- Example draft only:
-- revoke insert, update, delete on public.shop_items from anon, authenticated;
-- revoke insert, update, delete on public.shop_wallets from anon, authenticated;
-- revoke insert, update, delete on public.shop_owned_items from anon, authenticated;
-- revoke insert, update, delete on public.shop_purchase_transactions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC draft comments only
-- ---------------------------------------------------------------------------
-- Future RPC: public.purchase_shop_item(p_item_id text, p_request_id text)
--
-- Required behavior:
--   1. Use auth.uid(); never trust a profile/user id parameter from the browser.
--   2. Reject missing sessions.
--   3. Reject Supabase anonymous/guest users explicitly. Note: anon sessions may
--      still have role authenticated, so role checks alone are not sufficient.
--   4. Look up public.shop_items by p_item_id.
--   5. Require item.available = true.
--   6. Require the user does not already own the item.
--   7. Require the wallet row exists, or create it idempotently with 0 coins before
--      checking affordability.
--   8. Lock the wallet row with FOR UPDATE.
--   9. Require wallet.coin_balance >= item.price.
--   10. Insert or read public.shop_purchase_transactions by (profile_id, request_id)
--       so retries/double-clicks cannot charge twice.
--   11. Deduct coins and insert public.shop_owned_items in the same transaction.
--   12. Return only a sanitized result, for example the new coin balance and item id.
--
-- Important:
--   Coin balance, price, availability, and ownership must be authoritative in the
--   database. Browser values are display data only.

-- Future RPC: public.select_shop_item(p_item_id text)
--
-- Required behavior:
--   1. Use auth.uid(); never trust a profile/user id parameter from the browser.
--   2. Reject missing sessions and anonymous/guest users.
--   3. Look up public.shop_items by p_item_id.
--   4. Require the item is owned by this profile.
--   5. Require the item has the correct category for the updated selection field.
--   6. Prefer requiring item.available = true unless there is a deliberate legacy
--      exception for already-owned retired cosmetics.
--   7. Upsert only the caller's public.shop_selections row.
--   8. Return only a sanitized selection model.

-- ---------------------------------------------------------------------------
-- Seed draft for current static catalog
-- ---------------------------------------------------------------------------
-- All items are intentionally seeded with available = false first.
-- This keeps the schema safe even if a future read model is connected before
-- purchase UI or purchase RPCs are ready.
insert into public.shop_items (id, name, category, rarity, price, available)
values
  ('avatar-simit', 'Simit', 'avatar', 'wood', 0, false),
  ('avatar-lahmacun', 'Lahmacun', 'avatar', 'bronze', 250, false),
  ('avatar-doner', 'Döner', 'avatar', 'silver', 500, false),
  ('avatar-baklava', 'Baklava', 'avatar', 'gold', 1000, false),
  ('avatar-cay', 'Çay', 'avatar', 'diamond', 2000, false),
  ('frame-wood', 'Holz', 'frame', 'wood', 0, false),
  ('frame-bronze', 'Bronze', 'frame', 'bronze', 250, false),
  ('frame-silver', 'Silber', 'frame', 'silver', 500, false),
  ('frame-gold', 'Gold', 'frame', 'gold', 1000, false),
  ('frame-diamond', 'Diamant', 'frame', 'diamond', 2000, false),
  ('table-classic', 'Klassisch', 'table', 'common', 0, false),
  ('table-turkish-cafe', 'Türkisches Café', 'table', 'bronze', 500, false),
  ('table-bazaar', 'Bazaar', 'table', 'gold', 1200, false),
  ('table-istanbul', 'Istanbul', 'table', 'diamond', 2000, false)
on conflict (id) do update
set name = excluded.name,
    category = excluded.category,
    rarity = excluded.rarity,
    price = excluded.price,
    available = false,
    updated_at = timezone('utc', now());

-- Open review points before turning this draft into a real migration:
--   - Confirm whether future shop tables should reference public.profiles(user_id)
--     as drafted here, or a future public.profiles(id) if the profile model changes.
--   - Confirm the Supabase anonymous-user claim/check used by RPCs to reject guests.
--   - Decide whether shop_items should be readable by anon, authenticated, or only
--     through a server-side read model.
--   - Decide whether retired but already-owned items may remain selectable after
--     available is set back to false.
--   - Add migration tests for RLS, duplicate request_id retries, double-click buys,
--     insufficient coins, duplicate ownership, and category-safe selections.
