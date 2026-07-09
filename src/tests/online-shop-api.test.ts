import { beforeEach, describe, expect, it, vi } from 'vitest';
import { de } from '@/i18n/de';
import type { ShopReadModel } from '@/online/shop/shop-read-model';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockGetSupabaseShopReadModel = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/online/shop/shop-supabase-read-service', () => ({
  getSupabaseShopReadModel: mockGetSupabaseShopReadModel,
}));

const shopRoute = await import('@/app/api/online/shop/route');

describe('online shop read API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateCookieSupabaseServerClient.mockResolvedValue({ kind: 'cookie-client' });
    mockGetSupabaseShopReadModel.mockResolvedValue(createReadModel());
  });

  it('returns the Supabase-backed shop read model', async () => {
    const response = await shopRoute.GET();
    const readModel = (await response.json()) as ShopReadModel;

    expect(response.status).toBe(200);
    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items).toEqual([
      expect.objectContaining({
        id: 'avatar-simit',
        available: true,
        statusLabel: de.shop.notPurchased,
      }),
      expect.objectContaining({
        id: 'frame-wood',
        available: false,
        statusLabel: de.shop.unavailable,
      }),
    ]);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(mockCreateCookieSupabaseServerClient).toHaveBeenCalledOnce();
    expect(mockGetSupabaseShopReadModel).toHaveBeenCalledWith({ kind: 'cookie-client' });
  });

  it('returns a traceable server error without a static fallback', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockGetSupabaseShopReadModel.mockRejectedValue(new Error('database unavailable'));

    const response = await shopRoute.GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: 'SHOP_READ_FAILED',
    });
    expect(consoleError).toHaveBeenCalledWith('Online shop read failed.', 'database unavailable');
  });

  it('exports no write handlers', () => {
    expect('POST' in shopRoute).toBe(false);
    expect('PUT' in shopRoute).toBe(false);
    expect('PATCH' in shopRoute).toBe(false);
    expect('DELETE' in shopRoute).toBe(false);
  });
});

function createReadModel(): ShopReadModel {
  return {
    coinBalance: 0,
    selectedAvatarId: 'avatar-simit',
    selectedFrameId: 'frame-wood',
    selectedTableDesignId: 'table-classic',
    items: [
      {
        id: 'avatar-simit',
        name: 'Simit',
        category: 'avatar',
        rarity: 'wood',
        price: 0,
        available: true,
        owned: false,
        selected: false,
        canBuy: true,
        canSelect: false,
        statusLabel: de.shop.notPurchased,
      },
      {
        id: 'frame-wood',
        name: 'Holz',
        category: 'frame',
        rarity: 'wood',
        price: 0,
        available: false,
        owned: false,
        selected: false,
        canBuy: false,
        canSelect: false,
        statusLabel: de.shop.unavailable,
      },
    ],
  };
}
