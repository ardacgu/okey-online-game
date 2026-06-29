create extension if not exists pgcrypto;

-- Online shop storage foundation.
-- This migration creates storage only. It does not implement purchases, coin
-- changes, inventory grants, API routes, UI actions, or selection RPCs.
--
-- Current profile schema:
--   public.profiles(user_id uuid primary key references auth.users(id))
-- There is no public.profiles(id), so all user-owned shop tables reference
-- public.profiles(user_id).

create table if not exists public.shop_items (
  id text primary key,
  name text not null,
  category text not null,
  rarity text not null,
  price integer not null default 0,
  available boolean not null default false,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_items_price_non_negative check (price >= 0),
  constraint shop_items_category_check check (category in ('avatar', 'frame', 'table')),
  constraint shop_items_rarity_check check (rarity in ('common', 'wood', 'bronze', 'silver', 'gold', 'diamond'))
);

create table if not exists public.shop_wallets (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  coin_balance integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_wallets_coin_balance_non_negative check (coin_balance >= 0)
);

create table if not exists public.shop_owned_items (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table if not exists public.shop_selections (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  selected_avatar_id text references public.shop_items(id) on delete restrict,
  selected_frame_id text references public.shop_items(id) on delete restrict,
  selected_table_design_id text references public.shop_items(id) on delete restrict,
  updated_at timestamptz not null default now()
);

comment on table public.shop_selections is
  'Future RPC/API must verify that selected shop items are owned by the user and match the expected category.';
comment on column public.shop_selections.selected_avatar_id is
  'Future RPC/API must verify ownership and category = avatar before writing.';
comment on column public.shop_selections.selected_frame_id is
  'Future RPC/API must verify ownership and category = frame before writing.';
comment on column public.shop_selections.selected_table_design_id is
  'Future RPC/API must verify ownership and category = table before writing.';

create table if not exists public.shop_purchase_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete restrict,
  request_id text not null,
  price_paid integer not null,
  created_at timestamptz not null default now(),
  constraint shop_purchase_transactions_price_paid_non_negative check (price_paid >= 0),
  constraint shop_purchase_transactions_user_request_unique unique (user_id, request_id)
);

create index if not exists shop_owned_items_item_id_idx
  on public.shop_owned_items(item_id);

create index if not exists shop_purchase_transactions_user_created_idx
  on public.shop_purchase_transactions(user_id, created_at desc);

create index if not exists shop_purchase_transactions_item_id_idx
  on public.shop_purchase_transactions(item_id);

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
    updated_at = now();

alter table public.shop_items enable row level security;
alter table public.shop_wallets enable row level security;
alter table public.shop_owned_items enable row level security;
alter table public.shop_selections enable row level security;
alter table public.shop_purchase_transactions enable row level security;

drop policy if exists "shop items are readable" on public.shop_items;
create policy "shop items are readable"
  on public.shop_items for select
  to anon, authenticated
  using (true);

drop policy if exists "shop wallets self read" on public.shop_wallets;
create policy "shop wallets self read"
  on public.shop_wallets for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "shop owned items self read" on public.shop_owned_items;
create policy "shop owned items self read"
  on public.shop_owned_items for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "shop selections self read" on public.shop_selections;
create policy "shop selections self read"
  on public.shop_selections for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "shop purchase transactions self read" on public.shop_purchase_transactions;
create policy "shop purchase transactions self read"
  on public.shop_purchase_transactions for select
  to authenticated
  using (user_id = auth.uid());

grant select on table public.shop_items to anon, authenticated;
grant select on table public.shop_wallets to authenticated;
grant select on table public.shop_owned_items to authenticated;
grant select on table public.shop_selections to authenticated;
grant select on table public.shop_purchase_transactions to authenticated;

grant select, insert, update, delete on table public.shop_items to service_role;
grant select, insert, update, delete on table public.shop_wallets to service_role;
grant select, insert, update, delete on table public.shop_owned_items to service_role;
grant select, insert, update, delete on table public.shop_selections to service_role;
grant select, insert, update, delete on table public.shop_purchase_transactions to service_role;

-- Future RPC/API TODOs:
-- - purchase_shop_item(p_item_id text, p_request_id text)
--   Must reject guests/anonymous users, verify the item exists and is available,
--   lock the wallet row, verify sufficient coins, prevent duplicate ownership,
--   deduct coins, insert ownership, and record an idempotent transaction atomically.
-- - select_shop_item(p_item_id text)
--   Must reject guests/anonymous users and verify ownership plus category before
--   updating public.shop_selections.
