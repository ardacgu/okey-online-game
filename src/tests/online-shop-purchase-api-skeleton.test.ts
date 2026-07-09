import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockCreateInMemoryShopPurchaseRepository = vi.hoisted(() => vi.fn());
const mockGetIdentityFromRequest = vi.hoisted(() => vi.fn());
const mockGetUser = vi.hoisted(() => vi.fn());
const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateShopPurchaseRepositoryForRuntime = vi.hoisted(() => vi.fn());
const mockPurchaseItem = vi.hoisted(() => vi.fn());

vi.mock('@/online/shop/shop-purchase-in-memory-repository', () => ({
  createInMemoryShopPurchaseRepository: mockCreateInMemoryShopPurchaseRepository,
}));

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/online/shop/shop-purchase-repository-factory', () => ({
  createShopPurchaseRepositoryForRuntime: mockCreateShopPurchaseRepositoryForRuntime,
}));

vi.mock('@/online/server/http', () => ({
  getIdentityFromRequest: mockGetIdentityFromRequest,
}));

const purchaseRoute = await import('@/app/api/online/shop/purchase/route');

beforeEach(() => {
  vi.resetAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
  mockCreateCookieSupabaseServerClient.mockResolvedValue({ auth: { getUser: mockGetUser } });
  mockCreateShopPurchaseRepositoryForRuntime.mockReturnValue({ purchaseItem: mockPurchaseItem });
  mockPurchaseItem.mockResolvedValue({ ok: false, error: 'PURCHASE_FAILED' });
  mockGetIdentityFromRequest.mockRejectedValue(new Error('No session'));
  mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
});

describe('online shop purchase API skeleton', () => {
  it('returns UNAUTHENTICATED for a valid request without an identity', async () => {
    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(mockCreateCookieSupabaseServerClient).toHaveBeenCalledOnce();
    expect(mockPurchaseItem).not.toHaveBeenCalled();
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
  });

  it('returns GUEST_NOT_ALLOWED for an anonymous Supabase identity', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'anonymous-user-1',
      displayName: 'Gast',
    });
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'anonymous-user-1', is_anonymous: true } },
      error: null,
    });

    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
    expect(mockGetUser).toHaveBeenCalledOnce();
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
  });

  it('returns an updated shop model for a real authenticated user', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({ playerId: 'user-1', displayName: 'Ada' });
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'user-1', is_anonymous: false } },
      error: null,
    });
    const shop = {
      coinBalance: 0,
      items: [],
      selectedAvatarId: 'avatar-simit',
      selectedFrameId: 'frame-wood',
      selectedTableDesignId: 'table-classic',
    };
    mockPurchaseItem.mockResolvedValue({ ok: true, shop });

    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, shop });
    expect(mockPurchaseItem).toHaveBeenCalledWith({
      userId: 'user-1',
      itemId: 'avatar-lahmacun',
      requestId: 'request-123',
    });
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', { id: 'user-1' }],
    ['null', { id: 'user-1', is_anonymous: null }],
  ])('fails closed for a %s anonymous status', async (_caseName, user) => {
    mockGetIdentityFromRequest.mockResolvedValue({ playerId: 'user-1', displayName: 'Ada' });
    mockGetUser.mockResolvedValue({ data: { user }, error: null });

    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
  });

  it('does not resolve a Supabase user in memory mode', async () => {
    mockShouldUseSupabaseRepository.mockReturnValue(false);
    mockGetIdentityFromRequest.mockResolvedValue({ playerId: 'dev-user-1', displayName: 'Ada' });

    const response = await purchaseRoute.POST(
      jsonRequest({ itemId: 'avatar-lahmacun', requestId: 'request-123' }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
    expect(mockCreateInMemoryShopPurchaseRepository).not.toHaveBeenCalled();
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
  });

  it('exports only the POST handler', () => {
    expect('GET' in purchaseRoute).toBe(false);
    expect('PUT' in purchaseRoute).toBe(false);
    expect('PATCH' in purchaseRoute).toBe(false);
    expect('DELETE' in purchaseRoute).toBe(false);
  });

  it('activates only the reviewed Supabase purchase path', () => {
    const routeSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/purchase/route.ts'),
      'utf8',
    );
    const getRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/route.ts'),
      'utf8',
    );

    expect(routeSource).toContain('resolveExistingIdentityForShopPurchaseFromProjectUser');
    expect(routeSource).toContain('createCookieSupabaseServerClient');
    expect(routeSource).toContain('createShopPurchaseRepositoryForRuntime');
    expect(routeSource).not.toContain('shop-purchase-in-memory-repository');
    expect(routeSource).not.toContain('.from(');
    expect(routeSource).not.toContain('coinBalance');
    expect(routeSource).not.toContain('getIdentityFromRequest');
    expect(getRouteSource).not.toContain('shop-purchase-real-identity-adapter');
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/shop/purchase', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
