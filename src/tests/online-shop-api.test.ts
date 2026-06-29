import { describe, expect, it, vi } from 'vitest';
import { de } from '@/i18n/de';
import type { ShopReadModel } from '@/online/shop/shop-read-model';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

const shopRoute = await import('@/app/api/online/shop/route');

describe('online shop read API', () => {
  it('returns the local shop read model for guests and signed-in users', async () => {
    const response = shopRoute.GET();
    const readModel = (await response.json()) as ShopReadModel;

    expect(response.status).toBe(200);
    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items).toHaveLength(14);
    expect(readModel.items.every((item) => item.available === false)).toBe(true);
    expect(readModel.items.every((item) => item.owned === false)).toBe(true);
    expect(readModel.items.every((item) => item.canBuy === false)).toBe(true);
    expect(readModel.items.every((item) => item.canSelect === false)).toBe(true);
    expect(readModel.items.every((item) => item.statusLabel === de.shop.unavailable)).toBe(true);
    expect(readModel).toMatchObject({
      selectedAvatarId: 'avatar-simit',
      selectedFrameId: 'frame-wood',
      selectedTableDesignId: 'table-classic',
    });
  });

  it('does not access Supabase shop tables', () => {
    shopRoute.GET();

    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('exports no write handlers', () => {
    expect('POST' in shopRoute).toBe(false);
    expect('PUT' in shopRoute).toBe(false);
    expect('PATCH' in shopRoute).toBe(false);
    expect('DELETE' in shopRoute).toBe(false);
  });
});
