import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type { ShopPurchaseRepository } from './shop-purchase-repository';
import { createShopPurchaseRpcInvoker } from './shop-purchase-rpc-invoker';
import { createSupabaseShopPurchaseRepository } from './shop-purchase-supabase-repository';
import { getSupabaseShopReadModel } from './shop-supabase-read-service';

/**
 * Safe fallback for runtimes without a trusted Supabase server client.
 */
export function createDisabledShopPurchaseRepository(): ShopPurchaseRepository {
  return {
    async purchaseItem() {
      return { ok: false, error: 'PURCHASE_FAILED' };
    },
  };
}

/**
 * Runtime boundary for the reviewed server-only purchase RPC. The supplied
 * cookie client carries the authenticated user's JWT; prices and balances are
 * never accepted from the browser.
 */
export function createShopPurchaseRepositoryForRuntime(
  client: SupabaseClient<Database> | null = null,
): ShopPurchaseRepository {
  if (!client) {
    return createDisabledShopPurchaseRepository();
  }

  return createSupabaseShopPurchaseRepository({
    invokePurchaseRpc: createShopPurchaseRpcInvoker({
      async rpc(functionName, params) {
        if (functionName !== 'purchase_shop_item') {
          return { data: null, error: new Error('Unsupported shop RPC.') };
        }

        const response = await client.rpc('purchase_shop_item', {
          p_user_id: String(params.p_user_id ?? ''),
          p_item_id: String(params.p_item_id ?? ''),
          p_request_id: String(params.p_request_id ?? ''),
        });

        return { data: response.data, error: response.error };
      },
    }),
    loadShopReadModel: async () => getSupabaseShopReadModel(client),
  });
}
