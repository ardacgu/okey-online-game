import type { ShopItem } from './shop-items';
import { canAffordShopItem, hasOwnedShopItem, normalizeCoinBalance, type ShopInventory } from './shop-inventory';
import { resolveShopPurchaseActor, type ShopPurchaseAuthInput } from './shop-purchase-auth';
import {
  validateShopPurchaseRequest,
  type ShopPurchaseErrorCode,
  type ShopPurchaseResult,
  type ShopPurchaseSuccess,
} from './shop-purchase-contracts';
import { buildShopReadModel } from './shop-read-model';
import { getDefaultShopSelection, type ShopSelection } from './shop-selection';

export type ShopPurchaseViewer = ShopPurchaseAuthInput;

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

  const actor = resolveShopPurchaseActor(viewer);

  if (!actor.ok) {
    return purchaseFailure(state, actor.error);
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
    return purchaseFailure(state, 'INSUFFICIENT_FUNDS');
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
