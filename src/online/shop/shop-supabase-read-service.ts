import type { SupabaseClient } from '@supabase/supabase-js';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import type { Database } from '@/types/supabase';
import type { ShopCategory, ShopItem, ShopRarity } from './shop-items';
import { normalizeCoinBalance, type ShopInventory } from './shop-inventory';
import { buildShopReadModel, type ShopReadModel } from './shop-read-model';
import type { ShopSelection } from './shop-selection';

type ShopSupabaseClient = SupabaseClient<Database>;

export type ShopItemStorageRow = Readonly<{
  id: string;
  name: string;
  category: ShopCategory;
  rarity: ShopRarity;
  price: number;
  available: boolean;
  description: string | null;
}>;

export type ShopWalletStorageRow = Readonly<{
  user_id: string;
  coin_balance: number;
}>;

export type ShopOwnedItemStorageRow = Readonly<{
  user_id: string;
  item_id: string;
}>;

export type ShopSelectionStorageRow = Readonly<{
  user_id: string;
  selected_avatar_id: string | null;
  selected_frame_id: string | null;
  selected_table_design_id: string | null;
}>;

export type SupabaseShopReadRows = Readonly<{
  itemRows: readonly ShopItemStorageRow[];
  walletRow: ShopWalletStorageRow | null;
  ownedItemRows: readonly ShopOwnedItemStorageRow[];
  selectionRow: ShopSelectionStorageRow | null;
}>;

export function mapShopStorageRowsToItems(rows: readonly ShopItemStorageRow[]): readonly ShopItem[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    rarity: row.rarity,
    price: row.price,
    available: row.available,
    ...(row.description === null ? {} : { description: row.description }),
  }));
}

export function mapShopStorageRowsToInventory(
  walletRow: ShopWalletStorageRow | null,
  ownedItemRows: readonly ShopOwnedItemStorageRow[],
): ShopInventory {
  return {
    coinBalance: normalizeCoinBalance(walletRow?.coin_balance ?? 0),
    ownedItemIds: ownedItemRows.map((row) => row.item_id),
  };
}

export function mapShopStorageRowToSelection(selectionRow: ShopSelectionStorageRow | null): ShopSelection {
  return {
    selectedAvatar: selectionRow?.selected_avatar_id ?? '',
    selectedFrame: selectionRow?.selected_frame_id ?? '',
    selectedTableDesign: selectionRow?.selected_table_design_id ?? '',
  };
}

export function buildSupabaseShopReadModelFromRows(rows: SupabaseShopReadRows): ShopReadModel {
  return buildShopReadModel({
    items: mapShopStorageRowsToItems(rows.itemRows),
    inventory: mapShopStorageRowsToInventory(rows.walletRow, rows.ownedItemRows),
    selection: mapShopStorageRowToSelection(rows.selectionRow),
  });
}

export async function getSupabaseShopReadModel(client: ShopSupabaseClient): Promise<ShopReadModel> {
  const itemResult = await client
    .from('shop_items')
    .select('id, name, category, rarity, price, available, description')
    .order('category')
    .order('price')
    .order('id');

  if (itemResult.error) {
    throw createShopReadError('Supabase shop item read failed', itemResult.error);
  }

  const itemRows = parseShopItemRows(itemResult.data);
  const { data: authData, error: authError } = await client.auth.getUser();
  const user = authData.user;

  // Public catalogue reads also work without a session. Unknown anonymous
  // status is deliberately not treated as an authenticated shop owner.
  if (authError || !user || user.is_anonymous !== false) {
    return buildSupabaseShopReadModelFromRows({
      itemRows,
      walletRow: null,
      ownedItemRows: [],
      selectionRow: null,
    });
  }

  const [walletResult, ownedItemsResult, selectionResult] = await Promise.all([
    client.from('shop_wallets').select('user_id, coin_balance').eq('user_id', user.id).maybeSingle(),
    client.from('shop_owned_items').select('user_id, item_id').eq('user_id', user.id),
    client
      .from('shop_selections')
      .select('user_id, selected_avatar_id, selected_frame_id, selected_table_design_id')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  if (walletResult.error) {
    throw createShopReadError('Supabase shop wallet read failed', walletResult.error);
  }

  if (ownedItemsResult.error) {
    throw createShopReadError('Supabase shop ownership read failed', ownedItemsResult.error);
  }

  if (selectionResult.error) {
    throw createShopReadError('Supabase shop selection read failed', selectionResult.error);
  }

  return buildSupabaseShopReadModelFromRows({
    itemRows,
    walletRow: walletResult.data,
    ownedItemRows: ownedItemsResult.data,
    selectionRow: selectionResult.data,
  });
}

function createShopReadError(label: string, error: unknown): Error {
  const safeError = logSafeSupabaseError(label, error);
  const codeSuffix = safeError.code ? ` (${safeError.code})` : '';

  return new Error(`Shop data could not be read${codeSuffix}.`);
}

type SelectedShopItemRow = Pick<
  Database['public']['Tables']['shop_items']['Row'],
  'id' | 'name' | 'category' | 'rarity' | 'price' | 'available' | 'description'
>;

function parseShopItemRows(rows: SelectedShopItemRow[]): ShopItemStorageRow[] {
  return rows.map((row) => {
    if (!isShopCategory(row.category) || !isShopRarity(row.rarity)) {
      throw new Error(`Shop item ${row.id} has an unsupported category or rarity.`);
    }

    return {
      id: row.id,
      name: row.name,
      category: row.category,
      rarity: row.rarity,
      price: row.price,
      available: row.available,
      description: row.description,
    };
  });
}

function isShopCategory(value: string): value is ShopCategory {
  return value === 'avatar' || value === 'frame' || value === 'table';
}

function isShopRarity(value: string): value is ShopRarity {
  return value === 'common' || value === 'wood' || value === 'bronze' || value === 'silver' || value === 'gold' || value === 'diamond';
}
