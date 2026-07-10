import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockGetUser = vi.hoisted(() => vi.fn());
const mockAssertUserIsNotBanned = vi.hoisted(() => vi.fn());
const mockCreateShopPurchaseRepositoryForRuntime = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: () => true,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/admin/server/admin-ban-service', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-ban-service')>(
    '@/admin/server/admin-ban-service',
  );

  return {
    ...actual,
    assertUserIsNotBanned: mockAssertUserIsNotBanned,
  };
});

vi.mock('@/online/shop/shop-purchase-repository-factory', () => ({
  createShopPurchaseRepositoryForRuntime: mockCreateShopPurchaseRepositoryForRuntime,
}));

const { UserBannedError } = await import('@/admin/server/admin-ban-service');
const createRoomRoute = await import('@/app/api/online/rooms/route');
const joinRoomRoute = await import('@/app/api/online/rooms/join/route');
const profileRoute = await import('@/app/api/online/profiles/route');
const purchaseRoute = await import('@/app/api/online/shop/purchase/route');

beforeEach(() => {
  vi.resetAllMocks();
  mockCreateCookieSupabaseServerClient.mockResolvedValue({ auth: { getUser: mockGetUser } });
  mockGetUser.mockResolvedValue({
    data: { user: { id: 'banned-user', is_anonymous: false, user_metadata: { display_name: 'Ada' } } },
    error: null,
  });
  mockAssertUserIsNotBanned.mockRejectedValue(
    new UserBannedError({ state: 'permanent', reason: 'Regelverstoß' }),
  );
  mockCreateShopPurchaseRepositoryForRuntime.mockReturnValue({
    purchaseItem: vi.fn(),
  });
});

describe('online access for banned users', () => {
  it('blocks room creation', async () => {
    const response = await createRoomRoute.POST(
      new Request('http://localhost/api/online/rooms', { method: 'POST' }),
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toEqual({
      code: 'ACCOUNT_BANNED',
      message: 'Sie sind dauerhaft gesperrt. Grund: Regelverstoß',
    });
  });

  it('returns the temporary ban message for room creation', async () => {
    mockAssertUserIsNotBanned.mockRejectedValue(
      new UserBannedError({
        state: 'temporary',
        bannedUntil: '2099-01-01T12:00:00.000Z',
        reason: 'Zeitstrafe',
      }),
    );

    const response = await createRoomRoute.POST(
      new Request('http://localhost/api/online/rooms', { method: 'POST' }),
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error.code).toBe('ACCOUNT_BANNED');
    expect(data.error.message).toContain('Sie sind bis zum');
    expect(data.error.message).toContain('Grund: Zeitstrafe');
  });

  it('blocks joining rooms', async () => {
    const response = await joinRoomRoute.POST(
      jsonRequest('/api/online/rooms/join', { roomCode: 'ABC123' }),
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error.code).toBe('ACCOUNT_BANNED');
  });

  it('blocks profile changes', async () => {
    const response = await profileRoute.POST(
      jsonRequest('/api/online/profiles', { displayName: 'Ada' }),
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error.code).toBe('ACCOUNT_BANNED');
  });

  it('blocks shop purchases before the purchase repository runs', async () => {
    const repository = { purchaseItem: vi.fn() };
    mockCreateShopPurchaseRepositoryForRuntime.mockReturnValue(repository);

    const response = await purchaseRoute.POST(
      jsonRequest('/api/online/shop/purchase', { itemId: 'avatar-simit', requestId: 'request-1' }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, error: 'ACCOUNT_BANNED' });
    expect(repository.purchaseItem).not.toHaveBeenCalled();
  });
});

function jsonRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
