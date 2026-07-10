import { describe, expect, it, vi } from 'vitest';
import type {
  ShopPurchaseRepository,
  ShopPurchaseRepositoryResult,
} from '@/online/shop/shop-purchase-repository';
import { getStaticShopReadModel } from '@/online/shop/shop-read-service';
import { handleShopPurchase } from '@/online/shop/shop-purchase-use-case';

const validRequest = {
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
};

describe('online shop purchase use case', () => {
  it('rejects an invalid request without calling the repository', async () => {
    const repository = createRepository();
    const result = await handleShopPurchase({
      requestBody: { itemId: validRequest.itemId },
      authInput: { kind: 'user', userId: 'user-1' },
      repository,
    });

    expect(result).toEqual({ ok: false, error: 'INVALID_REQUEST' });
    expect(repository.purchaseItem).not.toHaveBeenCalled();
  });

  it('rejects anonymous viewers without calling the repository', async () => {
    const repository = createRepository();
    const result = await handleShopPurchase({
      requestBody: validRequest,
      authInput: { kind: 'anonymous' },
      repository,
    });

    expect(result).toEqual({ ok: false, error: 'UNAUTHENTICATED' });
    expect(repository.purchaseItem).not.toHaveBeenCalled();
  });

  it('rejects guests without calling the repository', async () => {
    const repository = createRepository();
    const result = await handleShopPurchase({
      requestBody: validRequest,
      authInput: { kind: 'guest', guestId: 'guest-1' },
      repository,
    });

    expect(result).toEqual({ ok: false, error: 'GUEST_NOT_ALLOWED' });
    expect(repository.purchaseItem).not.toHaveBeenCalled();
  });

  it('passes normalized user and request values to the repository', async () => {
    const repository = createRepository({ ok: false, error: 'ITEM_NOT_AVAILABLE' });

    await handleShopPurchase({
      requestBody: {
        itemId: '  avatar-lahmacun  ',
        requestId: '  request-1  ',
      },
      authInput: { kind: 'user', userId: '  user-1  ' },
      repository,
    });

    expect(repository.purchaseItem).toHaveBeenCalledOnce();
    expect(repository.purchaseItem).toHaveBeenCalledWith({
      userId: 'user-1',
      itemId: 'avatar-lahmacun',
      requestId: 'request-1',
    });
  });

  it('returns a structured repository failure unchanged', async () => {
    const repositoryFailure = { ok: false, error: 'INSUFFICIENT_FUNDS' } as const;
    const repository = createRepository(repositoryFailure);
    const result = await handleShopPurchase({
      requestBody: validRequest,
      authInput: { kind: 'user', userId: 'user-1' },
      repository,
    });

    expect(result).toBe(repositoryFailure);
  });

  it('returns a successful repository result unchanged', async () => {
    const repositorySuccess = { ok: true, shop: getStaticShopReadModel() } as const;
    const repository = createRepository(repositorySuccess);
    const result = await handleShopPurchase({
      requestBody: validRequest,
      authInput: { kind: 'user', userId: 'user-1' },
      repository,
    });

    expect(result).toBe(repositorySuccess);
  });
});

function createRepository(result: ShopPurchaseRepositoryResult = { ok: false, error: 'PURCHASE_FAILED' }) {
  return {
    purchaseItem: vi.fn<ShopPurchaseRepository['purchaseItem']>().mockResolvedValue(result),
  } satisfies ShopPurchaseRepository;
}
