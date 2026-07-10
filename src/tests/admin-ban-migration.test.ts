import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710130000_admin_user_bans.sql'),
  'utf8',
);

describe('admin user ban migration', () => {
  it('creates ban state and immutable ban audit storage', () => {
    expect(migration).toContain('create table if not exists public.admin_user_bans');
    expect(migration).toContain('create table if not exists public.admin_user_ban_audit');
    expect(migration).toContain("constraint admin_user_ban_audit_action_check check (action in ('ban', 'unban'))");
    expect(migration).toContain('target_user_id uuid not null references public.profiles(user_id)');
    expect(migration).toContain('admin_user_id uuid not null references public.profiles(user_id)');
    expect(migration).toContain('banned_until timestamptz');
    expect(migration).toContain('is_permanent boolean not null default false');
  });

  it('keeps direct browser access closed', () => {
    expect(migration).toContain('alter table public.admin_user_bans enable row level security');
    expect(migration).toContain('alter table public.admin_user_ban_audit enable row level security');
    expect(migration).toContain('revoke all on table public.admin_user_bans from anon, authenticated');
    expect(migration).toContain('revoke all on table public.admin_user_ban_audit from anon, authenticated');
    expect(migration).not.toMatch(/grant\s+(select|insert|update|delete).*admin_user_bans\s+to\s+authenticated/i);
  });

  it('defines service-role-only ban and unban functions', () => {
    expect(migration).toContain('create or replace function public.admin_ban_user');
    expect(migration).toContain('create or replace function public.admin_unban_user');
    expect(migration).toContain('p_admin_user_id = p_target_user_id');
    expect(migration).toContain('insert into public.admin_user_ban_audit');
    expect(migration).toContain('grant execute on function public.admin_ban_user');
    expect(migration).toContain('grant execute on function public.admin_unban_user');
    expect(migration).toContain('to service_role');
    expect(migration).not.toMatch(/grant execute .*admin_ban_user.*authenticated/i);
  });
});
