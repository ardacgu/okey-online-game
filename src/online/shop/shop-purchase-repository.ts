import type { ShopPurchaseResult } from './shop-purchase-contracts';

export type ShopPurchaseRepositoryInput = Readonly<{
  userId: string;
  itemId: string;
  requestId: string;
}>;

export type ShopPurchaseRepositoryResult = ShopPurchaseResult;

/**
 * Server-side persistence boundary for a future atomic shop purchase.
 *
 * Implementations must load prices and balances server-side, verify available
 * coins, and commit the coin deduction, ownership row, and idempotent request
 * record atomically. Browser clients must never write wallets or inventories
 * directly. Supabase service-role credentials must remain server-only.
 */
export interface ShopPurchaseRepository {
  purchaseItem(input: ShopPurchaseRepositoryInput): Promise<ShopPurchaseRepositoryResult>;
}
