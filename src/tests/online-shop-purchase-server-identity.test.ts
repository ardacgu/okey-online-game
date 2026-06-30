import { describe, expect, it } from 'vitest';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';

describe('online shop purchase server identity mapping', () => {
  it('maps a missing identity to an anonymous snapshot', () => {
    expect(mapServerIdentityToPurchaseSessionSnapshot({ kind: 'none' })).toEqual({ kind: 'anonymous' });
  });

  it('maps a non-anonymous identity to an authenticated snapshot', () => {
    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: 'user-1',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'authenticated', userId: 'user-1' });
  });

  it('maps an anonymous identity to a guest snapshot', () => {
    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: 'anonymous-user-1',
        isAnonymous: true,
      }),
    ).toEqual({ kind: 'guest' });
  });

  it('never maps an anonymous identity to authenticated', () => {
    const snapshot = mapServerIdentityToPurchaseSessionSnapshot({
      kind: 'identity',
      userId: 'anonymous-user-1',
      isAnonymous: true,
    });

    expect(snapshot.kind).toBe('guest');
    expect(snapshot).not.toEqual({ kind: 'authenticated', userId: 'anonymous-user-1' });
  });

  it('trims authenticated user ids', () => {
    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: '  user-1  ',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'authenticated', userId: 'user-1' });
  });

  it('maps an empty user id to anonymous', () => {
    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: '   ',
        isAnonymous: false,
      }),
    ).toEqual({ kind: 'anonymous' });
  });

  it('trims an optional guest id and omits an empty one', () => {
    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: 'anonymous-user-1',
        isAnonymous: true,
        guestId: '  guest-1  ',
      }),
    ).toEqual({ kind: 'guest', guestId: 'guest-1' });

    expect(
      mapServerIdentityToPurchaseSessionSnapshot({
        kind: 'identity',
        userId: 'anonymous-user-1',
        isAnonymous: true,
        guestId: '   ',
      }),
    ).toEqual({ kind: 'guest' });
  });
});
