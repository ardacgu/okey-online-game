import { describe, expect, it } from 'vitest';
import { de } from '@/i18n/de';
import {
  buildSupabaseShopReadModelFromRows,
  mapShopStorageRowsToInventory,
  mapShopStorageRowToSelection,
  type ShopItemStorageRow,
} from '@/online/shop/shop-supabase-read-service';

const userId = 'test-user-id';
const itemRows: readonly ShopItemStorageRow[] = [
  {
    id: 'avatar-simit',
    name: 'Simit',
    category: 'avatar',
    rarity: 'wood',
    price: 0,
    available: true,
    description: null,
  },
  {
    id: 'frame-wood',
    name: 'Holz',
    category: 'frame',
    rarity: 'wood',
    price: 0,
    available: false,
    description: 'Ein späterer Rahmen.',
  },
  {
    id: 'table-classic',
    name: 'Klassisch',
    category: 'table',
    rarity: 'common',
    price: 0,
    available: true,
    description: null,
  },
];

describe('online shop Supabase read service mappings', () => {
  it('maps fake wallet and ownership rows without a Supabase client', () => {
    const inventory = mapShopStorageRowsToInventory(
      { user_id: userId, coin_balance: 750 },
      [
        { user_id: userId, item_id: 'avatar-simit' },
        { user_id: userId, item_id: 'frame-wood' },
      ],
    );

    expect(inventory).toEqual({
      coinBalance: 750,
      ownedItemIds: ['avatar-simit', 'frame-wood'],
    });
  });

  it('maps fake selection rows to domain selection ids', () => {
    const selection = mapShopStorageRowToSelection({
      user_id: userId,
      selected_avatar_id: 'avatar-simit',
      selected_frame_id: 'frame-wood',
      selected_table_design_id: 'table-classic',
    });

    expect(selection).toEqual({
      selectedAvatar: 'avatar-simit',
      selectedFrame: 'frame-wood',
      selectedTableDesign: 'table-classic',
    });
  });

  it('builds a read model from fake storage rows while keeping unavailable items locked', () => {
    const readModel = buildSupabaseShopReadModelFromRows({
      itemRows,
      walletRow: { user_id: userId, coin_balance: 750 },
      ownedItemRows: [
        { user_id: userId, item_id: 'avatar-simit' },
        { user_id: userId, item_id: 'frame-wood' },
      ],
      selectionRow: {
        user_id: userId,
        selected_avatar_id: 'avatar-simit',
        selected_frame_id: 'frame-wood',
        selected_table_design_id: 'table-classic',
      },
    });

    expect(readModel.coinBalance).toBe(750);
    expect(readModel.items).toHaveLength(3);
    expect(readModel.items.find((item) => item.id === 'avatar-simit')).toMatchObject({
      owned: true,
      selected: true,
      canBuy: false,
      canSelect: true,
      statusLabel: de.shop.active,
    });
    expect(readModel.items.find((item) => item.id === 'frame-wood')).toMatchObject({
      available: false,
      owned: true,
      selected: true,
      canBuy: false,
      canSelect: false,
      statusLabel: de.shop.unavailable,
    });
  });
});
