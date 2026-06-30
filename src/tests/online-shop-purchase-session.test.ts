import { describe, expect, it } from 'vitest';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';

describe('online shop purchase session mapping', () => {
  it('maps an anonymous session to anonymous auth input', () => {
    expect(mapShopPurchaseSessionToAuthInput({ kind: 'anonymous' })).toEqual({ kind: 'anonymous' });
  });

  it('maps a guest session and preserves its optional id', () => {
    expect(mapShopPurchaseSessionToAuthInput({ kind: 'guest', guestId: 'guest-1' })).toEqual({
      kind: 'guest',
      guestId: 'guest-1',
    });
  });

  it('maps a user session and trims its user id', () => {
    expect(mapShopPurchaseSessionToAuthInput({ kind: 'user', userId: '  user-1  ' })).toEqual({
      kind: 'user',
      userId: 'user-1',
    });
  });

  it('maps an empty user id to anonymous auth input', () => {
    expect(mapShopPurchaseSessionToAuthInput({ kind: 'user', userId: '   ' })).toEqual({ kind: 'anonymous' });
  });
});
