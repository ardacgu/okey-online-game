# Supabase Setup

This project can run online play in two modes:

- `ONLINE_REPOSITORY_MODE=memory` keeps the local signed development identity and the InMemory repository.
- `ONLINE_REPOSITORY_MODE=supabase` uses Supabase Auth, Postgres, RLS, RPC persistence, and private Realtime channels.
- `ONLINE_REPOSITORY_MODE=auto` uses Supabase only when all required variables exist. In production, missing Supabase config fails instead of silently using memory.

## Required Environment

Use placeholders locally and never commit real secrets:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-secret-key
ONLINE_REPOSITORY_MODE=supabase
LOCAL_ONLINE_AUTH_SECRET=only-used-in-memory-mode
```

`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may be used in the browser. `SUPABASE_SECRET_KEY` is server-only, must not use a `NEXT_PUBLIC_` prefix, must not be logged, and must not be sent in API responses.

Legacy names such as `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are accepted only as compatibility fallbacks. Prefer the new names above.

## Steps

1. Create a free Supabase project.
2. Choose a region close to expected players.
3. Copy the project URL, publishable key, and secret key from the Supabase dashboard.
4. Enable anonymous sign-ins in Supabase Auth.
5. Add the environment variables to `.env.local`.
6. Apply migrations from `supabase/migrations`.
7. Enable Realtime for the public tables used by rooms, members, games, and events.
8. Verify private channel authorization for `room:<room-id>` and `game:<game-id>`.
9. Start the local app with `npm run dev`.
10. Test two separate browser sessions. Each should receive a distinct anonymous Supabase user.
11. Confirm RLS: nonmembers must not read rooms, private game states, command internals, or private channels.
12. Later, set the same variables in Vercel or another host. Do not deploy without rate limiting and anonymous-signup abuse protection.

## Migration Commands

If Supabase CLI and Docker are available:

```bash
supabase start
supabase db reset
supabase gen types typescript --local > src/types/supabase.ts
```

In this environment, Supabase CLI was not available and Docker was not running, so local SQL/RLS execution was not performed. The current `src/types/supabase.ts` file is a temporary hand-written contract, not generated output.

Existing projects that already applied the first online migration must also apply `20260617202000_service_role_online_storage_privileges.sql`. The profile route writes through the authenticated session, while the authoritative room/game repository writes through the trusted server key. The second migration grants only the app tables and RPCs needed by that server role; it does not change RLS policies and does not grant browser roles broader access.

## Realtime

Clients subscribe only to private topics:

- `room:<room-id>`
- `game:<game-id>`

Realtime payloads are update signals only. They contain public identifiers, version, event type, and timestamp. After a signal, clients refetch the sanitized API view and do not trust broadcast data as authoritative game state.

Never broadcast:

- full `GameState`
- hands
- draw pile order
- private tile IDs
- secret keys
- bot evaluations

## Cleanup

The migration includes `public.close_empty_waiting_rooms(interval)`. A future scheduled job can call it for old empty waiting rooms. Do not delete active games automatically. Finished games should be archived only after product retention rules are defined.

## Important Limits

- InMemory data is not migrated to Supabase.
- New Supabase test games start with empty persistent tables.
- Anonymous accounts are browser-session based until upgraded to a real login.
- Before public release, add abuse protection such as CAPTCHA or Turnstile, route-level rate limits, monitoring, and audit logging.
