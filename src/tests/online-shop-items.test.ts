import { describe, expect, it } from 'vitest';
import { shopCategories, shopItems } from '@/online/shop/shop-items';

describe('online shop items', () => {
  it('defines every planned item in the three supported categories', () => {
    expect(shopCategories).toEqual(['avatar', 'frame', 'table']);
    expect(shopItems).toHaveLength(14);
    expect(new Set(shopItems.map((item) => item.id)).size).toBe(14);
    expect(new Set(shopItems.map((item) => item.category))).toEqual(new Set(shopCategories));
    expect(shopItems.map(({ name, category, rarity, price }) => ({ name, category, rarity, price }))).toEqual([
      { name: 'Simit', category: 'avatar', rarity: 'wood', price: 0 },
      { name: 'Lahmacun', category: 'avatar', rarity: 'bronze', price: 250 },
      { name: 'Döner', category: 'avatar', rarity: 'silver', price: 500 },
      { name: 'Baklava', category: 'avatar', rarity: 'gold', price: 1000 },
      { name: 'Çay', category: 'avatar', rarity: 'diamond', price: 2000 },
      { name: 'Holz', category: 'frame', rarity: 'wood', price: 0 },
      { name: 'Bronze', category: 'frame', rarity: 'bronze', price: 250 },
      { name: 'Silber', category: 'frame', rarity: 'silver', price: 500 },
      { name: 'Gold', category: 'frame', rarity: 'gold', price: 1000 },
      { name: 'Diamant', category: 'frame', rarity: 'diamond', price: 2000 },
      { name: 'Klassisch', category: 'table', rarity: 'common', price: 0 },
      { name: 'Türkisches Café', category: 'table', rarity: 'bronze', price: 500 },
      { name: 'Bazaar', category: 'table', rarity: 'gold', price: 1200 },
      { name: 'Istanbul', category: 'table', rarity: 'diamond', price: 2000 },
    ]);
  });

  it('keeps every item unavailable during the placeholder phase', () => {
    expect(shopItems.every((item) => item.available === false)).toBe(true);
  });
});
