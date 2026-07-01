import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveShopPurchaseActor } from '@/online/shop/shop-purchase-auth';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';

const mockGetIdentityFromRequest = vi.hoisted(() => vi.fn());

vi.mock('@/online/server/http', () => ({
  getIdentityFromRequest: mockGetIdentityFromRequest,
}));

const {
  resolveExistingIdentityForShopPurchaseFromProjectRequest,
  resolveExistingIdentityForShopPurchaseFromProjectUser,
} = await import('@/online/shop/shop-purchase-real-identity-adapter');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('online shop purchase real identity adapter', () => {
  it('returns null when the project identity getter finds no identity', async () => {
    const getAnonymousStatus = vi.fn();

    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => null),
        getAnonymousStatus,
      }),
    ).resolves.toBeNull();
    expect(getAnonymousStatus).not.toHaveBeenCalled();
  });

  it('maps an explicitly non-anonymous project identity', async () => {
    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
        getAnonymousStatus: vi.fn(async () => false),
      }),
    ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
  });

  it('preserves an anonymous Supabase identity', async () => {
    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => ({ playerId: 'anonymous-user-1', displayName: 'Gast' })),
        getAnonymousStatus: vi.fn(async () => true),
      }),
    ).resolves.toEqual({ userId: 'anonymous-user-1', isAnonymous: true });
  });

  it('keeps an anonymous Supabase identity out of the buyer path', async () => {
    const existingIdentity = await resolveExistingIdentityForShopPurchaseFromProjectRequest(
      request(),
      {
        getIdentity: vi.fn(async () => ({ playerId: 'anonymous-user-1', displayName: 'Gast' })),
        getAnonymousStatus: vi.fn(async () => true),
      },
    );
    const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
    const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
    const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
    const actor = resolveShopPurchaseActor(mapShopPurchaseSessionToAuthInput(session));

    expect(actor).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
  });

  it.each([null, undefined])(
    'fails closed when the anonymous status is %s',
    async (anonymousStatus) => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
          getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
          getAnonymousStatus: vi.fn(async () => anonymousStatus),
        }),
      ).resolves.toBeNull();
    },
  );

  it('fails closed for an empty user id', async () => {
    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => ({ playerId: '   ', displayName: 'Ada' })),
        getAnonymousStatus: vi.fn(async () => false),
      }),
    ).resolves.toBeNull();
  });

  it('trims the project user id', async () => {
    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => ({ playerId: '  user-1  ', displayName: 'Ada' })),
        getAnonymousStatus: vi.fn(async () => false),
      }),
    ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
  });

  it('uses the existing project getter only through the injectable boundary', async () => {
    const apiRequest = request();
    mockGetIdentityFromRequest.mockResolvedValue({ playerId: 'user-1', displayName: 'Ada' });

    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(apiRequest, {
        getAnonymousStatus: vi.fn(async () => false),
      }),
    ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
    expect(mockGetIdentityFromRequest).toHaveBeenCalledWith(apiRequest);
  });

  it('is not connected to either shop API route', () => {
    const purchaseRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/purchase/route.ts'),
      'utf8',
    );
    const readRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/route.ts'),
      'utf8',
    );

    expect(purchaseRouteSource).not.toContain('shop-purchase-real-identity-adapter');
    expect(readRouteSource).not.toContain('shop-purchase-real-identity-adapter');
  });

  describe('combined project and Supabase user identity', () => {
    it('returns null without a project identity', async () => {
      const getUserSnapshot = vi.fn();

      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => null),
          getUserSnapshot,
        }),
      ).resolves.toBeNull();
      expect(getUserSnapshot).not.toHaveBeenCalled();
    });

    it('maps a matching non-anonymous user snapshot', async () => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
          getUserSnapshot: vi.fn(async () => ({ id: 'user-1', is_anonymous: false })),
        }),
      ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
    });

    it('maps a matching anonymous user snapshot', async () => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => ({
            playerId: 'anonymous-user-1',
            displayName: 'Gast',
          })),
          getUserSnapshot: vi.fn(async () => ({
            id: 'anonymous-user-1',
            is_anonymous: true,
          })),
        }),
      ).resolves.toEqual({ userId: 'anonymous-user-1', isAnonymous: true });
    });

    it('keeps a combined anonymous identity out of the buyer path', async () => {
      const existingIdentity = await resolveExistingIdentityForShopPurchaseFromProjectUser(
        request(),
        {
          getIdentity: vi.fn(async () => ({
            playerId: 'anonymous-user-1',
            displayName: 'Gast',
          })),
          getUserSnapshot: vi.fn(async () => ({
            id: 'anonymous-user-1',
            is_anonymous: true,
          })),
        },
      );
      const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
      const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
      const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
      const actor = resolveShopPurchaseActor(mapShopPurchaseSessionToAuthInput(session));

      expect(actor).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
    });

    it.each([null, undefined])('fails closed for a %s user snapshot', async (userSnapshot) => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
          getUserSnapshot: vi.fn(async () => userSnapshot),
        }),
      ).resolves.toBeNull();
    });

    it.each([{ id: 'user-1' }, { id: 'user-1', is_anonymous: null }])(
      'fails closed for a missing or unknown anonymous status',
      async (userSnapshot) => {
        await expect(
          resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
            getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
            getUserSnapshot: vi.fn(async () => userSnapshot),
          }),
        ).resolves.toBeNull();
      },
    );

    it('fails closed when the project and Supabase user IDs differ', async () => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
          getUserSnapshot: vi.fn(async () => ({
            id: 'different-user',
            is_anonymous: false,
          })),
        }),
      ).resolves.toBeNull();
    });

    it.each([
      {
        identity: { playerId: '   ', displayName: 'Ada' },
        userSnapshot: { id: 'user-1', is_anonymous: false } as const,
      },
      {
        identity: { playerId: 'user-1', displayName: 'Ada' },
        userSnapshot: { id: '   ', is_anonymous: false } as const,
      },
    ])('fails closed when either user ID is empty', async ({ identity, userSnapshot }) => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => identity),
          getUserSnapshot: vi.fn(async () => userSnapshot),
        }),
      ).resolves.toBeNull();
    });

    it('accepts matching trimmed IDs', async () => {
      await expect(
        resolveExistingIdentityForShopPurchaseFromProjectUser(request(), {
          getIdentity: vi.fn(async () => ({ playerId: '  user-1  ', displayName: 'Ada' })),
          getUserSnapshot: vi.fn(async () => ({ id: ' user-1 ', is_anonymous: false })),
        }),
      ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
    });
  });
});

function request(): Request {
  return new Request('http://localhost/api/online/shop/purchase', { method: 'POST' });
}
