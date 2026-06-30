import type { ShopCategory, ShopItem, ShopRarity } from './shop-items';
import { normalizeCoinBalance, type ShopInventory } from './shop-inventory';
import { buildShopReadModel, type ShopReadModel } from './shop-read-model';
import { getDefaultShopSelection, type ShopSelection } from './shop-selection';

// This module is a pure mapping boundary only. It intentionally has no
// Supabase client import and performs no database or network access.
// TODO: Add a server-only row loader after the shop migration has been applied
// and verified. Keep the active API on getStaticShopReadModel until then.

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
  const fallbackSelection = getDefaultShopSelection();

  return {
    selectedAvatar: selectionRow?.selected_avatar_id ?? fallbackSelection.selectedAvatar,
    selectedFrame: selectionRow?.selected_frame_id ?? fallbackSelection.selectedFrame,
    selectedTableDesign: selectionRow?.selected_table_design_id ?? fallbackSelection.selectedTableDesign,
  };
}

export function buildSupabaseShopReadModelFromRows(rows: SupabaseShopReadRows): ShopReadModel {
  return buildShopReadModel({
    items: mapShopStorageRowsToItems(rows.itemRows),
    inventory: mapShopStorageRowsToInventory(rows.walletRow, rows.ownedItemRows),
    selection: mapShopStorageRowToSelection(rows.selectionRow),
  });
}
