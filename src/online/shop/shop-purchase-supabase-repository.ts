import type { ShopPurchaseErrorCode } from './shop-purchase-contracts';
import type {
  ShopPurchaseRepository,
  ShopPurchaseRepositoryInput,
  ShopPurchaseRepositoryResult,
} from './shop-purchase-repository';
import type { ShopReadModel } from './shop-read-model';

export type ShopPurchaseRpcParams = Readonly<{
  userId: string;
  itemId: string;
  requestId: string;
}>;

export type ShopPurchaseRpcSuccess = Readonly<{
  ok: true;
  replayed: boolean;
  itemId: string;
  requestId: string;
  pricePaid: number;
  coinBalance: number;
  ownedItemIds: readonly string[];
}>;

export type ShopPurchaseRpcFailure = Readonly<{
  ok: false;
  error: string;
}>;

export type ShopPurchaseRpcResult = ShopPurchaseRpcSuccess | ShopPurchaseRpcFailure;

export type ShopPurchaseRpcInvoker = (
  params: ShopPurchaseRpcParams,
) => Promise<unknown>;

export type ShopPurchaseReadModelLoader = (userId: string) => Promise<ShopReadModel>;

export type SupabaseShopPurchaseRepositoryOptions = Readonly<{
  invokePurchaseRpc: ShopPurchaseRpcInvoker;
  loadShopReadModel: ShopPurchaseReadModelLoader;
}>;

const mappedRpcErrorCodes = new Set<ShopPurchaseErrorCode>([
  'UNAUTHENTICATED',
  'ACCOUNT_BANNED',
  'GUEST_NOT_ALLOWED',
  'ITEM_NOT_FOUND',
  'ITEM_NOT_AVAILABLE',
  'ALREADY_OWNED',
  'INSUFFICIENT_FUNDS',
  'PURCHASE_CONFLICT',
  'INVALID_REQUEST',
  'PURCHASE_FAILED',
]);

/**
 * Prepared persistence adapter for a future atomic server-side purchase RPC.
 * It creates no Supabase client and performs no remote call by itself. The
 * injected RPC layer must resolve prices server-side, check balance and
 * ownership, and atomically persist coins, ownership, and request idempotency.
 *
 * The planned RPC returns a raw atomic purchase result, not ShopReadModel.
 * After a validated success, the injected loader must fetch a fresh sanitized
 * read model. A failed read returns PURCHASE_FAILED; retrying the same request is
 * safe only because the RPC contract is idempotent.
 */
export function createSupabaseShopPurchaseRepository({
  invokePurchaseRpc,
  loadShopReadModel,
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

        if (isShopPurchaseRpcSuccess(result, params)) {
          const shop = await loadShopReadModel(params.userId);

          return { ok: true, shop };
        }

        if (isRecord(result) && result.ok === false) {
          return { ok: false, error: mapShopPurchaseRpcError(result.error) };
        }

        return { ok: false, error: 'PURCHASE_FAILED' };
      } catch {
        return { ok: false, error: 'PURCHASE_FAILED' };
      }
    },
  };
}

function isShopPurchaseRpcSuccess(
  result: unknown,
  params: ShopPurchaseRpcParams,
): result is ShopPurchaseRpcSuccess {
  if (!isRecord(result) || result.ok !== true) {
    return false;
  }

  return (
    typeof result.replayed === 'boolean' &&
    result.itemId === params.itemId &&
    result.requestId === params.requestId &&
    isNonNegativeInteger(result.pricePaid) &&
    isNonNegativeInteger(result.coinBalance) &&
    Array.isArray(result.ownedItemIds) &&
    result.ownedItemIds.every((itemId) => typeof itemId === 'string' && itemId.trim().length > 0)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export function mapShopPurchaseRpcError(error: unknown): ShopPurchaseErrorCode {
  return typeof error === 'string' && mappedRpcErrorCodes.has(error as ShopPurchaseErrorCode)
    ? (error as ShopPurchaseErrorCode)
    : 'PURCHASE_FAILED';
}

function normalizePurchaseRpcParams(
  input: ShopPurchaseRepositoryInput,
): ShopPurchaseRpcParams | null {
  const userId = input.userId.trim();
  const itemId = input.itemId.trim();
  const requestId = input.requestId.trim();

  return userId && itemId && requestId ? { userId, itemId, requestId } : null;
}
