import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockGetUser = vi.hoisted(() => vi.fn());
const mockSelectOwnedShopItem = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/online/shop/shop-select-service', async () => {
  const actual = await vi.importActual<typeof import('@/online/shop/shop-select-service')>(
    '@/online/shop/shop-select-service',
  );

  return { ...actual, selectOwnedShopItem: mockSelectOwnedShopItem };
});

const route = await import('@/app/api/online/shop/select/route');

beforeEach(() => {
  vi.clearAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
  mockCreateCookieSupabaseServerClient.mockResolvedValue({ auth: { getUser: mockGetUser } });
  mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
});

describe('online shop selection API', () => {
  it('rejects invalid input before resolving a session', async () => {
    const response = await route.POST(jsonRequest({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, error: 'INVALID_REQUEST' });
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('rejects anonymous Supabase guests', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'guest-1', is_anonymous: true } }, error: null });

    const response = await route.POST(jsonRequest({ itemId: 'avatar-simit' }));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
    expect(mockSelectOwnedShopItem).not.toHaveBeenCalled();
  });

  it('selects an owned item for a real user', async () => {
    const shop = { coinBalance: 0, items: [] };
    const client = { auth: { getUser: mockGetUser } };
    mockCreateCookieSupabaseServerClient.mockResolvedValue(client);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1', is_anonymous: false } }, error: null });
    mockSelectOwnedShopItem.mockResolvedValue({ ok: true, shop });

    const response = await route.POST(jsonRequest({ itemId: 'avatar-simit' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, shop });
    expect(mockSelectOwnedShopItem).toHaveBeenCalledWith(client, 'user-1', 'avatar-simit');
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/shop/select', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
