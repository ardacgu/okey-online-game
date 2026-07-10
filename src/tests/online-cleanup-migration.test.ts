import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cleanupMigration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710160000_online_runtime_cleanup.sql'),
  'utf8',
);

describe('online runtime cleanup migration', () => {
  it('creates a service-role only cleanup function for scheduled jobs', () => {
    expect(cleanupMigration).toContain('create or replace function public.cleanup_online_runtime_data');
    expect(cleanupMigration).toContain("p_empty_room_retention interval default interval '6 hours'");
    expect(cleanupMigration).toContain("p_inactive_room_retention interval default interval '24 hours'");
    expect(cleanupMigration).toContain("p_finished_game_retention interval default interval '7 days'");
    expect(cleanupMigration).toContain('grant execute on function public.cleanup_online_runtime_data');
    expect(cleanupMigration).toContain('to service_role');
  });

  it('only deletes online runtime tables', () => {
    expect(cleanupMigration).toMatch(/delete from public\.online_game_events/);
    expect(cleanupMigration).toMatch(/delete from public\.online_game_commands/);
    expect(cleanupMigration).toMatch(/delete from public\.online_game_private_states/);
    expect(cleanupMigration).toMatch(/delete from public\.online_games/);
    expect(cleanupMigration).toMatch(/delete from public\.online_rooms/);
    expect(cleanupMigration).not.toMatch(/delete from public\.profiles/);
    expect(cleanupMigration).not.toMatch(/delete from public\.shop_/);
    expect(cleanupMigration).not.toMatch(/delete from public\.admin_/);
    expect(cleanupMigration).not.toMatch(/delete from public\.account_deletion_audit/);
  });
});
