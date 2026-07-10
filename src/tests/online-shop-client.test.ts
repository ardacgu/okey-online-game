import { afterEach, describe, expect, it, vi } from 'vitest';
import { selectOnlineShopItem } from '@/online/client/online-shop-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('online shop client selection', () => {
  it.each(['avatar-simit', 'frame-wood', 'table-classic'])(
    'uses the shared server selection API for %s',
    async (itemId) => {
      const fetchMock = vi.fn().mockResolvedValue({
        json: async () => ({ ok: false, error: 'ITEM_NOT_OWNED' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await selectOnlineShopItem(itemId);

      expect(fetchMock).toHaveBeenCalledWith('/api/online/shop/select', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ itemId }),
      });
    },
  );
});
