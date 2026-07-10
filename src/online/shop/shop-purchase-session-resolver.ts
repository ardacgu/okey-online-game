import type { ShopPurchaseSessionContext } from './shop-purchase-session';

export type ShopPurchaseSessionSnapshot =
  | Readonly<{ kind: 'anonymous' }>
  | Readonly<{ kind: 'guest'; guestId?: string }>
  | Readonly<{ kind: 'authenticated'; userId: string }>;

/**
 * Prepared server-side boundary that resolves only an already supplied
 * snapshot. Real session discovery must be connected separately later.
 *
 * This module must not write to a remote database, expose service-role
 * credentials to browser code, or execute purchases.
 */
export function resolveShopPurchaseSessionFromSnapshot(
  snapshot: ShopPurchaseSessionSnapshot,
): ShopPurchaseSessionContext {
  switch (snapshot.kind) {
    case 'anonymous':
      return { kind: 'anonymous' };
    case 'guest': {
      const guestId = snapshot.guestId?.trim();

      return guestId ? { kind: 'guest', guestId } : { kind: 'guest' };
    }
    case 'authenticated': {
      const userId = snapshot.userId.trim();

      return userId.length > 0 ? { kind: 'user', userId } : { kind: 'anonymous' };
    }
  }
}
