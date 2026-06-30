import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockCreateInMemoryShopPurchaseRepository = vi.hoisted(() => vi.fn());
const mockResolveExistingIdentityForShopPurchase = vi.hoisted(() =>
  vi.fn(async (getIdentity: () => Promise<unknown>) => getIdentity()),
);
const mockMapExistingIdentityToShopPurchaseServerIdentity = vi.hoisted(() =>
  vi.fn(() => ({ kind: 'none' }) as const),
);
const mockMapServerIdentityToPurchaseSessionSnapshot = vi.hoisted(() =>
  vi.fn(() => ({ kind: 'anonymous' }) as const),
);
const mockResolveShopPurchaseSessionFromSnapshot = vi.hoisted(() =>
  vi.fn(() => ({ kind: 'anonymous' }) as const),
);
const mockMapShopPurchaseSessionToAuthInput = vi.hoisted(() =>
  vi.fn(() => ({ kind: 'anonymous' }) as const),
);

vi.mock('@/online/shop/shop-purchase-in-memory-repository', () => ({
  createInMemoryShopPurchaseRepository: mockCreateInMemoryShopPurchaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/online/shop/shop-purchase-request-identity', () => ({
  resolveExistingIdentityForShopPurchase: mockResolveExistingIdentityForShopPurchase,
}));

vi.mock('@/online/shop/shop-purchase-session-resolver', () => ({
  resolveShopPurchaseSessionFromSnapshot: mockResolveShopPurchaseSessionFromSnapshot,
}));

vi.mock('@/online/shop/shop-purchase-identity-adapter', () => ({
  mapExistingIdentityToShopPurchaseServerIdentity: mockMapExistingIdentityToShopPurchaseServerIdentity,
}));

vi.mock('@/online/shop/shop-purchase-server-identity', () => ({
  mapServerIdentityToPurchaseSessionSnapshot: mockMapServerIdentityToPurchaseSessionSnapshot,
}));

vi.mock('@/online/shop/shop-purchase-session', () => ({
  mapShopPurchaseSessionToAuthInput: mockMapShopPurchaseSessionToAuthInput,
}));

const purchaseRoute = await import('@/app/api/online/shop/purchase/route');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('online shop purchase API skeleton', () => {
  it('returns UNAUTHENTICATED for a valid request without purchasing', async () => {
    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(mockResolveExistingIdentityForShopPurchase).toHaveBeenCalledOnce();
    expect(mockMapExistingIdentityToShopPurchaseServerIdentity).toHaveBeenCalledWith(null);
    expect(mockMapServerIdentityToPurchaseSessionSnapshot).toHaveBeenCalledWith({ kind: 'none' });
    expect(mockResolveShopPurchaseSessionFromSnapshot).toHaveBeenCalledWith({ kind: 'anonymous' });
    expect(mockMapShopPurchaseSessionToAuthInput).toHaveBeenCalledWith({ kind: 'anonymous' });
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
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
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('exports only the POST handler', () => {
    expect('GET' in purchaseRoute).toBe(false);
    expect('PUT' in purchaseRoute).toBe(false);
    expect('PATCH' in purchaseRoute).toBe(false);
    expect('DELETE' in purchaseRoute).toBe(false);
  });

  it('keeps request identity resolution local and purchase dependencies disabled', () => {
    const routeSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/purchase/route.ts'),
      'utf8',
    );

    expect(routeSource).toContain('resolveExistingIdentityForShopPurchase');
    expect(routeSource).not.toContain('getIdentityFromRequest');
    expect(routeSource).not.toContain('shop-purchase-in-memory-repository');
    expect(routeSource).not.toContain('@/lib/supabase');
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/shop/purchase', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
