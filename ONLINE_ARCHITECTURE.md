# Online Architecture

This milestone keeps the online game server-authoritative and adds an optional Supabase-backed persistence, auth, and Realtime adapter. The default local mode remains InMemory so development works without external services.

## Boundaries

- The game engine in `src/game-engine` remains framework-free and owns all rule validation, including visible rack win validation.
- The online service in `src/online/application/online-game-service.ts` owns rooms, seats, authorization checks, command idempotency, version checks, and bot chaining.
- React pages and client components never mutate game state directly. They send commands to `/api/online/*` and render sanitized views.
- The repository interface in `src/online/repository/online-game-repository.ts` hides storage. `src/online/repository/repository-factory.ts` chooses InMemory or Supabase from `ONLINE_REPOSITORY_MODE`.
- Supabase-specific code is isolated in `src/lib/supabase`, `src/online/repository/supabase-online-game-repository.ts`, the Realtime hook, and SQL migrations.

## Rooms And Identity

Rooms have six-character codes from an alphabet that avoids ambiguous characters. In Memory mode, a signed development token identifies a local human player. The token is issued only outside production and is intended for local testing.

In Supabase mode, the browser uses anonymous Supabase Auth sessions. The server reads the session through `@supabase/ssr`, creates or updates a sanitized profile row, and disables the development identity route.

Room state includes host, members, four seats, status, and an optional game id. Host actions can add or remove bots and start the game when all four seats are occupied.

## Commands

Game commands are server-side objects with:

- `commandId` for idempotency
- `expectedVersion` for optimistic concurrency
- `playerId` from the verified token
- a command type: draw, take previous discard, discard, or discard and declare win
- for win declarations, the visible rack tile IDs and group boundaries

The service rejects duplicate, stale, unauthorized, non-active, or invalid commands before or during engine execution. Successful commands advance the stored version and append public events.

For Supabase storage, command persistence is atomic through `persist_online_game_command`. The RPC locks the game row, checks the expected version and duplicate `commandId`, updates room and game snapshots, persists the private authoritative state, appends signal-safe events, and returns a sanitized command result.

## Views

`createPlayerGameView()` returns one private hand: the viewer's own. Other hands are exposed only as counts. Draw pile order and tile values are never returned. Public discard tops, indicator tile, Okey tile, phase, active player, and last action are visible.

Hidden draw action summaries have their tile id removed before leaving the server. Bot events also avoid hidden tile ids.

Invalid visible win attempts are rejected without advancing the game version.

## Supabase Storage

The migration under `supabase/migrations` creates:

- `profiles`
- `online_rooms`
- `online_room_members`
- `online_games`
- `online_game_private_states`
- `online_game_commands`
- `online_game_events`

The private game state is stored separately from public room/game metadata. RLS policies allow room members to read public room, member, game, and event rows, while private states and command result rows are closed to regular clients. Server routes use the service role through the server-only admin client.

`src/types/supabase.ts` is a checked-in TypeScript contract matching the migration. It should be regenerated from a linked Supabase project before production use.

## Realtime

Realtime does not transport full game state. The client subscribes to private topics `room:<room-id>` and `game:<game-id>` and treats broadcast payloads as invalidation signals. On each signal, it refetches the authoritative API view.

The same client keeps a polling fallback. Polling remains important for Memory mode, temporary Realtime disconnects, and tabs that miss intermediate animation signals.

## Bots

Bots still use the existing framework-free strategy. After a human command, the service advances active bots until the next human turn or a finished game. Bot decisions receive only the bot-safe view from `src/bots/views.ts`.

## Repository Modes

- `memory`: uses the process-local repository and development identity.
- `supabase`: requires Supabase URL, publishable key, and secret key. Missing configuration fails fast.
- `auto`: uses Supabase when all required values exist. In development only, missing configuration falls back to Memory; production fails instead.

## Known Limits

- InMemory storage is not durable and is not multi-process safe.
- Supabase migration, RLS, and Realtime behavior need to be applied and audited against a real project before public use.
- Anonymous Supabase Auth is intentionally low-friction and does not yet include account linking, recovery, moderation, or abuse controls.
- The current Realtime stream is signal-only and does not preserve every intermediate animation event; it preserves authoritative state through refetch.
- There is no matchmaking, chat, moderation, or deployment setup.
