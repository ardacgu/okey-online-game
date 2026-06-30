import { describe, expect, it } from 'vitest';
import { shopItems, type ShopItem } from '@/online/shop/shop-items';
import { createInMemoryShopPurchaseRepository } from '@/online/shop/shop-purchase-in-memory-repository';
import type { ShopPurchaseRepositoryInput } from '@/online/shop/shop-purchase-repository';

const userId = 'user-1';
const availableItem: ShopItem = { ...shopItems[1], available: true };
const input: ShopPurchaseRepositoryInput = {
  userId,
  itemId: availableItem.id,
  requestId: 'request-1',
};

describe('online shop purchase repository boundary', () => {
  it('accepts userId, itemId and requestId through the repository input', () => {
    expect(input).toEqual({
      userId: 'user-1',
      itemId: 'avatar-lahmacun',
      requestId: 'request-1',
    });
  });

  it('performs a successful purchase against isolated in-memory state', async () => {
    const repository = createRepository();
    const result = await repository.purchaseItem(input);

    expect(result.ok).toBe(true);
    expect(repository.getState(userId)).toMatchObject({
      coinBalance: 750,
      ownedItemIds: [availableItem.id],
    });
  });

  it('handles the same request id idempotently without a second deduction', async () => {
    const repository = createRepository();
    const firstResult = await repository.purchaseItem(input);
    const firstState = repository.getState(userId);
    const replayResult = await repository.purchaseItem(input);
    const replayState = repository.getState(userId);

    expect(replayResult).toBe(firstResult);
    expect(replayState).toEqual(firstState);
    expect(replayState?.coinBalance).toBe(750);
    expect(replayState?.ownedItemIds).toEqual([availableItem.id]);
  });

  it('returns a structured error without changing in-memory state', async () => {
    const repository = createRepository();
    const initialState = repository.getState(userId);
    const result = await repository.purchaseItem({ ...input, itemId: 'missing-item' });

    expect(result).toEqual({ ok: false, error: 'ITEM_NOT_FOUND' });
    expect(repository.getState(userId)).toEqual(initialState);
  });

  it('keeps request ids isolated per user', async () => {
    const repository = createInMemoryShopPurchaseRepository({
      items: [availableItem],
      initialStates: {
        'user-1': { coinBalance: 1_000, ownedItemIds: [], processedRequests: {} },
        'user-2': { coinBalance: 1_000, ownedItemIds: [], processedRequests: {} },
      },
    });

    await repository.purchaseItem(input);
    await repository.purchaseItem({ ...input, userId: 'user-2' });

    expect(repository.getState('user-1')?.coinBalance).toBe(750);
    expect(repository.getState('user-2')?.coinBalance).toBe(750);
  });
});

function createRepository() {
  return createInMemoryShopPurchaseRepository({
    items: [availableItem],
    initialStates: {
      [userId]: {
        coinBalance: 1_000,
        ownedItemIds: [],
        processedRequests: {},
      },
    },
  });
}
