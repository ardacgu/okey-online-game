import type { OnlinePlayerIdentity } from '../domain/types';
import { getIdentityFromRequest } from '../server/http';
import type { ShopPurchaseExistingIdentitySnapshot } from './shop-purchase-identity-adapter';
import { resolveExistingIdentityForShopPurchase } from './shop-purchase-request-identity';

export type GetShopPurchaseProjectIdentity = (
  request: Request,
) => Promise<OnlinePlayerIdentity | null>;

export type GetShopPurchaseAnonymousStatus = (
  request: Request,
  identity: OnlinePlayerIdentity,
) => Promise<boolean | null | undefined>;

export type ShopPurchaseProjectIdentityDependencies = Readonly<{
  getAnonymousStatus: GetShopPurchaseAnonymousStatus;
  getIdentity?: GetShopPurchaseProjectIdentity;
}>;

/**
 * Adapts the existing server-side online identity lookup for later purchases.
 * The online identity does not contain the Supabase anonymous flag, so that
 * status must be resolved explicitly from the same trusted server context.
 * Unknown status fails closed and can never create a purchase identity.
 *
 * Tests must inject fake dependencies. This adapter performs no purchase,
 * coin change, inventory write, or database write by itself.
 */
export async function resolveExistingIdentityForShopPurchaseFromProjectRequest(
  request: Request,
  dependencies: ShopPurchaseProjectIdentityDependencies,
): Promise<ShopPurchaseExistingIdentitySnapshot> {
  const getIdentity = dependencies.getIdentity ?? getIdentityFromRequest;

  return resolveExistingIdentityForShopPurchase(async () => {
    const identity = await getIdentity(request);

    if (!identity) {
      return null;
    }

    const anonymousStatus = await dependencies.getAnonymousStatus(request, identity);

    return {
      identity,
      isAnonymous: typeof anonymousStatus === 'boolean' ? anonymousStatus : null,
    };
  });
}
