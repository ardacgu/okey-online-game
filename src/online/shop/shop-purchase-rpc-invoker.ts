import type {
  ShopPurchaseRpcInvoker,
  ShopPurchaseRpcParams,
} from './shop-purchase-supabase-repository';

export const shopPurchaseRpcFunctionName = 'purchase_shop_item';

export type ShopPurchaseRpcClientResponse = Readonly<{
  data: unknown;
  error: unknown;
}>;

export type ShopPurchaseRpcClient = Readonly<{
  rpc: (
    functionName: string,
    params: Readonly<Record<string, unknown>>,
  ) => Promise<ShopPurchaseRpcClientResponse>;
}>;

/**
 * Adapts a dependency-injected server RPC client to the purchase repository.
 * It creates no Supabase client and performs no call until the returned
 * invoker is explicitly invoked. Callers must supply only an already trusted,
 * server-side client and server-validated user identity.
 */
export function createShopPurchaseRpcInvoker(
  client: ShopPurchaseRpcClient,
): ShopPurchaseRpcInvoker {
  return async (params) => {
    const rpcParams = mapShopPurchaseRpcParams(params);

    if (!rpcParams) {
      return { ok: false, error: 'INVALID_REQUEST' };
    }

    try {
      const response = await client.rpc(shopPurchaseRpcFunctionName, rpcParams);

      if (response.error !== null && response.error !== undefined) {
        return { ok: false, error: 'PURCHASE_FAILED' };
      }

      return response.data;
    } catch {
      return { ok: false, error: 'PURCHASE_FAILED' };
    }
  };
}

function mapShopPurchaseRpcParams(
  params: ShopPurchaseRpcParams,
): Readonly<Record<string, unknown>> | null {
  const userId = params.userId.trim();
  const itemId = params.itemId.trim();
  const requestId = params.requestId.trim();

  if (!userId || !itemId || !requestId) {
    return null;
  }

  return {
    p_user_id: userId,
    p_item_id: itemId,
    p_request_id: requestId,
  };
}
