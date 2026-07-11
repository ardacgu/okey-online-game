-- Speeds up idempotency checks for online commands.
-- The application checks command_id before applying a command. The existing
-- primary key is scoped as (game_id, command_id), which does not help a lookup
-- by command_id alone as the command table grows over many online games.

create index if not exists online_game_commands_command_id_idx
  on public.online_game_commands(command_id);
