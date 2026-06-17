create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.online_rooms (
  room_id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[A-Z0-9]{6,8}$'),
  status text not null check (status in ('waiting', 'starting', 'playing', 'finished', 'closed')),
  host_member_id text,
  default_bot_difficulty text check (default_bot_difficulty is null or default_bot_difficulty in ('easy', 'medium', 'hard')),
  current_game_id uuid,
  expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.online_room_members (
  room_id uuid not null references public.online_rooms(room_id) on delete cascade,
  member_id text not null,
  user_id uuid references auth.users(id) on delete cascade,
  bot_key text,
  seat_index integer check (seat_index between 0 and 3),
  member_type text not null check (member_type in ('human', 'bot')),
  display_name text not null check (char_length(display_name) between 1 and 32),
  connected boolean not null default true,
  bot_difficulty text check (bot_difficulty is null or bot_difficulty in ('easy', 'medium', 'hard')),
  joined_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz not null default timezone('utc', now()),
  primary key (room_id, member_id),
  check (
    (member_type = 'human' and user_id is not null and bot_key is null)
    or (member_type = 'bot' and user_id is null and bot_key is not null)
  )
);

create unique index if not exists online_room_members_room_seat_idx
  on public.online_room_members(room_id, seat_index)
  where seat_index is not null;

create unique index if not exists online_room_members_one_human_per_room_idx
  on public.online_room_members(room_id, user_id)
  where user_id is not null;

create table if not exists public.online_games (
  game_id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.online_rooms(room_id) on delete cascade,
  status text not null check (status in ('notStarted', 'active', 'finished')),
  version integer not null check (version >= 0),
  active_player_id text,
  public_metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  finish_reason text,
  winner_id text,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.online_rooms
  add constraint online_rooms_current_game_fk
  foreign key (current_game_id) references public.online_games(game_id)
  deferrable initially deferred;

create table if not exists public.online_game_private_states (
  game_id uuid primary key references public.online_games(game_id) on delete cascade,
  schema_version integer not null check (schema_version > 0),
  state jsonb not null,
  version integer not null check (version >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.online_game_commands (
  game_id uuid not null references public.online_games(game_id) on delete cascade,
  command_id text not null,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  command_type text not null check (command_type in ('drawFromPile', 'takePreviousDiscard', 'discardTile', 'discardAndDeclareWin')),
  expected_version integer not null check (expected_version >= 0),
  resulting_version integer check (resulting_version is null or resulting_version >= 0),
  status text not null check (status in ('applied', 'duplicate', 'rejected')),
  sanitized_result jsonb,
  error_code text,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (game_id, command_id)
);

create table if not exists public.online_game_events (
  event_id uuid primary key default gen_random_uuid(),
  game_id uuid references public.online_games(game_id) on delete cascade,
  room_id uuid not null references public.online_rooms(room_id) on delete cascade,
  version integer not null check (version >= 0),
  event_type text not null check (
    event_type in (
      'roomCreated',
      'playerJoined',
      'playerLeft',
      'botAdded',
      'botRemoved',
      'gameStarted',
      'playerDrew',
      'playerTookDiscard',
      'playerDiscarded',
      'playerWon',
      'gameEnded'
    )
  ),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists online_rooms_code_idx on public.online_rooms(room_code);
create index if not exists online_room_members_room_idx on public.online_room_members(room_id);
create index if not exists online_room_members_user_idx on public.online_room_members(user_id) where user_id is not null;
create index if not exists online_games_room_idx on public.online_games(room_id);
create index if not exists online_games_version_idx on public.online_games(game_id, version);
create index if not exists online_private_state_version_idx on public.online_game_private_states(game_id, version);
create index if not exists online_commands_game_created_idx on public.online_game_commands(game_id, created_at desc);
create index if not exists online_events_game_version_idx on public.online_game_events(game_id, version);
create index if not exists online_events_room_version_idx on public.online_game_events(room_id, version);

alter table public.profiles enable row level security;
alter table public.online_rooms enable row level security;
alter table public.online_room_members enable row level security;
alter table public.online_games enable row level security;
alter table public.online_game_private_states enable row level security;
alter table public.online_game_commands enable row level security;
alter table public.online_game_events enable row level security;

create or replace function public.is_room_member(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.online_room_members m
    where m.room_id = target_room_id
      and m.user_id = auth.uid()
      and m.member_type = 'human'
  );
$$;

create or replace function public.is_game_member(target_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.online_games g
    join public.online_room_members m on m.room_id = g.room_id
    where g.game_id = target_game_id
      and m.user_id = auth.uid()
      and m.member_type = 'human'
  );
$$;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read"
  on public.profiles for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "profiles self write" on public.profiles;
create policy "profiles self write"
  on public.profiles for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update"
  on public.profiles for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "room members can read rooms" on public.online_rooms;
create policy "room members can read rooms"
  on public.online_rooms for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "room members can read members" on public.online_room_members;
create policy "room members can read members"
  on public.online_room_members for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "room members can read games" on public.online_games;
create policy "room members can read games"
  on public.online_games for select
  to authenticated
  using (public.is_room_member(room_id));

drop policy if exists "no browser private state reads" on public.online_game_private_states;
create policy "no browser private state reads"
  on public.online_game_private_states for select
  to authenticated
  using (false);

drop policy if exists "no browser command reads" on public.online_game_commands;
create policy "no browser command reads"
  on public.online_game_commands for select
  to authenticated
  using (false);

drop policy if exists "game members can read public events" on public.online_game_events;
create policy "game members can read public events"
  on public.online_game_events for select
  to authenticated
  using (public.is_room_member(room_id));

create or replace function public.broadcast_room_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_room uuid;
begin
  target_room := coalesce(new.room_id, old.room_id);

  perform realtime.broadcast_changes(
    'room:' || target_room::text,
    'online_update',
    tg_op,
    tg_table_name,
    tg_table_schema,
    jsonb_build_object('roomId', target_room, 'eventType', tg_table_name, 'version', extract(epoch from timezone('utc', now()))::integer),
    '{}'::jsonb
  );

  return coalesce(new, old);
end;
$$;

create or replace function public.broadcast_game_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform realtime.broadcast_changes(
    'game:' || new.game_id::text,
    'online_update',
    tg_op,
    tg_table_name,
    tg_table_schema,
    jsonb_build_object('gameId', new.game_id, 'roomId', new.room_id, 'eventType', tg_table_name, 'version', new.version, 'createdAt', timezone('utc', now())),
    '{}'::jsonb
  );

  return new;
end;
$$;

create or replace function public.broadcast_game_event_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.game_id is not null then
    perform realtime.broadcast_changes(
      'game:' || new.game_id::text,
      'online_update',
      tg_op,
      tg_table_name,
      tg_table_schema,
      jsonb_build_object('gameId', new.game_id, 'roomId', new.room_id, 'eventType', new.event_type, 'version', new.version, 'createdAt', new.created_at),
      '{}'::jsonb
    );
  end if;

  perform realtime.broadcast_changes(
    'room:' || new.room_id::text,
    'online_update',
    tg_op,
    tg_table_name,
    tg_table_schema,
    jsonb_build_object('roomId', new.room_id, 'eventType', new.event_type, 'version', new.version, 'createdAt', new.created_at),
    '{}'::jsonb
  );

  return new;
end;
$$;

drop trigger if exists online_rooms_broadcast on public.online_rooms;
create trigger online_rooms_broadcast
after insert or update on public.online_rooms
for each row execute function public.broadcast_room_signal();

drop trigger if exists online_room_members_broadcast on public.online_room_members;
create trigger online_room_members_broadcast
after insert or update or delete on public.online_room_members
for each row execute function public.broadcast_room_signal();

drop trigger if exists online_games_broadcast on public.online_games;
create trigger online_games_broadcast
after insert or update on public.online_games
for each row execute function public.broadcast_game_signal();

drop trigger if exists online_events_broadcast on public.online_game_events;
create trigger online_events_broadcast
after insert on public.online_game_events
for each row execute function public.broadcast_game_event_signal();

alter table realtime.messages enable row level security;

drop policy if exists "room private channel members only" on realtime.messages;
create policy "room private channel members only"
  on realtime.messages for select
  to authenticated
  using (
    extension = 'broadcast'
    and split_part(topic, ':', 1) = 'room'
    and public.is_room_member(split_part(topic, ':', 2)::uuid)
  );

drop policy if exists "game private channel members only" on realtime.messages;
create policy "game private channel members only"
  on realtime.messages for select
  to authenticated
  using (
    extension = 'broadcast'
    and split_part(topic, ':', 1) = 'game'
    and public.is_game_member(split_part(topic, ':', 2)::uuid)
  );

create or replace function public.persist_online_game_command(
  p_game_id uuid,
  p_command_id text,
  p_actor_user_id uuid,
  p_command_type text,
  p_expected_version integer,
  p_resulting_version integer,
  p_private_state jsonb,
  p_private_schema_version integer,
  p_room_patch jsonb,
  p_game_patch jsonb,
  p_sanitized_result jsonb,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_game public.online_games%rowtype;
  existing_command public.online_game_commands%rowtype;
  event_item jsonb;
begin
  select *
  into existing_command
  from public.online_game_commands
  where game_id = p_game_id and command_id = p_command_id;

  if found then
    return coalesce(existing_command.sanitized_result, '{}'::jsonb) || jsonb_build_object('duplicate', true);
  end if;

  select *
  into current_game
  from public.online_games
  where game_id = p_game_id
  for update;

  if not found then
    raise exception 'game_not_found' using errcode = 'P0002';
  end if;

  if current_game.version <> p_expected_version then
    raise exception 'version_conflict' using errcode = '40001';
  end if;

  update public.online_rooms
  set status = coalesce(p_room_patch->>'status', status),
      current_game_id = nullif(p_room_patch->>'current_game_id', '')::uuid,
      updated_at = timezone('utc', now())
  where room_id = (p_room_patch->>'room_id')::uuid;

  update public.online_games
  set status = p_game_patch->>'status',
      version = p_resulting_version,
      active_player_id = p_game_patch->>'active_player_id',
      public_metadata = coalesce(p_game_patch->'public_metadata', '{}'::jsonb),
      ended_at = nullif(p_game_patch->>'ended_at', '')::timestamptz,
      finish_reason = p_game_patch->>'finish_reason',
      winner_id = p_game_patch->>'winner_id',
      updated_at = timezone('utc', now())
  where game_id = p_game_id;

  update public.online_game_private_states
  set schema_version = p_private_schema_version,
      state = p_private_state,
      version = p_resulting_version,
      updated_at = timezone('utc', now())
  where game_id = p_game_id;

  insert into public.online_game_commands (
    game_id,
    command_id,
    actor_user_id,
    command_type,
    expected_version,
    resulting_version,
    status,
    sanitized_result,
    error_code
  )
  values (
    p_game_id,
    p_command_id,
    p_actor_user_id,
    p_command_type,
    p_expected_version,
    p_resulting_version,
    'applied',
    p_sanitized_result,
    null
  );

  for event_item in select * from jsonb_array_elements(p_events)
  loop
    insert into public.online_game_events (
      event_id,
      room_id,
      game_id,
      version,
      event_type,
      payload,
      created_at
    )
    values (
      (event_item->>'event_id')::uuid,
      (event_item->>'room_id')::uuid,
      nullif(event_item->>'game_id', '')::uuid,
      (event_item->>'version')::integer,
      event_item->>'event_type',
      coalesce(event_item->'payload', '{}'::jsonb),
      coalesce((event_item->>'created_at')::timestamptz, timezone('utc', now()))
    );
  end loop;

  return p_sanitized_result;
end;
$$;

create or replace function public.close_empty_waiting_rooms(p_older_than interval default interval '2 hours')
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  closed_count integer;
begin
  update public.online_rooms r
  set status = 'closed',
      updated_at = timezone('utc', now())
  where r.status = 'waiting'
    and r.updated_at < timezone('utc', now()) - p_older_than
    and not exists (
      select 1 from public.online_room_members m where m.room_id = r.room_id and m.member_type = 'human'
    );

  get diagnostics closed_count = row_count;
  return closed_count;
end;
$$;
