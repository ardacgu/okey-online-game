import type { OnlinePlayerIdentity } from '../domain/types';
import { getIdentityFromRequest } from '../server/http';
import {
  getShopPurchaseAnonymousStatusForIdentity,
  type ShopPurchaseSupabaseUserSnapshot,
} from './shop-purchase-anonymous-status';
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

export type GetShopPurchaseSupabaseUserSnapshot = (
  request: Request,
) => Promise<ShopPurchaseSupabaseUserSnapshot>;

export type ShopPurchaseCombinedIdentityDependencies = Readonly<{
  getUserSnapshot: GetShopPurchaseSupabaseUserSnapshot;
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

/**
 * Combines the project identity with an already supplied Supabase user
 * snapshot. The anonymous-status resolver verifies both IDs and rejects
 * missing or unknown status before an existing purchase identity is created.
 */
export async function resolveExistingIdentityForShopPurchaseFromProjectUser(
  request: Request,
  dependencies: ShopPurchaseCombinedIdentityDependencies,
): Promise<ShopPurchaseExistingIdentitySnapshot> {
  return resolveExistingIdentityForShopPurchaseFromProjectRequest(request, {
    getIdentity: dependencies.getIdentity,
    getAnonymousStatus: async (_request, identity) => {
      const userSnapshot = await dependencies.getUserSnapshot(request);

      return getShopPurchaseAnonymousStatusForIdentity(userSnapshot, identity.playerId);
    },
  });
}
