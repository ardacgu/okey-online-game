import type { OnlinePlayerIdentity } from '../domain/types';
import { isOnlineGameError } from '../domain/errors';
import type { ShopPurchaseExistingIdentitySnapshot } from './shop-purchase-identity-adapter';

export type ResolvedShopPurchaseOnlineIdentity = Readonly<{
  identity: OnlinePlayerIdentity;
  isAnonymous: boolean | null;
  guestId?: string | null;
}>;

export type GetShopPurchaseOnlineIdentity = () => Promise<ResolvedShopPurchaseOnlineIdentity | null>;

/**
 * Server-side wrapper for an injected identity getter. It never resolves a
 * request or session by itself and does not call getIdentityFromRequest().
 *
 * The getter must provide the anonymous status separately because the shared
 * OnlinePlayerIdentity type does not contain it. Unknown status fails closed.
 * This wrapper performs no purchase, coin change, or database write.
 */
export async function resolveExistingIdentityForShopPurchase(
  getIdentity: GetShopPurchaseOnlineIdentity,
): Promise<ShopPurchaseExistingIdentitySnapshot> {
  let resolvedIdentity: ResolvedShopPurchaseOnlineIdentity | null;

  try {
    resolvedIdentity = await getIdentity();
  } catch (error) {
    if (isOnlineGameError(error) && error.code === 'ACCOUNT_BANNED') {
      throw error;
    }

    return null;
  }

  const userId = resolvedIdentity?.identity.playerId.trim();

  if (!userId || typeof resolvedIdentity?.isAnonymous !== 'boolean') {
    return null;
  }

  const guestId = resolvedIdentity.guestId?.trim();

  return guestId
    ? { userId, isAnonymous: resolvedIdentity.isAnonymous, guestId }
    : { userId, isAnonymous: resolvedIdentity.isAnonymous };
}
