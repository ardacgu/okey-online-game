import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type { ShopPurchaseRepository } from '@/online/shop/shop-purchase-repository';
import {
  createDisabledShopPurchaseRepository,
  createShopPurchaseRepositoryForRuntime,
} from '@/online/shop/shop-purchase-repository-factory';

const input = {
  userId: 'user-1',
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
} as const;

describe('online shop purchase repository factory', () => {
  it('returns a disabled runtime repository implementing the repository interface', () => {
    const repository: ShopPurchaseRepository = createShopPurchaseRepositoryForRuntime();

    expect(repository.purchaseItem).toBeTypeOf('function');
  });

  it('returns PURCHASE_FAILED from the disabled repository', async () => {
    const repository = createDisabledShopPurchaseRepository();

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('keeps the runtime factory disabled without a trusted client', async () => {
    const repository = createShopPurchaseRepositoryForRuntime();

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('uses the purchase RPC when supplied a trusted server client', async () => {
    const rpc = async () => ({ data: { ok: false, error: 'ITEM_NOT_FOUND' }, error: null });
    const repository = createShopPurchaseRepositoryForRuntime({ rpc } as unknown as SupabaseClient<Database>);

    await expect(repository.purchaseItem(input)).resolves.toEqual({
      ok: false,
      error: 'ITEM_NOT_FOUND',
    });
  });

  it('uses only the server Supabase path and never the in-memory repository', () => {
    const factorySource = readFileSync(
      join(process.cwd(), 'src/online/shop/shop-purchase-repository-factory.ts'),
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

    expect(factorySource).not.toContain('createClient');
    expect(factorySource).toContain('shop-purchase-rpc-invoker');
    expect(factorySource).toContain('shop-purchase-supabase-repository');
    expect(factorySource).not.toContain('shop-purchase-in-memory-repository');
    expect(factorySource).not.toContain('coinBalance');
    expect(factorySource).not.toContain('ownedItemIds');
    expect(purchaseRouteSource).toContain('createShopPurchaseRepositoryForRuntime(supabase)');
    expect(readRouteSource).not.toContain('shop-purchase-repository-factory');
  });
});
