-- Idempotent, server-side coin rewards for completed online games.

create table if not exists public.shop_coin_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  source_type text not null,
  source_id uuid not null,
  amount integer not null,
  created_at timestamptz not null default now(),
  constraint shop_coin_rewards_source_type_check check (source_type = 'online_game_win'),
  constraint shop_coin_rewards_amount_positive check (amount > 0),
  constraint shop_coin_rewards_source_unique unique (source_type, source_id)
);

create index if not exists shop_coin_rewards_user_created_idx
  on public.shop_coin_rewards(user_id, created_at desc);

alter table public.shop_coin_rewards enable row level security;

drop policy if exists "shop coin rewards self read" on public.shop_coin_rewards;
create policy "shop coin rewards self read"
  on public.shop_coin_rewards for select
  to authenticated
  using (user_id = auth.uid());

grant select on table public.shop_coin_rewards to authenticated;
grant select, insert, update, delete on table public.shop_coin_rewards to service_role;

create or replace function public.award_online_game_win_reward()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_reward_amount integer;
  v_reward_id uuid;
begin
  if new.status <> 'finished' or new.winner_id is null then
    return new;
  end if;

  select member.user_id
  into v_user_id
  from public.online_room_members as member
  join auth.users as auth_user on auth_user.id = member.user_id
  join public.profiles as profile on profile.user_id = member.user_id
  where member.room_id = new.room_id
    and member.member_id = new.winner_id
    and member.member_type = 'human'
    and auth_user.is_anonymous = false;

  -- Bot winners, anonymous guests, and users without a durable profile do not
  -- receive persistent currency.
  if v_user_id is null then
    return new;
  end if;

  v_reward_amount := case
    when exists (
      select 1
      from public.online_room_members as member
      where member.room_id = new.room_id
        and member.member_type = 'bot'
    ) then 50
    else 75
  end;

  insert into public.shop_coin_rewards (user_id, source_type, source_id, amount)
  values (v_user_id, 'online_game_win', new.game_id, v_reward_amount)
  on conflict (source_type, source_id) do nothing
  returning id into v_reward_id;

  -- A missing returned id means this game was already rewarded.
  if v_reward_id is null then
    return new;
  end if;

  insert into public.shop_wallets (user_id, coin_balance)
  values (v_user_id, 0)
  on conflict (user_id) do nothing;

  update public.shop_wallets
  set coin_balance = coin_balance + v_reward_amount,
      updated_at = now()
  where user_id = v_user_id;

  return new;
end;
$function$;

drop trigger if exists online_games_award_win_reward on public.online_games;
create trigger online_games_award_win_reward
after update of status, winner_id on public.online_games
for each row execute function public.award_online_game_win_reward();

revoke all on function public.award_online_game_win_reward() from public, anon, authenticated;
grant execute on function public.award_online_game_win_reward() to service_role;

comment on table public.shop_coin_rewards is
  'Idempotent server-created coin ledger. One online_game_win reward exists per game.';
