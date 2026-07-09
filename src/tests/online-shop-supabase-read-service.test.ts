import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { de } from '@/i18n/de';
import type { Database } from '@/types/supabase';
import {
  buildSupabaseShopReadModelFromRows,
  getSupabaseShopReadModel,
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

  it('does not invent an active selection when no row exists', () => {
    expect(mapShopStorageRowToSelection(null)).toEqual({
      selectedAvatar: '',
      selectedFrame: '',
      selectedTableDesign: '',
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

  it('loads public catalogue data for a viewer without a session', async () => {
    const client = createShopReadClient({ user: null });

    const readModel = await getSupabaseShopReadModel(client.client);

    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items).toHaveLength(3);
    expect(readModel.items.find((item) => item.id === 'avatar-simit')).toMatchObject({
      available: true,
      owned: false,
      selected: false,
      statusLabel: de.shop.notPurchased,
    });
    expect(client.requestedTables).toEqual(['shop_items']);
  });

  it('loads wallet, ownership and selections for a non-anonymous user', async () => {
    const client = createShopReadClient({
      user: { id: userId, is_anonymous: false },
      walletRow: { user_id: userId, coin_balance: 750 },
      ownedItemRows: [{ user_id: userId, item_id: 'avatar-simit' }],
      selectionRow: {
        user_id: userId,
        selected_avatar_id: 'avatar-simit',
        selected_frame_id: null,
        selected_table_design_id: null,
      },
    });

    const readModel = await getSupabaseShopReadModel(client.client);

    expect(readModel.coinBalance).toBe(750);
    expect(readModel.items.find((item) => item.id === 'avatar-simit')).toMatchObject({
      owned: true,
      selected: true,
      statusLabel: de.shop.active,
    });
    expect(client.requestedTables).toEqual([
      'shop_items',
      'shop_wallets',
      'shop_owned_items',
      'shop_selections',
    ]);
  });

  it('uses zero coins when an authenticated user has no wallet row', async () => {
    const client = createShopReadClient({ user: { id: userId, is_anonymous: false }, walletRow: null });

    const readModel = await getSupabaseShopReadModel(client.client);

    expect(readModel.coinBalance).toBe(0);
  });

  it('does not load persistent inventory for anonymous Supabase users', async () => {
    const client = createShopReadClient({ user: { id: userId, is_anonymous: true } });

    const readModel = await getSupabaseShopReadModel(client.client);

    expect(readModel.coinBalance).toBe(0);
    expect(readModel.items.every((item) => item.owned === false)).toBe(true);
    expect(client.requestedTables).toEqual(['shop_items']);
  });
});

type ShopReadClientOptions = Readonly<{
  user: { id: string; is_anonymous: boolean } | null;
  walletRow?: { user_id: string; coin_balance: number } | null;
  ownedItemRows?: readonly { user_id: string; item_id: string }[];
  selectionRow?: {
    user_id: string;
    selected_avatar_id: string | null;
    selected_frame_id: string | null;
    selected_table_design_id: string | null;
  } | null;
}>;

function createShopReadClient(options: ShopReadClientOptions): {
  client: SupabaseClient<Database>;
  requestedTables: string[];
} {
  const requestedTables: string[] = [];
  const fullItemRows = itemRows.map((row, index) => ({
    ...row,
    created_at: `2026-07-01T00:00:0${index}Z`,
    updated_at: `2026-07-01T00:00:0${index}Z`,
  }));

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: options.user },
        error: options.user ? null : { name: 'AuthSessionMissingError' },
      }),
    },
    from(table: string) {
      requestedTables.push(table);

      if (table === 'shop_items') {
        const query = {
          order: vi.fn(),
        };
        query.order.mockReturnValueOnce(query).mockReturnValueOnce(query).mockResolvedValueOnce({
          data: fullItemRows,
          error: null,
        });

        return { select: vi.fn().mockReturnValue(query) };
      }

      const result =
        table === 'shop_wallets'
          ? { data: options.walletRow ?? null, error: null }
          : table === 'shop_owned_items'
            ? { data: options.ownedItemRows ?? [], error: null }
            : { data: options.selectionRow ?? null, error: null };
      const filteredQuery = {
        maybeSingle: vi.fn().mockResolvedValue(result),
        then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
      };

      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue(filteredQuery),
        }),
      };
    },
  };

  return {
    client: client as unknown as SupabaseClient<Database>,
    requestedTables,
  };
}
