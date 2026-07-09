import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20260701170000_public_shop_selections.sql'),
  'utf8',
);

describe('public shop selection migration', () => {
  it('returns only equipped public cosmetics for shared rooms and games', () => {
    expect(migration).toContain('public.is_room_member(p_room_id)');
    expect(migration).toContain('public.is_game_member(p_game_id)');
    expect(migration).toContain('selected_avatar_id');
    expect(migration).toContain('selected_frame_id');
    expect(migration).toContain('selected_table_design_id');
  });

  it('never projects private shop data', () => {
    expect(migration).not.toContain('coin_balance');
    expect(migration).not.toContain('shop_wallets');
    expect(migration).not.toContain('shop_owned_items');
    expect(migration).not.toContain('shop_purchase_transactions');
  });

  it('does not grant anonymous or direct table access', () => {
    expect(migration).toContain('to authenticated;');
    expect(migration).not.toMatch(/grant execute .* to anon/i);
    expect(migration).not.toMatch(/grant (select|insert|update|delete) on table/i);
  });
});
