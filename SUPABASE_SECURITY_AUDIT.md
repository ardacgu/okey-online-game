# Supabase Security Audit

## Implemented Controls

- Admin Supabase client lives in `src/lib/supabase/admin.ts` and imports `server-only`.
- Browser Supabase client reads only `NEXT_PUBLIC_*` variables.
- Online identity is mode-specific: Memory uses signed dev tokens; Supabase uses `auth.getUser()` from cookies.
- The Dev Identity route is disabled in production and in Supabase mode.
- Private `GameState` is stored only in `online_game_private_states`.
- Public events and Realtime payloads are sanitized signals and do not include hands or draw pile order.
- RLS is enabled for all online tables in the migration.
- Browser reads are explicitly denied for private game state and command internals.
- Realtime policies require authenticated room/game membership.
- `persist_online_game_command` locks the game row, checks version, detects duplicate commands, and stores state/events/result in one database function.

## Automated Checks

- Static client-import test rejects admin imports and secret-key names in client modules.
- Persisted GameState schema-version tests reject unsupported versions.
- Realtime topic/version helpers are unit-tested.
- InMemory repository contract tests cover command idempotency, events, version conflict, and cleanup.

## Not Yet Executed Here

- Supabase CLI migration execution.
- Docker-backed local Supabase RLS tests.
- Real cloud Supabase Auth tests.
- Private Realtime channel join tests against a running Supabase project.
- Browser testing with two real Supabase anonymous sessions.

These require a configured test Supabase project or local Supabase stack. Do not run them against production data.

## Remaining Production Work

- Add rate limiting for anonymous sign-in, room creation, joins, and commands.
- Add CAPTCHA or Turnstile before public anonymous registration.
- Add structured audit logs that never include hidden tile values.
- Add operational monitoring for RPC failures and version conflicts.
- Define data retention before automated deletion of finished games.
