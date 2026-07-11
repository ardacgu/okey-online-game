import { describe, expect, it } from 'vitest';
import { shopItems, type ShopItem } from '@/online/shop/shop-items';
import {
  purchaseShopItemInMemory,
  type ShopPurchaseServiceInput,
  type ShopPurchaseState,
  type ShopPurchaseViewer,
} from '@/online/shop/shop-purchase-service';

const availableItem: ShopItem = { ...shopItems[1], available: true };
const secondAvailableItem: ShopItem = { ...shopItems[2], available: true };
const unavailableItem: ShopItem = { ...shopItems[1], available: false };
const user: ShopPurchaseViewer = { kind: 'user', userId: 'user-1' };
const validRequest = { itemId: availableItem.id, requestId: 'request-1' };

describe('online shop in-memory purchase service', () => {
  it('rejects an invalid request without changing state', () => {
    const state = createState();
    const output = purchase({ request: { itemId: availableItem.id }, state });

    expect(output.result).toEqual({ ok: false, error: 'INVALID_REQUEST' });
    expect(output.state).toBe(state);
  });

  it('rejects unauthenticated viewers without changing state', () => {
    const state = createState();
    const output = purchase({ viewer: { kind: 'anonymous' }, state });

    expect(output.result).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(output.state).toBe(state);
  });

  it('rejects guests without changing state', () => {
    const state = createState();
    const output = purchase({ viewer: { kind: 'guest' }, state });

    expect(output.result).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
    expect(output.state).toBe(state);
  });

  it('rejects an unknown item without changing state', () => {
    const state = createState();
    const output = purchase({ request: { itemId: 'missing-item', requestId: 'request-1' }, state });

    expect(output.result).toEqual({ ok: false, error: 'ITEM_NOT_FOUND' });
    expect(output.state).toBe(state);
  });

  it('rejects an unavailable item without changing state', () => {
    const state = createState();
    const output = purchase({ items: [unavailableItem], state });

    expect(output.result).toEqual({ ok: false, error: 'ITEM_NOT_AVAILABLE' });
    expect(output.state).toBe(state);
  });

  it('rejects an already owned item without changing state', () => {
    const state = createState({ ownedItemIds: [availableItem.id] });
    const output = purchase({ state });

    expect(output.result).toEqual({ ok: false, error: 'ALREADY_OWNED' });
    expect(output.state).toBe(state);
  });

  it('rejects a purchase with insufficient coins without changing state', () => {
    const state = createState({ coinBalance: availableItem.price - 1 });
    const output = purchase({ state });

    expect(output.result).toEqual({ ok: false, error: 'INSUFFICIENT_FUNDS' });
    expect(output.state).toBe(state);
  });

  it('returns a new state and read model after a successful purchase', () => {
    const state = createState({ coinBalance: 1_000 });
    const output = purchase({ state });

    expect(output.state).not.toBe(state);
    expect(output.state.coinBalance).toBe(1_000 - availableItem.price);
    expect(output.state.ownedItemIds).toEqual([availableItem.id]);
    expect(state).toEqual({ coinBalance: 1_000, ownedItemIds: [], processedRequests: {} });
    expect(output.result.ok).toBe(true);

    if (!output.result.ok) {
      throw new Error('Expected a successful fake purchase.');
    }

    expect(output.result.shop.coinBalance).toBe(1_000 - availableItem.price);
    expect(output.result.shop.items.find((item) => item.id === availableItem.id)).toMatchObject({
      owned: true,
      canBuy: false,
      canSelect: true,
    });
  });

  it('replays a processed request without deducting coins or adding ownership twice', () => {
    const firstOutput = purchase({ state: createState({ coinBalance: 1_000 }) });
    const replayOutput = purchase({ state: firstOutput.state });

    expect(replayOutput.state).toBe(firstOutput.state);
    expect(replayOutput.result).toBe(firstOutput.result);
    expect(replayOutput.state.coinBalance).toBe(1_000 - availableItem.price);
    expect(replayOutput.state.ownedItemIds).toEqual([availableItem.id]);
  });

  it('rejects reuse of a processed request id for another item', () => {
    const firstOutput = purchase({
      items: [availableItem, secondAvailableItem],
      state: createState({ coinBalance: 2_000 }),
    });
    const conflictOutput = purchase({
      items: [availableItem, secondAvailableItem],
      request: { itemId: secondAvailableItem.id, requestId: validRequest.requestId },
      state: firstOutput.state,
    });

    expect(conflictOutput.result).toEqual({ ok: false, error: 'PURCHASE_CONFLICT' });
    expect(conflictOutput.state).toBe(firstOutput.state);
  });
});

function createState(overrides: Partial<ShopPurchaseState> = {}): ShopPurchaseState {
  return {
    coinBalance: availableItem.price,
    ownedItemIds: [],
    processedRequests: {},
    ...overrides,
  };
}

function purchase(overrides: Partial<ShopPurchaseServiceInput> = {}) {
  return purchaseShopItemInMemory({
    request: validRequest,
    viewer: user,
    state: createState(),
    items: [availableItem],
    ...overrides,
  });
}
