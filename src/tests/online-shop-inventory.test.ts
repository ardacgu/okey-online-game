import { describe, expect, it } from 'vitest';
import { shopItems } from '@/online/shop/shop-items';
import {
  canAffordShopItem,
  canBuyShopItem,
  canSelectOwnedShopItem,
  getDefaultShopInventory,
  hasOwnedShopItem,
  normalizeCoinBalance,
} from '@/online/shop/shop-inventory';

describe('online shop inventory foundations', () => {
  const currentItem = shopItems[1];
  const unavailableItem = { ...currentItem, available: false };

  it('starts with no coins and no owned items', () => {
    expect(getDefaultShopInventory()).toEqual({ coinBalance: 0, ownedItemIds: [] });
  });

  it('checks ownership without changing the inventory', () => {
    const inventory = { coinBalance: 0, ownedItemIds: [currentItem.id] };

    expect(hasOwnedShopItem(inventory, currentItem.id)).toBe(true);
    expect(hasOwnedShopItem(inventory, 'missing-item')).toBe(false);
    expect(inventory.ownedItemIds).toEqual([currentItem.id]);
  });

  it('checks whether the balance covers an item price', () => {
    expect(canAffordShopItem({ coinBalance: currentItem.price, ownedItemIds: [] }, currentItem)).toBe(true);
    expect(canAffordShopItem({ coinBalance: currentItem.price - 1, ownedItemIds: [] }, currentItem)).toBe(false);
  });

  it('allows the production catalog to be bought when the wallet is funded', () => {
    const fundedInventory = { coinBalance: 10_000, ownedItemIds: [] };

    expect(shopItems.every((item) => item.available === true)).toBe(true);
    expect(shopItems.every((item) => canBuyShopItem(fundedInventory, item))).toBe(true);
  });

  it('keeps explicitly unavailable items unbuyable', () => {
    const fundedInventory = { coinBalance: 10_000, ownedItemIds: [] };

    expect(canBuyShopItem(fundedInventory, unavailableItem)).toBe(false);
  });

  it('does not allow an owned item to be bought again', () => {
    const inventory = { coinBalance: currentItem.price, ownedItemIds: [currentItem.id] };

    expect(canBuyShopItem(inventory, currentItem)).toBe(false);
  });

  it('only permits selection for available owned items', () => {
    const ownedInventory = { coinBalance: 0, ownedItemIds: [currentItem.id] };

    expect(canSelectOwnedShopItem(ownedInventory, unavailableItem)).toBe(false);
    expect(canSelectOwnedShopItem(ownedInventory, currentItem)).toBe(true);
    expect(canSelectOwnedShopItem(getDefaultShopInventory(), currentItem)).toBe(false);
  });

  it('normalizes negative, fractional and invalid coin balances', () => {
    expect(normalizeCoinBalance(-100)).toBe(0);
    expect(normalizeCoinBalance(12.9)).toBe(12);
    expect(normalizeCoinBalance(Number.NaN)).toBe(0);
    expect(normalizeCoinBalance(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
