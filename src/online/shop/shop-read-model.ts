import { de } from '@/i18n/de';
import type { ShopItem } from './shop-items';
import {
  canBuyShopItem,
  canSelectOwnedShopItem,
  hasOwnedShopItem,
  normalizeCoinBalance,
  type ShopInventory,
} from './shop-inventory';
import type { ShopSelection } from './shop-selection';

export type ShopItemStatusLabel =
  | typeof de.shop.unavailable
  | typeof de.shop.notPurchased
  | typeof de.shop.active
  | typeof de.shop.purchased;

export type ShopReadModelItem = Readonly<{
  id: string;
  name: string;
  category: ShopItem['category'];
  rarity: ShopItem['rarity'];
  price: number;
  available: boolean;
  owned: boolean;
  selected: boolean;
  canBuy: boolean;
  canSelect: boolean;
  statusLabel: ShopItemStatusLabel;
}>;

export type ShopReadModel = Readonly<{
  coinBalance: number;
  items: readonly ShopReadModelItem[];
  selectedAvatarId: string;
  selectedFrameId: string;
  selectedTableDesignId: string;
}>;

export type BuildShopReadModelInput = Readonly<{
  items: readonly ShopItem[];
  inventory: ShopInventory;
  selection: ShopSelection;
}>;

function isSelectedShopItem(item: ShopItem, selection: ShopSelection): boolean {
  switch (item.category) {
    case 'avatar':
      return item.id === selection.selectedAvatar;
    case 'frame':
      return item.id === selection.selectedFrame;
    case 'table':
      return item.id === selection.selectedTableDesign;
  }
}

function getShopItemStatusLabel(item: ShopItem, owned: boolean, selected: boolean): ShopItemStatusLabel {
  if (!item.available) {
    return de.shop.unavailable;
  }

  if (selected) {
    return de.shop.active;
  }

  if (owned) {
    return de.shop.purchased;
  }

  return de.shop.notPurchased;
}

export function buildShopReadModel({ items, inventory, selection }: BuildShopReadModelInput): ShopReadModel {
  return {
    coinBalance: normalizeCoinBalance(inventory.coinBalance),
    items: items.map((item) => {
      const owned = hasOwnedShopItem(inventory, item.id);
      // A fallback selection id is not proof of ownership. Only persisted,
      // owned items may be presented as active.
      const selected = owned && isSelectedShopItem(item, selection);

      return {
        id: item.id,
        name: item.name,
        category: item.category,
        rarity: item.rarity,
        price: item.price,
        available: item.available,
        owned,
        selected,
        canBuy: canBuyShopItem(inventory, item),
        canSelect: canSelectOwnedShopItem(inventory, item),
        statusLabel: getShopItemStatusLabel(item, owned, selected),
      };
    }),
    selectedAvatarId: selection.selectedAvatar,
    selectedFrameId: selection.selectedFrame,
    selectedTableDesignId: selection.selectedTableDesign,
  };
}
