export type ShopCategory = 'avatar' | 'frame' | 'table';

export type ShopRarity = 'common' | 'wood' | 'bronze' | 'silver' | 'gold' | 'diamond';

export type ShopItem = Readonly<{
  id: string;
  name: string;
  category: ShopCategory;
  rarity: ShopRarity;
  price: number;
  available: boolean;
  description?: string;
}>;

export const shopCategories: readonly ShopCategory[] = ['avatar', 'frame', 'table'];

export const shopItems: readonly ShopItem[] = [
  { id: 'avatar-simit', name: 'Simit', category: 'avatar', rarity: 'wood', price: 0, available: false },
  { id: 'avatar-lahmacun', name: 'Lahmacun', category: 'avatar', rarity: 'bronze', price: 250, available: false },
  { id: 'avatar-doner', name: 'Döner', category: 'avatar', rarity: 'silver', price: 500, available: false },
  { id: 'avatar-baklava', name: 'Baklava', category: 'avatar', rarity: 'gold', price: 1000, available: false },
  { id: 'avatar-cay', name: 'Çay', category: 'avatar', rarity: 'diamond', price: 2000, available: false },
  { id: 'frame-wood', name: 'Holz', category: 'frame', rarity: 'wood', price: 0, available: false },
  { id: 'frame-bronze', name: 'Bronze', category: 'frame', rarity: 'bronze', price: 250, available: false },
  { id: 'frame-silver', name: 'Silber', category: 'frame', rarity: 'silver', price: 500, available: false },
  { id: 'frame-gold', name: 'Gold', category: 'frame', rarity: 'gold', price: 1000, available: false },
  { id: 'frame-diamond', name: 'Diamant', category: 'frame', rarity: 'diamond', price: 2000, available: false },
  { id: 'table-classic', name: 'Klassisch', category: 'table', rarity: 'common', price: 0, available: false },
  { id: 'table-turkish-cafe', name: 'Türkisches Café', category: 'table', rarity: 'bronze', price: 500, available: false },
  { id: 'table-bazaar', name: 'Bazaar', category: 'table', rarity: 'gold', price: 1200, available: false },
  { id: 'table-istanbul', name: 'Istanbul', category: 'table', rarity: 'diamond', price: 2000, available: false },
];
