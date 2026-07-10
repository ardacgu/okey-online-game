import type { ShopPurchaseServerIdentitySnapshot } from './shop-purchase-server-identity';

export type ShopPurchaseExistingIdentitySnapshot =
  | Readonly<{
      userId?: string | null;
      isAnonymous?: boolean | null;
      guestId?: string | null;
    }>
  | null
  | undefined;

/**
 * Accepts only identity data that was already determined on the server. It
 * does not resolve a session itself. Anonymous Supabase users remain guests;
 * only explicitly non-anonymous users may become purchase identities.
 *
 * This adapter must not expose service-role credentials, execute purchases,
 * change coins, or permit client wallet and inventory writes.
 */
export function mapExistingIdentityToShopPurchaseServerIdentity(
  identity: ShopPurchaseExistingIdentitySnapshot,
): ShopPurchaseServerIdentitySnapshot {
  const userId = identity?.userId?.trim();

  if (!userId || typeof identity?.isAnonymous !== 'boolean') {
    return { kind: 'none' };
  }

  if (identity.isAnonymous) {
    const guestId = identity.guestId?.trim();

    return guestId
      ? { kind: 'identity', userId, isAnonymous: true, guestId }
      : { kind: 'identity', userId, isAnonymous: true };
  }

  return { kind: 'identity', userId, isAnonymous: false };
}
