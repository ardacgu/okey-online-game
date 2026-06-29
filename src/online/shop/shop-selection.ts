import type { ShopCategory, ShopItem } from './shop-items';
import { shopCategories } from './shop-items';

export type SelectableShopCategory = ShopCategory;

export type ShopSelection = Readonly<{
  selectedAvatar: string;
  selectedFrame: string;
  selectedTableDesign: string;
}>;

export const selectableShopCategories: readonly SelectableShopCategory[] = shopCategories;

const defaultShopSelection: ShopSelection = {
  selectedAvatar: 'avatar-simit',
  selectedFrame: 'frame-wood',
  selectedTableDesign: 'table-classic',
};

export function getDefaultShopSelection(): ShopSelection {
  return { ...defaultShopSelection };
}

export function isSelectableShopItem(item: ShopItem): boolean {
  return item.available;
}

export function canSelectShopItem(item: ShopItem, ownedItemIds: ReadonlySet<string>): boolean {
  return isSelectableShopItem(item) && ownedItemIds.has(item.id);
}
