import { describe, expect, it } from 'vitest';
import { getStaticShopReadModel } from '@/online/shop/shop-read-service';

describe('online shop read service', () => {
  it('builds the static production catalog read model', () => {
    const readModel = getStaticShopReadModel();

    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items).toHaveLength(14);
    expect(readModel.items.every((item) => item.available === true)).toBe(true);
    expect(readModel.items.every((item) => item.owned === false)).toBe(true);
    expect(readModel.items.every((item) => item.canSelect === false)).toBe(true);
    expect(readModel.items.filter((item) => item.canBuy).map((item) => item.id)).toEqual([
      'avatar-simit',
      'frame-wood',
      'table-classic',
    ]);
  });

  it('returns independent read-model objects without persisting state', () => {
    const firstReadModel = getStaticShopReadModel();
    const secondReadModel = getStaticShopReadModel();

    expect(secondReadModel).toEqual(firstReadModel);
    expect(secondReadModel).not.toBe(firstReadModel);
    expect(secondReadModel.items).not.toBe(firstReadModel.items);
  });
});
