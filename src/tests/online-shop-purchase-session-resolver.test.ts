import { describe, expect, it } from 'vitest';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';

describe('online shop purchase session resolver', () => {
  it('resolves an anonymous snapshot to an anonymous session context', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'anonymous' })).toEqual({ kind: 'anonymous' });
  });

  it('resolves a guest snapshot to a guest session context', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'guest' })).toEqual({ kind: 'guest' });
  });

  it('resolves an authenticated snapshot to a user session context', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'authenticated', userId: 'user-1' })).toEqual({
      kind: 'user',
      userId: 'user-1',
    });
  });

  it('trims authenticated user ids', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'authenticated', userId: '  user-1  ' })).toEqual({
      kind: 'user',
      userId: 'user-1',
    });
  });

  it('resolves an empty authenticated user id to anonymous', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'authenticated', userId: '   ' })).toEqual({
      kind: 'anonymous',
    });
  });

  it('trims an optional guest id and omits an empty one', () => {
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'guest', guestId: '  guest-1  ' })).toEqual({
      kind: 'guest',
      guestId: 'guest-1',
    });
    expect(resolveShopPurchaseSessionFromSnapshot({ kind: 'guest', guestId: '   ' })).toEqual({ kind: 'guest' });
  });
});
