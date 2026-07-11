import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710180000_online_prepared_bot_turns.sql'),
  'utf8',
);

describe('online prepared bot turns migration', () => {
  it('creates a persistent prepared bot turn table for serverless execution', () => {
    expect(migration).toContain('create table if not exists public.online_prepared_bot_turns');
    expect(migration).toContain('prepared_state jsonb not null');
    expect(migration).toContain('primary key (game_id, expected_version, turn_key, active_player_id)');
    expect(migration).toContain('references public.online_games(game_id) on delete cascade');
  });

  it('keeps prepared bot turns service-role only', () => {
    expect(migration).toContain('alter table public.online_prepared_bot_turns enable row level security');
    expect(migration).toContain('revoke all on table public.online_prepared_bot_turns from anon');
    expect(migration).toContain('revoke all on table public.online_prepared_bot_turns from authenticated');
    expect(migration).toContain('grant select, insert, update, delete on table public.online_prepared_bot_turns to service_role');
  });
});
