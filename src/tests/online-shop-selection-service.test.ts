import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/types/supabase';

const mockGetSupabaseShopReadModel = vi.hoisted(() => vi.fn());

vi.mock('@/online/shop/shop-supabase-read-service', () => ({
  getSupabaseShopReadModel: mockGetSupabaseShopReadModel,
}));

const { selectOwnedShopItem, validateShopSelectionRequest } = await import(
  '@/online/shop/shop-select-service'
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('online shop selection service', () => {
  it('validates and trims an item id', () => {
    expect(validateShopSelectionRequest({ itemId: ' avatar-simit ' })).toEqual({
      ok: true,
      itemId: 'avatar-simit',
    });
    expect(validateShopSelectionRequest({})).toEqual({ ok: false, error: 'INVALID_REQUEST' });
  });

  it('returns a refreshed shop model after selecting an owned item', async () => {
    const shop = { coinBalance: 0, items: [] };
    const rpc = vi.fn().mockResolvedValue({ data: { ok: true, itemId: 'avatar-simit' }, error: null });
    const client = { rpc } as unknown as SupabaseClient<Database>;
    mockGetSupabaseShopReadModel.mockResolvedValue(shop);

    await expect(selectOwnedShopItem(client, 'user-1', 'avatar-simit')).resolves.toEqual({
      ok: true,
      shop,
    });
    expect(rpc).toHaveBeenCalledWith('select_shop_item', {
      p_user_id: 'user-1',
      p_item_id: 'avatar-simit',
    });
  });

  it('rejects selecting an item that is not owned', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: { ok: false, error: 'ITEM_NOT_OWNED' }, error: null }),
    } as unknown as SupabaseClient<Database>;

    await expect(selectOwnedShopItem(client, 'user-1', 'avatar-simit')).resolves.toEqual({
      ok: false,
      error: 'ITEM_NOT_OWNED',
    });
    expect(mockGetSupabaseShopReadModel).not.toHaveBeenCalled();
  });
});
