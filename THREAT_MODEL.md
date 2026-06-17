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
- Development identity tokens are HMAC-signed and disabled when `NODE_ENV=production`.

## Development-Only Risks

- The current repository is InMemory. A server restart loses rooms and games.
- Tokens are local development credentials, not production authentication.
- Polling is simple and can miss intermediate animation events.
- The prototype has no rate limiting, abuse prevention, moderation, or persistent audit log.

## Future Requirements Before Public Release

- Durable database-backed repository with transactional version checks
- Real authentication and session lifecycle
- Rate limiting for identity, room, and command routes
- Reconnect and disconnect semantics
- Server-side event stream or WebSocket transport
- Monitoring and structured audit logs without leaking hidden tile data
