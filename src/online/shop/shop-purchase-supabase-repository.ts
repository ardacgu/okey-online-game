import type {
  ShopPurchaseErrorCode,
  ShopPurchaseSuccess,
} from './shop-purchase-contracts';
import type {
  ShopPurchaseRepository,
  ShopPurchaseRepositoryInput,
  ShopPurchaseRepositoryResult,
} from './shop-purchase-repository';

export type ShopPurchaseRpcParams = Readonly<{
  userId: string;
  itemId: string;
  requestId: string;
}>;

export type ShopPurchaseRpcResult =
  | ShopPurchaseSuccess
  | Readonly<{ ok: false; error: string | null | undefined }>;

export type ShopPurchaseRpcInvoker = (
  params: ShopPurchaseRpcParams,
) => Promise<ShopPurchaseRpcResult>;

export type SupabaseShopPurchaseRepositoryOptions = Readonly<{
  invokePurchaseRpc: ShopPurchaseRpcInvoker;
}>;

const mappedRpcErrorCodes = new Set<ShopPurchaseErrorCode>([
  'ITEM_NOT_FOUND',
  'ITEM_NOT_AVAILABLE',
  'ALREADY_OWNED',
  'NOT_ENOUGH_COINS',
  'PURCHASE_CONFLICT',
  'INVALID_REQUEST',
  'SERVER_ERROR',
]);

/**
 * Prepared persistence adapter for a future atomic server-side purchase RPC.
 * It creates no Supabase client and performs no remote call by itself. The
 * injected RPC layer must resolve prices server-side, check balance and
 * ownership, and atomically persist coins, ownership, and request idempotency.
 */
export function createSupabaseShopPurchaseRepository({
  invokePurchaseRpc,
}: SupabaseShopPurchaseRepositoryOptions): ShopPurchaseRepository {
  return {
    async purchaseItem(
      input: ShopPurchaseRepositoryInput,
    ): Promise<ShopPurchaseRepositoryResult> {
      const params = normalizePurchaseRpcParams(input);

      if (!params) {
        return { ok: false, error: 'INVALID_REQUEST' };
      }

      try {
        const result = await invokePurchaseRpc(params);

        if (result.ok) {
          return result;
        }

        return { ok: false, error: mapShopPurchaseRpcError(result.error) };
      } catch {
        return { ok: false, error: 'SERVER_ERROR' };
      }
    },
  };
}

export function mapShopPurchaseRpcError(error: unknown): ShopPurchaseErrorCode {
  return typeof error === 'string' && mappedRpcErrorCodes.has(error as ShopPurchaseErrorCode)
    ? (error as ShopPurchaseErrorCode)
    : 'SERVER_ERROR';
}

function normalizePurchaseRpcParams(
  input: ShopPurchaseRepositoryInput,
): ShopPurchaseRpcParams | null {
  const userId = input.userId.trim();
  const itemId = input.itemId.trim();
  const requestId = input.requestId.trim();

  return userId && itemId && requestId ? { userId, itemId, requestId } : null;
}
