import { shopItems } from '@/online/shop/shop-items';
import { getDefaultShopInventory } from '@/online/shop/shop-inventory';
import { buildShopReadModel } from '@/online/shop/shop-read-model';
import { getDefaultShopSelection } from '@/online/shop/shop-selection';

export function GET(): Response {
  return Response.json(
    buildShopReadModel({
      items: shopItems,
      inventory: getDefaultShopInventory(),
      selection: getDefaultShopSelection(),
    }),
  );
}
