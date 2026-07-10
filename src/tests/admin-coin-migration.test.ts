import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710120000_admin_coin_adjustments.sql'),
  'utf8',
);

describe('admin coin adjustment migration', () => {
  it('creates an audit table with the required trace fields', () => {
    expect(migration).toContain('create table if not exists public.admin_coin_adjustments');
    expect(migration).toContain('admin_user_id uuid not null references public.profiles(user_id)');
    expect(migration).toContain('target_user_id uuid not null references public.profiles(user_id)');
    expect(migration).toContain('amount_delta integer not null');
    expect(migration).toContain('balance_before integer not null');
    expect(migration).toContain('balance_after integer not null');
    expect(migration).toContain('reason text not null');
    expect(migration).toContain('created_at timestamptz not null default now()');
  });

  it('keeps direct browser writes closed and grants only service-role access', () => {
    expect(migration).toContain('alter table public.admin_coin_adjustments enable row level security');
    expect(migration).toContain('revoke all on table public.admin_coin_adjustments from anon, authenticated');
    expect(migration).toContain('grant select, insert on table public.admin_coin_adjustments to service_role');
    expect(migration).not.toMatch(/grant\s+(insert|update|delete).*admin_coin_adjustments\s+to\s+authenticated/i);
    expect(migration).not.toMatch(/create policy .*admin_coin_adjustments/i);
  });

  it('defines an atomic server-side coin adjustment function', () => {
    expect(migration).toContain('create or replace function public.admin_adjust_shop_coins');
    expect(migration).toContain('for update;');
    expect(migration).toContain('v_balance_after := v_balance_before + p_amount_delta');
    expect(migration).toContain("return jsonb_build_object(\n      'ok', false,\n      'error', 'NEGATIVE_BALANCE'");
    expect(migration).toContain('insert into public.admin_coin_adjustments');
    expect(migration).toContain('grant execute on function public.admin_adjust_shop_coins');
    expect(migration).toContain('to service_role');
    expect(migration).not.toMatch(/grant execute .*admin_adjust_shop_coins.*authenticated/i);
  });
});
