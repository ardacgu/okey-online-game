import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveShopPurchaseActor } from '@/online/shop/shop-purchase-auth';
import {
  getShopPurchaseAnonymousStatusForIdentity,
  resolveShopPurchaseAnonymousStatus,
} from '@/online/shop/shop-purchase-anonymous-status';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';

const mockGetIdentityFromRequest = vi.hoisted(() => vi.fn());

vi.mock('@/online/server/http', () => ({
  getIdentityFromRequest: mockGetIdentityFromRequest,
}));

const { resolveExistingIdentityForShopPurchaseFromProjectRequest } = await import(
  '@/online/shop/shop-purchase-real-identity-adapter'
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('online shop purchase anonymous status', () => {
  it.each([null, undefined])('returns NO_USER for %s', (user) => {
    expect(resolveShopPurchaseAnonymousStatus(user)).toEqual({
      ok: false,
      reason: 'NO_USER',
    });
  });

  it.each([{}, { id: null }, { id: '   ' }])('rejects an empty user id', (user) => {
    expect(resolveShopPurchaseAnonymousStatus(user)).toEqual({
      ok: false,
      reason: 'EMPTY_USER_ID',
    });
  });

  it('recognizes an anonymous user', () => {
    expect(resolveShopPurchaseAnonymousStatus({ id: 'anonymous-user-1', is_anonymous: true })).toEqual({
      ok: true,
      userId: 'anonymous-user-1',
      isAnonymous: true,
    });
  });

  it('recognizes a non-anonymous user', () => {
    expect(resolveShopPurchaseAnonymousStatus({ id: 'user-1', is_anonymous: false })).toEqual({
      ok: true,
      userId: 'user-1',
      isAnonymous: false,
    });
  });

  it.each([{ id: 'user-1' }, { id: 'user-1', is_anonymous: null }])(
    'rejects a missing or null anonymous status',
    (user) => {
      expect(resolveShopPurchaseAnonymousStatus(user)).toEqual({
        ok: false,
        reason: 'UNKNOWN_ANONYMOUS_STATUS',
      });
    },
  );

  it('trims the user id', () => {
    expect(resolveShopPurchaseAnonymousStatus({ id: '  user-1  ', is_anonymous: false })).toEqual({
      ok: true,
      userId: 'user-1',
      isAnonymous: false,
    });
  });

  it('fails closed when the auth snapshot belongs to another project identity', () => {
    expect(
      getShopPurchaseAnonymousStatusForIdentity(
        { id: 'different-user', is_anonymous: false },
        'user-1',
      ),
    ).toBeNull();
  });

  it('combines safely with the real identity adapter', async () => {
    const userSnapshot = { id: '  user-1  ', is_anonymous: false } as const;

    await expect(
      resolveExistingIdentityForShopPurchaseFromProjectRequest(request(), {
        getIdentity: vi.fn(async () => ({ playerId: 'user-1', displayName: 'Ada' })),
        getAnonymousStatus: vi.fn(async (_request, identity) =>
          getShopPurchaseAnonymousStatusForIdentity(userSnapshot, identity.playerId),
        ),
      }),
    ).resolves.toEqual({ userId: 'user-1', isAnonymous: false });
    expect(mockGetIdentityFromRequest).not.toHaveBeenCalled();
  });

  it('maps an anonymous user through the existing chain to GUEST_NOT_ALLOWED', async () => {
    const userSnapshot = { id: 'anonymous-user-1', is_anonymous: true } as const;
    const existingIdentity = await resolveExistingIdentityForShopPurchaseFromProjectRequest(
      request(),
      {
        getIdentity: vi.fn(async () => ({
          playerId: 'anonymous-user-1',
          displayName: 'Gast',
        })),
        getAnonymousStatus: vi.fn(async (_request, identity) =>
          getShopPurchaseAnonymousStatusForIdentity(userSnapshot, identity.playerId),
        ),
      },
    );
    const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
    const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
    const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
    const actor = resolveShopPurchaseActor(mapShopPurchaseSessionToAuthInput(session));

    expect(actor).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
  });

  it('has no client, remote request, or cookie dependency and leaves the GET route unchanged', () => {
    const resolverSource = readFileSync(
      join(process.cwd(), 'src/online/shop/shop-purchase-anonymous-status.ts'),
      'utf8',
    );
    const purchaseRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/purchase/route.ts'),
      'utf8',
    );
    const readRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/route.ts'),
      'utf8',
    );

    expect(resolverSource).not.toContain('@supabase');
    expect(resolverSource).not.toContain('@/lib/supabase');
    expect(resolverSource).not.toContain('createClient');
    expect(resolverSource).not.toContain('fetch(');
    expect(resolverSource).not.toContain('cookies(');
    expect(purchaseRouteSource).toContain('shop-purchase-anonymous-status');
    expect(readRouteSource).not.toContain('shop-purchase-anonymous-status');
  });
});

function request(): Request {
  return new Request('http://localhost/api/online/shop/purchase', { method: 'POST' });
}
