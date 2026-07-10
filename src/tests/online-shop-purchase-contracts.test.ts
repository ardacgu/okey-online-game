import { describe, expect, it } from 'vitest';
import {
  shopPurchaseErrorCodes,
  shopPurchaseRequestValueMaxLength,
  validateShopPurchaseRequest,
  type ShopPurchaseErrorCode,
} from '@/online/shop/shop-purchase-contracts';

describe('online shop purchase contracts', () => {
  it('accepts and normalizes a valid request', () => {
    expect(
      validateShopPurchaseRequest({
        itemId: '  avatar-lahmacun  ',
        requestId: '  request-123  ',
      }),
    ).toEqual({
      ok: true,
      value: {
        itemId: 'avatar-lahmacun',
        requestId: 'request-123',
      },
    });
  });

  it.each([
    ['missing itemId', { requestId: 'request-123' }],
    ['empty itemId', { itemId: '   ', requestId: 'request-123' }],
    ['missing requestId', { itemId: 'avatar-lahmacun' }],
    ['empty requestId', { itemId: 'avatar-lahmacun', requestId: '   ' }],
    ['non-object request', 'avatar-lahmacun'],
    ['array request', ['avatar-lahmacun', 'request-123']],
  ])('rejects an invalid request: %s', (_caseName, request) => {
    expect(validateShopPurchaseRequest(request)).toEqual({ ok: false, error: 'INVALID_REQUEST' });
  });

  it('rejects values longer than the configured limit', () => {
    const tooLong = 'x'.repeat(shopPurchaseRequestValueMaxLength + 1);

    expect(validateShopPurchaseRequest({ itemId: tooLong, requestId: 'request-123' })).toEqual({
      ok: false,
      error: 'INVALID_REQUEST',
    });
    expect(validateShopPurchaseRequest({ itemId: 'avatar-lahmacun', requestId: tooLong })).toEqual({
      ok: false,
      error: 'INVALID_REQUEST',
    });
  });

  it('exposes every planned purchase error code', () => {
    const typedErrorCodes: readonly ShopPurchaseErrorCode[] = shopPurchaseErrorCodes;

    expect(typedErrorCodes).toEqual([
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
    ]);
  });
});
