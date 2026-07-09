import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = process.cwd();
const privilegesMigration = readFileSync(
  join(projectRoot, 'supabase/migrations/20260701000000_profiles_authenticated_privileges.sql'),
  'utf8',
);
const schemaMigration = readFileSync(
  join(projectRoot, 'supabase/migrations/20260617193000_online_persistence_auth_realtime.sql'),
  'utf8',
);

describe('profile database privileges', () => {
  it('grants authenticated users only the operations supported by self RLS policies', () => {
    expect(privilegesMigration).toContain(
      'revoke all privileges on table public.profiles from anon, authenticated, service_role;',
    );
    expect(privilegesMigration).toContain(
      'grant select, insert, update on table public.profiles to authenticated;',
    );
    expect(privilegesMigration).not.toMatch(/grant\s+delete\s+on table public\.profiles to authenticated/i);
    expect(privilegesMigration).not.toMatch(/grant\s+all.*public\.profiles to authenticated/i);
  });

  it('does not grant anonymous profile access', () => {
    expect(privilegesMigration).not.toMatch(/grant\s+.*public\.profiles to anon/i);
  });

  it('keeps profile access scoped to auth.uid through RLS', () => {
    expect(schemaMigration).toContain('alter table public.profiles enable row level security;');
    expect(schemaMigration).toMatch(/on public\.profiles for select[\s\S]*?using \(user_id = auth\.uid\(\)\);/);
    expect(schemaMigration).toMatch(/on public\.profiles for insert[\s\S]*?with check \(user_id = auth\.uid\(\)\);/);
    expect(schemaMigration).toMatch(
      /on public\.profiles for update[\s\S]*?using \(user_id = auth\.uid\(\)\)[\s\S]*?with check \(user_id = auth\.uid\(\)\);/,
    );
  });
});
