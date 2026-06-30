import { describe, expect, it, vi } from 'vitest';

const mockPurchaseShopItemInMemory = vi.hoisted(() => vi.fn());
const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());

vi.mock('@/online/shop/shop-purchase-service', () => ({
  purchaseShopItemInMemory: mockPurchaseShopItemInMemory,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

const purchaseRoute = await import('@/app/api/online/shop/purchase/route');

describe('online shop purchase API skeleton', () => {
  it('returns a safe not-enabled response for a valid request without purchasing', async () => {
    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({
      ok: false,
      error: 'SERVER_ERROR',
      message: 'Online shop purchases are not enabled yet.',
    });
    expect(mockPurchaseShopItemInMemory).not.toHaveBeenCalled();
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid JSON', new Request('http://localhost/api/online/shop/purchase', { method: 'POST', body: '{' })],
    ['non-object body', jsonRequest('avatar-lahmacun')],
    ['missing itemId', jsonRequest({ requestId: 'request-123' })],
    ['missing requestId', jsonRequest({ itemId: 'avatar-lahmacun' })],
  ])('returns INVALID_REQUEST for %s', async (_caseName, request) => {
    const response = await purchaseRoute.POST(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, error: 'INVALID_REQUEST' });
    expect(mockPurchaseShopItemInMemory).not.toHaveBeenCalled();
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('exports only the POST handler', () => {
    expect('GET' in purchaseRoute).toBe(false);
    expect('PUT' in purchaseRoute).toBe(false);
    expect('PATCH' in purchaseRoute).toBe(false);
    expect('DELETE' in purchaseRoute).toBe(false);
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/shop/purchase', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
