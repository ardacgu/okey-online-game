import type { ShopItem } from './shop-items';
import { canAffordShopItem, hasOwnedShopItem, normalizeCoinBalance, type ShopInventory } from './shop-inventory';
import {
  validateShopPurchaseRequest,
  type ShopPurchaseErrorCode,
  type ShopPurchaseResult,
  type ShopPurchaseSuccess,
} from './shop-purchase-contracts';
import { buildShopReadModel } from './shop-read-model';
import { getDefaultShopSelection, type ShopSelection } from './shop-selection';

export type ShopPurchaseViewer =
  | Readonly<{ kind: 'unauthenticated' }>
  | Readonly<{ kind: 'guest' }>
  | Readonly<{ kind: 'user'; userId: string }>;

export type ProcessedShopPurchase = Readonly<{
  itemId: string;
  result: ShopPurchaseSuccess;
}>;

export type ShopPurchaseState = Readonly<{
  coinBalance: number;
  ownedItemIds: readonly string[];
  processedRequests?: Readonly<Record<string, ProcessedShopPurchase>>;
}>;

export type ShopPurchaseServiceInput = Readonly<{
  request: unknown;
  viewer: ShopPurchaseViewer;
  state: ShopPurchaseState;
  items: readonly ShopItem[];
  selection?: ShopSelection;
}>;

export type ShopPurchaseServiceOutput = Readonly<{
  result: ShopPurchaseResult;
  state: ShopPurchaseState;
}>;

export function purchaseShopItemInMemory({
  request,
  viewer,
  state,
  items,
  selection = getDefaultShopSelection(),
}: ShopPurchaseServiceInput): ShopPurchaseServiceOutput {
  const validation = validateShopPurchaseRequest(request);

  if (!validation.ok) {
    return purchaseFailure(state, validation.error);
  }

  if (viewer.kind === 'unauthenticated' || (viewer.kind === 'user' && viewer.userId.trim().length === 0)) {
    return purchaseFailure(state, 'UNAUTHENTICATED');
  }

  if (viewer.kind === 'guest') {
    return purchaseFailure(state, 'GUEST_NOT_ALLOWED');
  }

  const { itemId, requestId } = validation.value;
  const processedRequests = state.processedRequests ?? {};
  const processedRequest = Object.prototype.hasOwnProperty.call(processedRequests, requestId)
    ? processedRequests[requestId]
    : undefined;

  if (processedRequest) {
    if (processedRequest.itemId !== itemId) {
      return purchaseFailure(state, 'PURCHASE_CONFLICT');
    }

    return { result: processedRequest.result, state };
  }

  const item = items.find((candidate) => candidate.id === itemId);

  if (!item) {
    return purchaseFailure(state, 'ITEM_NOT_FOUND');
  }

  if (!item.available) {
    return purchaseFailure(state, 'ITEM_NOT_AVAILABLE');
  }

  const inventory: ShopInventory = {
    coinBalance: normalizeCoinBalance(state.coinBalance),
    ownedItemIds: state.ownedItemIds,
  };

  if (hasOwnedShopItem(inventory, item.id)) {
    return purchaseFailure(state, 'ALREADY_OWNED');
  }

  if (!canAffordShopItem(inventory, item)) {
    return purchaseFailure(state, 'NOT_ENOUGH_COINS');
  }

  const nextInventory: ShopInventory = {
    coinBalance: inventory.coinBalance - item.price,
    ownedItemIds: [...inventory.ownedItemIds, item.id],
  };
  const result: ShopPurchaseSuccess = {
    ok: true,
    shop: buildShopReadModel({ items, inventory: nextInventory, selection }),
  };
  const nextState: ShopPurchaseState = {
    coinBalance: nextInventory.coinBalance,
    ownedItemIds: nextInventory.ownedItemIds,
    processedRequests: {
      ...processedRequests,
      [requestId]: { itemId, result },
    },
  };

  return { result, state: nextState };
}

function purchaseFailure(state: ShopPurchaseState, error: ShopPurchaseErrorCode): ShopPurchaseServiceOutput {
  return {
    result: { ok: false, error },
    state,
  };
}
