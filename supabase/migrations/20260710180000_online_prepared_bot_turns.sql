-- Persistent, server-side prepared bot turns for Vercel/serverless online games.
-- This table stores only technical private game-state snapshots for the next bot
-- move. Browser clients must never read or write it directly.

create table if not exists public.online_prepared_bot_turns (
  game_id uuid not null references public.online_games(game_id) on delete cascade,
  expected_version integer not null check (expected_version >= 0),
  turn_key text not null,
  active_player_id text not null,
  schema_version integer not null check (schema_version > 0),
  prepared_state jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (game_id, expected_version, turn_key, active_player_id)
);

create index if not exists online_prepared_bot_turns_game_created_idx
  on public.online_prepared_bot_turns(game_id, created_at desc);

alter table public.online_prepared_bot_turns enable row level security;

revoke all on table public.online_prepared_bot_turns from anon;
revoke all on table public.online_prepared_bot_turns from authenticated;
grant select, insert, update, delete on table public.online_prepared_bot_turns to service_role;
