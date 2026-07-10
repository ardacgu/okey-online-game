-- Online runtime cleanup for service-role/admin scheduled jobs.
--
-- This function only touches volatile online room/game runtime tables:
--   online_rooms, online_room_members, online_games,
--   online_game_private_states, online_game_commands, online_game_events.
--
-- It intentionally never deletes profiles, wallets, shop purchases, inventory,
-- selections, rewards, admin coin logs, ban logs, or account deletion logs.

create or replace function public.cleanup_online_runtime_data(
  p_empty_room_retention interval default interval '6 hours',
  p_inactive_room_retention interval default interval '24 hours',
  p_finished_game_retention interval default interval '7 days'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cleanup_now timestamptz := timezone('utc', now());
  deleted_room_count integer := 0;
  deleted_game_count integer := 0;
  deleted_private_state_count integer := 0;
  deleted_command_count integer := 0;
  deleted_event_count integer := 0;
  cleanup_room_ids uuid[];
  cleanup_game_ids uuid[];
begin
  select coalesce(array_agg(room.room_id), array[]::uuid[])
  into cleanup_room_ids
  from public.online_rooms as room
  where room.status not in ('playing', 'starting')
    and not exists (
      select 1
      from public.online_room_members as member
      where member.room_id = room.room_id
        and member.member_type = 'human'
        and member.connected = true
    )
    and (
      (
        room.status = 'waiting'
        and room.current_game_id is null
        and not exists (
          select 1 from public.online_room_members as member where member.room_id = room.room_id
        )
        and room.updated_at <= cleanup_now - p_empty_room_retention
      )
      or (
        room.updated_at <= cleanup_now - p_inactive_room_retention
      )
    );

  select coalesce(array_agg(game.game_id), array[]::uuid[])
  into cleanup_game_ids
  from public.online_games as game
  where game.status = 'finished'
    and game.updated_at <= cleanup_now - p_finished_game_retention
    and not exists (
      select 1
      from public.online_rooms as room
      where room.current_game_id = game.game_id
    )
    and not (game.room_id = any(cleanup_room_ids));

  delete from public.online_game_events
  where game_id = any(cleanup_game_ids);
  get diagnostics deleted_event_count = row_count;

  delete from public.online_game_commands
  where game_id = any(cleanup_game_ids);
  get diagnostics deleted_command_count = row_count;

  delete from public.online_game_private_states
  where game_id = any(cleanup_game_ids);
  get diagnostics deleted_private_state_count = row_count;

  delete from public.online_games
  where game_id = any(cleanup_game_ids);
  get diagnostics deleted_game_count = row_count;

  delete from public.online_rooms
  where room_id = any(cleanup_room_ids);
  get diagnostics deleted_room_count = row_count;

  return jsonb_build_object(
    'deletedRoomCount', deleted_room_count,
    'deletedGameCount', deleted_game_count,
    'deletedPrivateStateCount', deleted_private_state_count,
    'deletedCommandCount', deleted_command_count,
    'deletedEventCount', deleted_event_count,
    'retention', jsonb_build_object(
      'emptyRooms', p_empty_room_retention::text,
      'inactiveRooms', p_inactive_room_retention::text,
      'finishedGames', p_finished_game_retention::text
    )
  );
end;
$$;

revoke all on function public.cleanup_online_runtime_data(interval, interval, interval) from public, anon, authenticated;
grant execute on function public.cleanup_online_runtime_data(interval, interval, interval) to service_role;

comment on function public.cleanup_online_runtime_data(interval, interval, interval) is
  'Service-role only cleanup for old online room/game runtime data. Does not touch profiles, wallets, shop, reward, admin, ban, or account deletion audit tables.';
