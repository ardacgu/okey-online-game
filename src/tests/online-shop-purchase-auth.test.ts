import { describe, expect, it } from 'vitest';
import { resolveShopPurchaseActor } from '@/online/shop/shop-purchase-auth';

describe('online shop purchase auth context', () => {
  it('rejects anonymous viewers as unauthenticated', () => {
    expect(resolveShopPurchaseActor({ kind: 'anonymous' })).toEqual({
      ok: false,
      error: 'UNAUTHENTICATED',
    });
  });

  it('rejects guests', () => {
    expect(resolveShopPurchaseActor({ kind: 'guest', guestId: 'guest-1' })).toEqual({
      ok: false,
      error: 'GUEST_NOT_ALLOWED',
    });
  });

  it('accepts a user and trims the user id', () => {
    expect(resolveShopPurchaseActor({ kind: 'user', userId: '  user-1  ' })).toEqual({
      ok: true,
      viewer: { kind: 'user', userId: 'user-1' },
    });
  });

  it('rejects an empty user id as unauthenticated', () => {
    expect(resolveShopPurchaseActor({ kind: 'user', userId: '   ' })).toEqual({
      ok: false,
      error: 'UNAUTHENTICATED',
    });
  });
});
