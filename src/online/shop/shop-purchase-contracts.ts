import type { ShopReadModel } from './shop-read-model';

export const shopPurchaseErrorCodes = [
  'UNAUTHENTICATED',
  'ACCOUNT_BANNED',
  'GUEST_NOT_ALLOWED',
  'ITEM_NOT_FOUND',
  'ITEM_NOT_AVAILABLE',
  'ALREADY_OWNED',
  'INSUFFICIENT_FUNDS',
  'INVALID_REQUEST',
  'PURCHASE_CONFLICT',
  'PURCHASE_FAILED',
] as const;

export type ShopPurchaseErrorCode = (typeof shopPurchaseErrorCodes)[number];

export type ShopPurchaseRequest = Readonly<{
  itemId: string;
  requestId: string;
}>;

export type ShopPurchaseSuccess = Readonly<{
  ok: true;
  shop: ShopReadModel;
}>;

export type ShopPurchaseFailure = Readonly<{
  ok: false;
  error: ShopPurchaseErrorCode;
}>;

export type ShopPurchaseResult = ShopPurchaseSuccess | ShopPurchaseFailure;

export type ShopPurchaseRequestValidation =
  | Readonly<{ ok: true; value: ShopPurchaseRequest }>
  | Readonly<{ ok: false; error: 'INVALID_REQUEST' }>;

export const shopPurchaseRequestValueMaxLength = 120;

export function validateShopPurchaseRequest(value: unknown): ShopPurchaseRequestValidation {
  if (!isRecord(value)) {
    return invalidShopPurchaseRequest();
  }

  const itemId = readRequestValue(value.itemId);
  const requestId = readRequestValue(value.requestId);

  if (itemId === null || requestId === null) {
    return invalidShopPurchaseRequest();
  }

  return {
    ok: true,
    value: { itemId, requestId },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequestValue(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalizedValue = value.trim();

  if (normalizedValue.length === 0 || normalizedValue.length > shopPurchaseRequestValueMaxLength) {
    return null;
  }

  return normalizedValue;
}

function invalidShopPurchaseRequest(): ShopPurchaseRequestValidation {
  return { ok: false, error: 'INVALID_REQUEST' };
}
