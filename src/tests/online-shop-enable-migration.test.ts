import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shopItems } from '@/online/shop/shop-items';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260710170000_enable_shop_items.sql'),
  'utf8',
);

describe('online shop enable migration', () => {
  it('enables every production shop item permanently', () => {
    expect(migration).toContain('update public.shop_items');
    expect(migration).toContain('set available = true');
    expect(migration).toContain('updated_at = now()');

    for (const item of shopItems) {
      expect(migration).toContain(`'${item.id}'`);
    }
  });

  it('does not grant browser write access or touch unrelated tables', () => {
    expect(migration).not.toMatch(/grant\s+(insert|update|delete)/i);
    expect(migration).not.toMatch(/profiles|shop_wallets|shop_owned_items|shop_purchase_transactions/i);
  });
});
