import { describe, expect, it } from 'vitest';
import { resolveShopPurchaseActor } from '@/online/shop/shop-purchase-auth';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';

describe('online shop purchase identity adapter', () => {
  it('maps null and undefined identities to none', () => {
    expect(mapExistingIdentityToShopPurchaseServerIdentity(null)).toEqual({ kind: 'none' });
    expect(mapExistingIdentityToShopPurchaseServerIdentity(undefined)).toEqual({ kind: 'none' });
  });

  it('maps an explicitly non-anonymous user to a purchase identity', () => {
    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: 'user-1',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'identity', userId: 'user-1', isAnonymous: false });
  });

  it('maps an anonymous user to an anonymous purchase identity', () => {
    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: 'anonymous-user-1',
        isAnonymous: true,
      }),
    ).toEqual({ kind: 'identity', userId: 'anonymous-user-1', isAnonymous: true });
  });

  it('keeps an anonymous identity out of the buyer path through the complete mapping chain', () => {
    const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity({
      userId: 'anonymous-user-1',
      isAnonymous: true,
    });
    const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
    const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
    const authInput = mapShopPurchaseSessionToAuthInput(session);
    const actor = resolveShopPurchaseActor(authInput);

    expect(serverIdentity).toMatchObject({ isAnonymous: true });
    expect(sessionSnapshot).toEqual({ kind: 'guest' });
    expect(actor).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
  });

  it('trims user ids', () => {
    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: '  user-1  ',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'identity', userId: 'user-1', isAnonymous: false });
  });

  it('maps an empty user id or unknown anonymous status to none', () => {
    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: '   ',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'none' });
    expect(mapExistingIdentityToShopPurchaseServerIdentity({ userId: 'user-1' })).toEqual({ kind: 'none' });
  });

  it('trims an optional guest id and omits an empty one', () => {
    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: 'anonymous-user-1',
        isAnonymous: true,
        guestId: '  guest-1  ',
      }),
    ).toEqual({ kind: 'identity', userId: 'anonymous-user-1', isAnonymous: true, guestId: 'guest-1' });

    expect(
      mapExistingIdentityToShopPurchaseServerIdentity({
        userId: 'anonymous-user-1',
        isAnonymous: true,
        guestId: '   ',
      }),
    ).toEqual({ kind: 'identity', userId: 'anonymous-user-1', isAnonymous: true });
  });
});
