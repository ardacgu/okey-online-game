import type { ShopItem } from './shop-items';
import type { ShopPurchaseResult } from './shop-purchase-contracts';
import type { ShopPurchaseRepository, ShopPurchaseRepositoryInput } from './shop-purchase-repository';
import { purchaseShopItemInMemory, type ShopPurchaseState } from './shop-purchase-service';
import type { ShopSelection } from './shop-selection';

export type InMemoryShopPurchaseRepositoryOptions = Readonly<{
  items: readonly ShopItem[];
  initialStates: Readonly<Record<string, ShopPurchaseState>>;
  selection?: ShopSelection;
}>;

export interface InMemoryShopPurchaseRepository extends ShopPurchaseRepository {
  getState(userId: string): ShopPurchaseState | undefined;
}

export function createInMemoryShopPurchaseRepository({
  items,
  initialStates,
  selection,
}: InMemoryShopPurchaseRepositoryOptions): InMemoryShopPurchaseRepository {
  const states = new Map(
    Object.entries(initialStates).map(([userId, state]) => [userId.trim(), clonePurchaseState(state)]),
  );

  return {
    async purchaseItem(input: ShopPurchaseRepositoryInput): Promise<ShopPurchaseResult> {
      const userId = input.userId.trim();
      const state = states.get(userId);

      if (!state) {
        return { ok: false, error: 'UNAUTHENTICATED' };
      }

      const output = purchaseShopItemInMemory({
        request: { itemId: input.itemId, requestId: input.requestId },
        viewer: { kind: 'user', userId },
        state,
        items,
        selection,
      });

      states.set(userId, output.state);

      return output.result;
    },

    getState(userId: string): ShopPurchaseState | undefined {
      const state = states.get(userId.trim());

      return state ? clonePurchaseState(state) : undefined;
    },
  };
}

function clonePurchaseState(state: ShopPurchaseState): ShopPurchaseState {
  return {
    coinBalance: state.coinBalance,
    ownedItemIds: [...state.ownedItemIds],
    processedRequests: { ...state.processedRequests },
  };
}
