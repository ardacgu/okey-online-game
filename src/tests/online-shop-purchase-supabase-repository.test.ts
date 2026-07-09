import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ShopPurchaseRepository } from '@/online/shop/shop-purchase-repository';
import {
  createSupabaseShopPurchaseRepository,
  type ShopPurchaseReadModelLoader,
  type ShopPurchaseRpcInvoker,
  type ShopPurchaseRpcSuccess,
} from '@/online/shop/shop-purchase-supabase-repository';
import { getStaticShopReadModel } from '@/online/shop/shop-read-service';

const input = {
  userId: 'user-1',
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
} as const;

const rpcSuccess: ShopPurchaseRpcSuccess = {
  ok: true,
  replayed: false,
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
  pricePaid: 250,
  coinBalance: 750,
  ownedItemIds: ['avatar-lahmacun'],
};

describe('online shop purchase Supabase repository', () => {
  it('implements the ShopPurchaseRepository interface', () => {
    const repository: ShopPurchaseRepository = createRepository(vi.fn());

    expect(repository.purchaseItem).toBeTypeOf('function');
  });

  it('maps the planned SQL success JSON to ShopPurchaseSuccess through a fresh read', async () => {
    const shop = getStaticShopReadModel();
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(rpcSuccess);
    const loadShopReadModel = vi.fn<ShopPurchaseReadModelLoader>().mockResolvedValue(shop);
    const repository = createRepository(invokePurchaseRpc, loadShopReadModel);

    await expect(repository.purchaseItem(input)).resolves.toEqual({ ok: true, shop });
    expect(invokePurchaseRpc).toHaveBeenCalledWith(input);
    expect(loadShopReadModel).toHaveBeenCalledWith('user-1');
  });

  it('trims identifiers before invoking the RPC boundary', async () => {
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(rpcSuccess);
    const repository = createRepository(invokePurchaseRpc);

    await repository.purchaseItem({
      userId: ' user-1 ',
      itemId: ' avatar-lahmacun ',
      requestId: ' request-1 ',
    });

    expect(invokePurchaseRpc).toHaveBeenCalledWith(input);
  });

  it.each([
    'UNAUTHENTICATED',
    'ACCOUNT_BANNED',
    'GUEST_NOT_ALLOWED',
    'ITEM_NOT_FOUND',
    'ITEM_NOT_AVAILABLE',
    'ALREADY_OWNED',
    'INSUFFICIENT_FUNDS',
    'PURCHASE_CONFLICT',
    'INVALID_REQUEST',
    'PURCHASE_FAILED',
  ] as const)('maps the planned SQL %s error', async (error) => {
    const loadShopReadModel = vi.fn<ShopPurchaseReadModelLoader>();
    const repository = createRepository(
      vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue({ ok: false, error }),
      loadShopReadModel,
    );

    await expect(repository.purchaseItem(input)).resolves.toEqual({ ok: false, error });
    expect(loadShopReadModel).not.toHaveBeenCalled();
  });

  it.each(['UNKNOWN_RPC_ERROR', null, undefined])(
    'maps an unknown SQL error to PURCHASE_FAILED',
    async (error) => {
      const repository = createRepository(
        vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue({ ok: false, error }),
      );

      await expect(repository.purchaseItem(input)).resolves.toEqual({
        ok: false,
        error: 'PURCHASE_FAILED',
      });
    },
  );

  it.each([
    null,
    undefined,
    {},
    { ok: true },
    { ...rpcSuccess, itemId: 'different-item' },
    { ...rpcSuccess, requestId: 'different-request' },
    { ...rpcSuccess, coinBalance: -1 },
    { ...rpcSuccess, ownedItemIds: [null] },
  ])('maps a missing or invalid RPC result to PURCHASE_FAILED', async (result) => {
    const loadShopReadModel = vi.fn<ShopPurchaseReadModelLoader>();
    const repository = createRepository(
      vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(result),
      loadShopReadModel,
    );

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
    expect(loadShopReadModel).not.toHaveBeenCalled();
  });

  it('maps an invoker exception to PURCHASE_FAILED', async () => {
    const repository = createRepository(
      vi.fn<ShopPurchaseRpcInvoker>().mockRejectedValue(new Error('RPC unavailable')),
    );

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('maps a post-purchase read exception to PURCHASE_FAILED', async () => {
    const repository = createRepository(
      vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(rpcSuccess),
      vi.fn<ShopPurchaseReadModelLoader>().mockRejectedValue(new Error('Read unavailable')),
    );

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('rejects empty identifiers without invoking either dependency', async () => {
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>();
    const loadShopReadModel = vi.fn<ShopPurchaseReadModelLoader>();
    const repository = createRepository(invokePurchaseRpc, loadShopReadModel);

    await expect(repository.purchaseItem({ ...input, requestId: '   ' })).resolves.toEqual({
      ok: false,
      error: 'INVALID_REQUEST',
    });
    expect(invokePurchaseRpc).not.toHaveBeenCalled();
    expect(loadShopReadModel).not.toHaveBeenCalled();
  });

  it('passes no frontend price or coin balance to the RPC invoker', async () => {
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(rpcSuccess);
    const repository = createRepository(invokePurchaseRpc);

    await repository.purchaseItem(input);

    expect(invokePurchaseRpc).toHaveBeenCalledWith({
      userId: 'user-1',
      itemId: 'avatar-lahmacun',
      requestId: 'request-1',
    });
    expect(invokePurchaseRpc.mock.calls[0]?.[0]).not.toHaveProperty('price');
    expect(invokePurchaseRpc.mock.calls[0]?.[0]).not.toHaveProperty('coinBalance');
  });

  it('has no Supabase client or active API-route dependency', () => {
    const repositorySource = readFileSync(
      join(process.cwd(), 'src/online/shop/shop-purchase-supabase-repository.ts'),
      'utf8',
    );
    const purchaseRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/purchase/route.ts'),
      'utf8',
    );
    const readRouteSource = readFileSync(
      join(process.cwd(), 'src/app/api/online/shop/route.ts'),
      'utf8',
    );

    expect(repositorySource).not.toContain('@supabase');
    expect(repositorySource).not.toContain('createClient');
    expect(repositorySource).not.toContain('.rpc(');
    expect(repositorySource).not.toContain('fetch(');
    expect(repositorySource).not.toContain('cookies(');
    expect(purchaseRouteSource).not.toContain('shop-purchase-supabase-repository');
    expect(readRouteSource).not.toContain('shop-purchase-supabase-repository');
  });
});

function createRepository(
  invokePurchaseRpc: ShopPurchaseRpcInvoker,
  loadShopReadModel: ShopPurchaseReadModelLoader = vi.fn(async () =>
    getStaticShopReadModel(),
  ),
): ShopPurchaseRepository {
  return createSupabaseShopPurchaseRepository({ invokePurchaseRpc, loadShopReadModel });
}
