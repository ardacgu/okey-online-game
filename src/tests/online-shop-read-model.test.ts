import { describe, expect, it } from 'vitest';
import { de } from '@/i18n/de';
import { shopItems, type ShopItem } from '@/online/shop/shop-items';
import { buildShopReadModel } from '@/online/shop/shop-read-model';
import { getDefaultShopSelection } from '@/online/shop/shop-selection';

describe('online shop read model', () => {
  it('maps all current items without mutating the production catalog', () => {
    const originalItems = shopItems.map((item) => ({ ...item }));
    const selection = getDefaultShopSelection();
    const readModel = buildShopReadModel({
      items: shopItems,
      inventory: { coinBalance: 1_250, ownedItemIds: ['avatar-simit'] },
      selection,
    });

    expect(readModel.coinBalance).toBe(1_250);
    expect(readModel.items).toHaveLength(14);
    expect(readModel.items.every((item) => item.available === true)).toBe(true);
    expect(readModel.items.find((item) => item.id === 'avatar-simit')).toMatchObject({
      owned: true,
      selected: true,
      canBuy: false,
      canSelect: true,
      statusLabel: de.shop.active,
    });
    expect(readModel.items.find((item) => item.id === 'avatar-cay')).toMatchObject({
      owned: false,
      canBuy: false,
      canSelect: false,
      statusLabel: de.shop.notPurchased,
    });
    expect(readModel.items.find((item) => item.id === 'table-bazaar')).toMatchObject({
      owned: false,
      canBuy: true,
      canSelect: false,
      statusLabel: de.shop.notPurchased,
    });
    expect(shopItems).toEqual(originalItems);
  });

  it('marks owned items and selected ids without persisting changes', () => {
    const selection = getDefaultShopSelection();
    const inventory = { coinBalance: 0, ownedItemIds: ['avatar-simit'] };
    const readModel = buildShopReadModel({ items: shopItems, inventory, selection });

    expect(readModel.selectedAvatarId).toBe(selection.selectedAvatar);
    expect(readModel.selectedFrameId).toBe(selection.selectedFrame);
    expect(readModel.selectedTableDesignId).toBe(selection.selectedTableDesign);
    expect(readModel.items.filter((item) => item.selected).map((item) => item.id)).toEqual([
      selection.selectedAvatar,
    ]);
    expect(readModel.items.find((item) => item.id === 'avatar-simit')).toMatchObject({
      owned: true,
      selected: true,
      canBuy: false,
      canSelect: true,
      statusLabel: de.shop.active,
    });
    expect(inventory.ownedItemIds).toEqual(['avatar-simit']);
  });

  it('prepares statuses for future available items', () => {
    const availableItems: readonly ShopItem[] = [
      { ...shopItems[0], available: true },
      { ...shopItems[5], available: true },
      { ...shopItems[10], available: true },
    ];
    const readModel = buildShopReadModel({
      items: availableItems,
      inventory: { coinBalance: 100, ownedItemIds: ['avatar-simit', 'frame-wood'] },
      selection: {
        selectedAvatar: 'avatar-simit',
        selectedFrame: 'frame-bronze',
        selectedTableDesign: 'table-istanbul',
      },
    });

    expect(readModel.items.map(({ id, statusLabel }) => ({ id, statusLabel }))).toEqual([
      { id: 'avatar-simit', statusLabel: de.shop.active },
      { id: 'frame-wood', statusLabel: de.shop.purchased },
      { id: 'table-classic', statusLabel: de.shop.notPurchased },
    ]);
  });
});
