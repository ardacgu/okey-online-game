# Threat Model

## Protected Information

- Opponent hands
- Draw pile order and hidden draw tile values
- Bot hand values
- Command ownership and room membership
- Private visible rack grouping before a valid win

## Current Controls

- Online commands run only on the server through the shared game engine.
- Clients receive sanitized views, not `GameState`.
- Only the viewer's own hand is included in `PlayerGameViewResponse`.
- Hidden draw tile ids are removed from public action summaries and command events.
- Commands include `expectedVersion` to reject stale writes.
- Commands include `commandId` so retries do not double-apply moves.
- Win commands include only physical tile IDs and group boundaries; the server recomputes validity.
- Development identity tokens are HMAC-signed and disabled when `NODE_ENV=production` or when Supabase repository mode is active.
- Supabase mode uses anonymous Auth sessions and server-side session refresh through Next proxy.
- Supabase admin access is isolated in a server-only module and uses `SUPABASE_SECRET_KEY`; browser code reads only public Supabase variables.
- Supabase persistence writes game commands through one RPC so duplicate, stale, and successful writes share the same transactional boundary.
- Supabase RLS allows room members to read public room/game/event data, while private state and command result tables are closed to normal clients.
- Supabase Realtime broadcasts are signal-only. Clients refetch sanitized API views instead of trusting broadcast payloads.

## Development-Only Risks

- The current repository is InMemory. A server restart loses rooms and games.
- Tokens are local development credentials, not production authentication.
- Polling is simple and can miss intermediate animation events.
- The prototype has no rate limiting, abuse prevention, moderation, or persistent audit log.
- Without Supabase configuration, the application intentionally remains in Memory mode during local development.
- The checked-in Supabase type contract is hand-maintained until regenerated from a linked project.

## Future Requirements Before Public Release

- Apply and audit Supabase migrations in a real project
- Regenerate Supabase types from the deployed schema
- Real authentication lifecycle beyond anonymous sessions where the product requires durable accounts
- Rate limiting for identity, room, and command routes
- Reconnect and disconnect semantics
- Production Realtime observability and fallback policy
- Monitoring and structured audit logs without leaking hidden tile data
