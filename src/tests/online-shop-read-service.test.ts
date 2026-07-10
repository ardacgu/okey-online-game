import { describe, expect, it } from 'vitest';
import { de } from '@/i18n/de';
import { getStaticShopReadModel } from '@/online/shop/shop-read-service';

describe('online shop read service', () => {
  it('builds the safe static fallback read model', () => {
    const readModel = getStaticShopReadModel();

    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items).toHaveLength(14);
    expect(readModel.items.every((item) => item.available === false)).toBe(true);
    expect(readModel.items.every((item) => item.owned === false)).toBe(true);
    expect(readModel.items.every((item) => item.canBuy === false)).toBe(true);
    expect(readModel.items.every((item) => item.canSelect === false)).toBe(true);
    expect(readModel.items.every((item) => item.statusLabel === de.shop.unavailable)).toBe(true);
  });

  it('returns independent read-model objects without persisting state', () => {
    const firstReadModel = getStaticShopReadModel();
    const secondReadModel = getStaticShopReadModel();

    expect(secondReadModel).toEqual(firstReadModel);
    expect(secondReadModel).not.toBe(firstReadModel);
    expect(secondReadModel.items).not.toBe(firstReadModel.items);
  });
});
