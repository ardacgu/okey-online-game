import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710140000_profile_names_and_account_deletion.sql'),
  'utf8',
);
const uniqueNameMigration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710150000_enforce_unique_profile_names.sql'),
  'utf8',
);

describe('profile names and account deletion migration', () => {
  it('adds normalized locked names with a safe unique active index', () => {
    expect(migration).toContain('add column if not exists display_name_normalized text');
    expect(migration).toContain('add column if not exists display_name_locked boolean not null default false');
    expect(migration).toContain('profiles_display_name_normalized_active_unique');
    expect(migration).toContain('where display_name_normalized is not null');
    expect(migration).toContain('and account_deleted_at is null');
  });

  it('does not blindly lock duplicate legacy names', () => {
    expect(migration).toContain('duplicate_count = 1');
    expect(migration).toContain("profile.display_name ~ '^[A-Za-z0-9]{3,16}$'");
  });

  it('creates server-only account deletion audit storage', () => {
    expect(migration).toContain('create table if not exists public.account_deletion_audit');
    expect(migration).toContain("action text not null");
    expect(migration).toContain("action in ('self_delete', 'delete')");
    expect(migration).toContain('revoke all on table public.account_deletion_audit from anon, authenticated');
    expect(migration).toContain('grant select, insert on table public.account_deletion_audit to service_role');
  });

  it('adds a database trigger that prevents duplicate legacy and normalized names', () => {
    expect(uniqueNameMigration).toContain('create or replace function public.enforce_unique_profile_display_name()');
    expect(uniqueNameMigration).toContain('existing_profile.display_name_normalized = normalized_name');
    expect(uniqueNameMigration).toContain('lower(btrim(existing_profile.display_name)) = normalized_name');
    expect(uniqueNameMigration).toContain("errcode = '23505'");
    expect(uniqueNameMigration).toContain('create trigger profiles_enforce_unique_display_name');
  });

  it('cleans up duplicate active legacy display names before enabling the trigger', () => {
    expect(uniqueNameMigration).toContain('ranked_active_names');
    expect(uniqueNameMigration).toContain('ranked.duplicate_count > 1');
    expect(uniqueNameMigration).toContain('ranked.name_rank > 1');
    expect(uniqueNameMigration).toContain("'Spieler' || left(replace(profile.user_id::text, '-', ''), 8)");
  });
});
