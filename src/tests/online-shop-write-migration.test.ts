import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260701150000_online_shop_purchase_selection_rpcs.sql'),
  'utf8',
);

describe('online shop write migration', () => {
  it('defines atomic purchase and owned-item selection RPCs', () => {
    expect(migration).toContain('create or replace function public.purchase_shop_item(');
    expect(migration).toContain('create or replace function public.select_shop_item(');
    expect(migration).toContain('for update;');
    expect(migration).toContain('on conflict (user_id) do nothing;');
    expect(migration).toContain('shop_purchase_transactions');
  });

  it('derives price and balance server-side without direct browser write grants', () => {
    expect(migration).toContain('from public.shop_items as item');
    expect(migration).toContain('wallet.coin_balance - v_item.price');
    expect(migration).not.toMatch(/grant\s+(insert|update|delete).*shop_(wallets|owned_items|purchase_transactions|selections)/i);
  });

  it('rejects anonymous identities and grants RPC execution only to authenticated', () => {
    expect(migration).toContain("(auth.jwt() ->> 'is_anonymous') is distinct from 'false'");
    expect(migration).toContain(
      'grant execute on function public.purchase_shop_item(uuid, text, text) to authenticated;',
    );
    expect(migration).toContain(
      'grant execute on function public.select_shop_item(uuid, text) to authenticated;',
    );
    expect(migration).not.toMatch(/grant execute .* to anon/i);
  });
});
