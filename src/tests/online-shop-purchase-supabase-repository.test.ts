import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ShopPurchaseRepository } from '@/online/shop/shop-purchase-repository';
import {
  createSupabaseShopPurchaseRepository,
  type ShopPurchaseRpcInvoker,
} from '@/online/shop/shop-purchase-supabase-repository';
import { getStaticShopReadModel } from '@/online/shop/shop-read-service';

const input = {
  userId: 'user-1',
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
} as const;

describe('online shop purchase Supabase repository', () => {
  it('implements the ShopPurchaseRepository interface', () => {
    const repository: ShopPurchaseRepository = createRepository(vi.fn());

    expect(repository.purchaseItem).toBeTypeOf('function');
  });

  it('returns a successful fake RPC result', async () => {
    const success = { ok: true, shop: getStaticShopReadModel() } as const;
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(success);
    const repository = createRepository(invokePurchaseRpc);

    await expect(repository.purchaseItem(input)).resolves.toBe(success);
    expect(invokePurchaseRpc).toHaveBeenCalledWith({
      userId: 'user-1',
      itemId: 'avatar-lahmacun',
      requestId: 'request-1',
    });
  });

  it('trims identifiers before invoking the RPC boundary', async () => {
    const success = { ok: true, shop: getStaticShopReadModel() } as const;
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue(success);
    const repository = createRepository(invokePurchaseRpc);

    await repository.purchaseItem({
      userId: ' user-1 ',
      itemId: ' avatar-lahmacun ',
      requestId: ' request-1 ',
    });

    expect(invokePurchaseRpc).toHaveBeenCalledWith(input);
  });

  it.each([
    'ITEM_NOT_FOUND',
    'ITEM_NOT_AVAILABLE',
    'ALREADY_OWNED',
    'NOT_ENOUGH_COINS',
    'PURCHASE_CONFLICT',
    'INVALID_REQUEST',
    'SERVER_ERROR',
  ] as const)('maps the %s RPC error', async (error) => {
    const repository = createRepository(vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue({
      ok: false,
      error,
    }));

    await expect(repository.purchaseItem(input)).resolves.toEqual({ ok: false, error });
  });

  it.each(['UNKNOWN_RPC_ERROR', null, undefined])(
    'maps an unknown RPC error to SERVER_ERROR',
    async (error) => {
      const repository = createRepository(
        vi.fn<ShopPurchaseRpcInvoker>().mockResolvedValue({ ok: false, error }),
      );

      await expect(repository.purchaseItem(input)).resolves.toEqual({
        ok: false,
        error: 'SERVER_ERROR',
      });
    },
  );

  it('maps an invoker exception to SERVER_ERROR', async () => {
    const repository = createRepository(
      vi.fn<ShopPurchaseRpcInvoker>().mockRejectedValue(new Error('RPC unavailable')),
    );

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'SERVER_ERROR',
    });
  });

  it('rejects empty identifiers without invoking the RPC boundary', async () => {
    const invokePurchaseRpc = vi.fn<ShopPurchaseRpcInvoker>();
    const repository = createRepository(invokePurchaseRpc);

    await expect(repository.purchaseItem({ ...input, requestId: '   ' })).resolves.toEqual({
      ok: false,
      error: 'INVALID_REQUEST',
    });
    expect(invokePurchaseRpc).not.toHaveBeenCalled();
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

function createRepository(invokePurchaseRpc: ShopPurchaseRpcInvoker): ShopPurchaseRepository {
  return createSupabaseShopPurchaseRepository({ invokePurchaseRpc });
}
