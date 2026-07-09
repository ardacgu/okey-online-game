import { de } from '@/i18n/de';
import type { ShopPurchaseResult } from '../shop/shop-purchase-contracts';
import type { ShopReadModel } from '../shop/shop-read-model';
import type { ShopSelectionResult } from '../shop/shop-select-service';

export async function loadOnlineShopReadModel(): Promise<ShopReadModel> {
  const response = await fetch('/api/online/shop', {
    method: 'GET',
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(de.shop.loadError);
  }

  return response.json() as Promise<ShopReadModel>;
}

export function purchaseOnlineShopItem(itemId: string, requestId: string): Promise<ShopPurchaseResult> {
  return postShopAction('/api/online/shop/purchase', { itemId, requestId });
}

export function selectOnlineShopItem(itemId: string): Promise<ShopSelectionResult> {
  return postShopAction('/api/online/shop/select', { itemId });
}

export function readShopActionError(error: string): string {
  return error in de.shop.actionErrors
    ? de.shop.actionErrors[error as keyof typeof de.shop.actionErrors]
    : de.shop.actionErrors.PURCHASE_FAILED;
}

async function postShopAction<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });

  return response.json() as Promise<T>;
}
