import { describe, expect, it, vi } from 'vitest';
import { resolveShopPurchaseActor } from '@/online/shop/shop-purchase-auth';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { resolveExistingIdentityForShopPurchase } from '@/online/shop/shop-purchase-request-identity';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';

describe('online shop purchase request identity wrapper', () => {
  it('returns null when the injected getter finds no identity', async () => {
    const getIdentity = vi.fn(async () => null);

    await expect(resolveExistingIdentityForShopPurchase(getIdentity)).resolves.toBeNull();
    expect(getIdentity).toHaveBeenCalledOnce();
  });

  it('maps an explicitly non-anonymous online identity', async () => {
    const getIdentity = vi.fn(async () => ({
      identity: { playerId: 'user-1', displayName: 'Ada' },
      isAnonymous: false,
    }));

    await expect(resolveExistingIdentityForShopPurchase(getIdentity)).resolves.toEqual({
      userId: 'user-1',
      isAnonymous: false,
    });
  });

  it('preserves the anonymous status of an online identity', async () => {
    const getIdentity = vi.fn(async () => ({
      identity: { playerId: 'anonymous-user-1', displayName: 'Gast' },
      isAnonymous: true,
    }));

    await expect(resolveExistingIdentityForShopPurchase(getIdentity)).resolves.toEqual({
      userId: 'anonymous-user-1',
      isAnonymous: true,
    });
  });

  it('keeps an anonymous identity out of the buyer path', async () => {
    const existingIdentity = await resolveExistingIdentityForShopPurchase(async () => ({
      identity: { playerId: 'anonymous-user-1', displayName: 'Gast' },
      isAnonymous: true,
    }));
    const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
    const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
    const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
    const actor = resolveShopPurchaseActor(mapShopPurchaseSessionToAuthInput(session));

    expect(actor).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
  });

  it('fails closed for an unknown anonymous status or an empty user id', async () => {
    await expect(
      resolveExistingIdentityForShopPurchase(async () => ({
        identity: { playerId: 'user-1', displayName: 'Ada' },
        isAnonymous: null,
      })),
    ).resolves.toBeNull();
    await expect(
      resolveExistingIdentityForShopPurchase(async () => ({
        identity: { playerId: '   ', displayName: 'Ada' },
        isAnonymous: false,
      })),
    ).resolves.toBeNull();
  });

  it('trims user and optional guest ids', async () => {
    await expect(
      resolveExistingIdentityForShopPurchase(async () => ({
        identity: { playerId: '  anonymous-user-1  ', displayName: 'Gast' },
        isAnonymous: true,
        guestId: '  guest-1  ',
      })),
    ).resolves.toEqual({
      userId: 'anonymous-user-1',
      isAnonymous: true,
      guestId: 'guest-1',
    });
  });

  it('fails closed when the injected getter throws', async () => {
    await expect(
      resolveExistingIdentityForShopPurchase(async () => {
        throw new Error('Session unavailable');
      }),
    ).resolves.toBeNull();
  });
});
