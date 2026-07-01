import type { ShopPurchaseRepository } from './shop-purchase-repository';

/**
 * Returns a repository that never performs a purchase. Online shop purchases
 * are not enabled yet, so this implementation must not change coins, persist
 * ownership, invoke an RPC, or create any external client.
 */
export function createDisabledShopPurchaseRepository(): ShopPurchaseRepository {
  return {
    async purchaseItem() {
      return { ok: false, error: 'SERVER_ERROR' };
    },
  };
}

/**
 * Runtime boundary for future repository selection. It intentionally has no
 * enable flag yet: activating purchases must require an explicit reviewed
 * code change that provides the real server-only dependencies.
 */
export function createShopPurchaseRepositoryForRuntime(): ShopPurchaseRepository {
  return createDisabledShopPurchaseRepository();
}
