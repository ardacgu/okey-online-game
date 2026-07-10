import type { ShopItem } from './shop-items';
import { isSelectableShopItem, selectableShopCategories } from './shop-selection';

export type ShopInventory = Readonly<{
  coinBalance: number;
  ownedItemIds: readonly string[];
}>;

export function getDefaultShopInventory(): ShopInventory {
  return {
    coinBalance: 0,
    ownedItemIds: [],
  };
}

export function hasOwnedShopItem(inventory: ShopInventory, itemId: string): boolean {
  return inventory.ownedItemIds.includes(itemId);
}

export function normalizeCoinBalance(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
}

export function canAffordShopItem(inventory: ShopInventory, item: ShopItem): boolean {
  return Number.isFinite(item.price) && item.price >= 0 && normalizeCoinBalance(inventory.coinBalance) >= item.price;
}

export function canBuyShopItem(inventory: ShopInventory, item: ShopItem): boolean {
  return item.available && !hasOwnedShopItem(inventory, item.id) && canAffordShopItem(inventory, item);
}

export function canSelectOwnedShopItem(inventory: ShopInventory, item: ShopItem): boolean {
  return selectableShopCategories.includes(item.category) && isSelectableShopItem(item) && hasOwnedShopItem(inventory, item.id);
}
