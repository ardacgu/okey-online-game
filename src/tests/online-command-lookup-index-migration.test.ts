import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710190000_online_command_lookup_index.sql'),
  'utf8',
);

describe('online command lookup index migration', () => {
  it('adds a standalone command_id index for idempotency lookups', () => {
    expect(migration).toContain('create index if not exists online_game_commands_command_id_idx');
    expect(migration).toContain('on public.online_game_commands(command_id)');
  });

  it('does not modify gameplay, shop, profile, or admin data', () => {
    expect(migration).not.toMatch(/\b(update|delete|insert|alter table|drop)\b/i);
    expect(migration).not.toMatch(/shop_|profiles|admin_|user_bans/i);
  });
});
