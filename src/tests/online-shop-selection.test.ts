import { describe, expect, it } from 'vitest';
import { shopItems } from '@/online/shop/shop-items';
import {
  canSelectShopItem,
  getDefaultShopSelection,
  isSelectableShopItem,
  selectableShopCategories,
} from '@/online/shop/shop-selection';

describe('online shop selection foundations', () => {
  it('provides safe defaults for every supported category', () => {
    expect(selectableShopCategories).toEqual(['avatar', 'frame', 'table']);
    expect(getDefaultShopSelection()).toEqual({
      selectedAvatar: 'avatar-simit',
      selectedFrame: 'frame-wood',
      selectedTableDesign: 'table-classic',
    });
  });

  it('does not allow unavailable or unowned items to be selected', () => {
    const availableItem = shopItems[0];
    const unavailableItem = { ...availableItem, available: false };

    expect(isSelectableShopItem(unavailableItem)).toBe(false);
    expect(canSelectShopItem(unavailableItem, new Set([unavailableItem.id]))).toBe(false);
    expect(canSelectShopItem(availableItem, new Set())).toBe(false);
    expect(canSelectShopItem(availableItem, new Set([availableItem.id]))).toBe(true);
  });

  it('allows every current shop item to be selected once it is owned', () => {
    const ownedItemIds = new Set(shopItems.map(({ id }) => id));

    expect(shopItems.every((item) => item.available === true)).toBe(true);
    expect(shopItems.every((item) => canSelectShopItem(item, ownedItemIds))).toBe(true);
  });
});
