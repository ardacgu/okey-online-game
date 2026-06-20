# Supabase Cleanup

## Scope

This note is for local development and disposable test environments only. Do not run the SQL below against production data without a reviewed backup and an explicit retention policy.

The application cleanup service is intentionally conservative:

- Old `waiting` rooms without connected human members and without a game can be removed after 6 hours.
- Old `closed` rooms without connected human members can be removed after 6 hours.
- Old `finished` rooms without connected human members can be removed after 24 hours.
- Old finished games that are no longer the room's current game can be removed after 24 hours.
- `playing` and `starting` rooms, active games, rooms with connected people, and profiles are never selected.

There is deliberately no public cleanup endpoint. Invoke the cleanup service only from a protected operational job after adding the required deployment-specific authentication.

## Deletion Order

For an individual old game, delete in this order:

1. `online_game_events`
2. `online_game_commands`
3. `online_game_private_states`
4. `online_games`

Deleting an eligible room uses the database foreign-key cascades for its members, games, private states, commands, and events. The `profiles` table is never part of application cleanup.

## Development Reset

This permanently deletes all online test data. Run only in a local or dedicated test project:

```sql
truncate table
  online_game_events,
  online_game_commands,
  online_game_private_states,
  online_games,
  online_room_members,
  online_rooms
restart identity cascade;
```

The statement intentionally omits `profiles` and all authentication tables.
