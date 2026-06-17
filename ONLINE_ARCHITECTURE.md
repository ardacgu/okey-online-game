# Online Architecture

This milestone adds a local, server-authoritative online scaffold without external providers.

## Boundaries

- The game engine in `src/game-engine` remains framework-free and owns all rule validation, including visible rack win validation.
- The online service in `src/online/application/online-game-service.ts` owns rooms, seats, authorization checks, command idempotency, version checks, and bot chaining.
- React pages and client components never mutate game state directly. They send commands to `/api/online/*` and render sanitized views.
- The repository interface in `src/online/repository/online-game-repository.ts` hides storage. The current implementation is InMemory only.

## Rooms And Identity

Rooms have six-character codes from an alphabet that avoids ambiguous characters. A signed development token identifies a local human player. The token is issued only outside production and is intended for local testing.

Room state includes host, members, four seats, status, and an optional game id. Host actions can add or remove bots and start the game when all four seats are occupied.

## Commands

Game commands are server-side objects with:

- `commandId` for idempotency
- `expectedVersion` for optimistic concurrency
- `playerId` from the verified token
- a command type: draw, take previous discard, discard, or discard and declare win
- for win declarations, the visible rack tile IDs and group boundaries

The service rejects duplicate, stale, unauthorized, non-active, or invalid commands before or during engine execution. Successful commands advance the stored version and append public events.

## Views

`createPlayerGameView()` returns one private hand: the viewer's own. Other hands are exposed only as counts. Draw pile order and tile values are never returned. Public discard tops, indicator tile, Okey tile, phase, active player, and last action are visible.

Hidden draw action summaries have their tile id removed before leaving the server. Bot events also avoid hidden tile ids.

Invalid visible win attempts are rejected without advancing the game version.

## Bots

Bots still use the existing framework-free strategy. After a human command, the service advances active bots until the next human turn or a finished game. Bot decisions receive only the bot-safe view from `src/bots/views.ts`.

## Known Limits

- InMemory storage is not durable and is not multi-process safe.
- The UI polls instead of using WebSockets or server-sent events.
- There is no account system, reconnection claim flow, persistence, matchmaking, chat, moderation, or deployment setup.
- The current API is intentionally local-development oriented and should be backed by durable storage before public use.
- Polling does not preserve every intermediate animation event; it preserves authoritative state.
