import { shopItems } from './shop-items';
import { getDefaultShopInventory } from './shop-inventory';
import { buildShopReadModel, type ShopReadModel } from './shop-read-model';
import { getDefaultShopSelection } from './shop-selection';

export function getStaticShopReadModel(): ShopReadModel {
  return buildShopReadModel({
    items: shopItems,
    inventory: getDefaultShopInventory(),
    selection: getDefaultShopSelection(),
  });
}
