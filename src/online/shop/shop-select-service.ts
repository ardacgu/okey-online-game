import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type { ShopReadModel } from './shop-read-model';
import { getSupabaseShopReadModel } from './shop-supabase-read-service';

export const shopSelectionErrorCodes = [
  'UNAUTHENTICATED',
  'GUEST_NOT_ALLOWED',
  'ITEM_NOT_FOUND',
  'ITEM_NOT_OWNED',
  'INVALID_REQUEST',
  'SELECTION_FAILED',
] as const;

export type ShopSelectionErrorCode = (typeof shopSelectionErrorCodes)[number];

export type ShopSelectionResult =
  | Readonly<{ ok: true; shop: ShopReadModel }>
  | Readonly<{ ok: false; error: ShopSelectionErrorCode }>;

export function validateShopSelectionRequest(value: unknown):
  | Readonly<{ ok: true; itemId: string }>
  | Readonly<{ ok: false; error: 'INVALID_REQUEST' }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: 'INVALID_REQUEST' };
  }

  const itemId = (value as Record<string, unknown>).itemId;

  if (typeof itemId !== 'string' || itemId.trim().length === 0 || itemId.trim().length > 120) {
    return { ok: false, error: 'INVALID_REQUEST' };
  }

  return { ok: true, itemId: itemId.trim() };
}

export async function selectOwnedShopItem(
  client: SupabaseClient<Database>,
  userId: string,
  itemId: string,
): Promise<ShopSelectionResult> {
  try {
    const { data, error } = await client.rpc('select_shop_item', {
      p_user_id: userId,
      p_item_id: itemId,
    });

    if (error || !isRecord(data)) {
      return { ok: false, error: 'SELECTION_FAILED' };
    }

    if (data.ok !== true) {
      return { ok: false, error: mapSelectionError(data.error) };
    }

    return { ok: true, shop: await getSupabaseShopReadModel(client) };
  } catch {
    return { ok: false, error: 'SELECTION_FAILED' };
  }
}

function mapSelectionError(value: unknown): ShopSelectionErrorCode {
  return typeof value === 'string' && shopSelectionErrorCodes.includes(value as ShopSelectionErrorCode)
    ? (value as ShopSelectionErrorCode)
    : 'SELECTION_FAILED';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
