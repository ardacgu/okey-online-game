grant select, insert, update on table public.profiles to service_role;

grant select, insert, update, delete on table public.online_rooms to service_role;
grant select, insert, update, delete on table public.online_room_members to service_role;
grant select, insert, update, delete on table public.online_games to service_role;
grant select, insert, update, delete on table public.online_game_private_states to service_role;
grant select, insert, update, delete on table public.online_game_commands to service_role;
grant select, insert, update, delete on table public.online_game_events to service_role;

grant execute on function public.persist_online_game_command(
  uuid,
  text,
  uuid,
  text,
  integer,
  integer,
  jsonb,
  integer,
  jsonb,
  jsonb,
  jsonb,
  jsonb
) to service_role;

grant execute on function public.close_empty_waiting_rooms(interval) to service_role;
