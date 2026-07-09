import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createShopPurchaseRpcInvoker,
  shopPurchaseRpcFunctionName,
  type ShopPurchaseRpcClient,
} from '@/online/shop/shop-purchase-rpc-invoker';
import type {
  ShopPurchaseRpcParams,
  ShopPurchaseRpcSuccess,
} from '@/online/shop/shop-purchase-supabase-repository';

const params: ShopPurchaseRpcParams = {
  userId: 'user-1',
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
};

const rpcSuccess: ShopPurchaseRpcSuccess = {
  ok: true,
  replayed: false,
  itemId: 'avatar-lahmacun',
  requestId: 'request-1',
  pricePaid: 250,
  coinBalance: 750,
  ownedItemIds: ['avatar-lahmacun'],
};

describe('online shop purchase RPC invoker', () => {
  it('uses the planned purchase_shop_item RPC name', () => {
    expect(shopPurchaseRpcFunctionName).toBe('purchase_shop_item');
  });

  it('maps repository identifiers to the SQL RPC parameters', async () => {
    const rpc = createRpcMock({ data: rpcSuccess, error: null });
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({ rpc });

    await invokePurchaseRpc(params);

    expect(rpc).toHaveBeenCalledWith('purchase_shop_item', {
      p_user_id: 'user-1',
      p_item_id: 'avatar-lahmacun',
      p_request_id: 'request-1',
    });
  });

  it('trims identifiers before invoking the RPC client', async () => {
    const rpc = createRpcMock({ data: rpcSuccess, error: null });
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({ rpc });

    await invokePurchaseRpc({
      userId: ' user-1 ',
      itemId: ' avatar-lahmacun ',
      requestId: ' request-1 ',
    });

    expect(rpc).toHaveBeenCalledWith('purchase_shop_item', {
      p_user_id: 'user-1',
      p_item_id: 'avatar-lahmacun',
      p_request_id: 'request-1',
    });
  });

  it('returns successful RPC data unchanged', async () => {
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({
      rpc: createRpcMock({ data: rpcSuccess, error: null }),
    });

    await expect(invokePurchaseRpc(params)).resolves.toBe(rpcSuccess);
  });

  it('returns planned domain-error data unchanged', async () => {
    const domainError = { ok: false, error: 'ITEM_NOT_AVAILABLE' } as const;
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({
      rpc: createRpcMock({ data: domainError, error: null }),
    });

    await expect(invokePurchaseRpc(params)).resolves.toBe(domainError);
  });

  it.each([
    new Error('RPC failed'),
    { code: 'PGRST000', message: 'Transport failed' },
    'transport-error',
  ])('maps an RPC client error to PURCHASE_FAILED', async (error) => {
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({
      rpc: createRpcMock({ data: null, error }),
    });

    await expect(invokePurchaseRpc(params)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('maps an RPC client exception to PURCHASE_FAILED', async () => {
    const rpc = vi.fn<ShopPurchaseRpcClient['rpc']>().mockRejectedValue(new Error('Offline'));
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({ rpc });

    await expect(invokePurchaseRpc(params)).resolves.toEqual({
      ok: false,
      error: 'PURCHASE_FAILED',
    });
  });

  it('rejects empty identifiers without invoking the RPC client', async () => {
    const rpc = vi.fn<ShopPurchaseRpcClient['rpc']>();
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({ rpc });

    await expect(invokePurchaseRpc({ ...params, userId: '   ' })).resolves.toEqual({
      ok: false,
      error: 'INVALID_REQUEST',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('passes no price, balance, or item object to the RPC client', async () => {
    const rpc = createRpcMock({ data: rpcSuccess, error: null });
    const invokePurchaseRpc = createShopPurchaseRpcInvoker({ rpc });

    await invokePurchaseRpc(params);

    const rpcInput = rpc.mock.calls[0]?.[1];
    expect(rpcInput).toEqual({
      p_user_id: 'user-1',
      p_item_id: 'avatar-lahmacun',
      p_request_id: 'request-1',
    });
    expect(rpcInput).not.toHaveProperty('price');
    expect(rpcInput).not.toHaveProperty('coinBalance');
    expect(rpcInput).not.toHaveProperty('item');
  });

  it('has no Supabase client, remote transport, or API-route dependency', () => {
    const invokerSource = readFileSync(
      join(process.cwd(), 'src/online/shop/shop-purchase-rpc-invoker.ts'),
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

    expect(invokerSource).not.toContain('@supabase');
    expect(invokerSource).not.toContain('createClient');
    expect(invokerSource).not.toContain('fetch(');
    expect(invokerSource).not.toContain('cookies(');
    expect(purchaseRouteSource).not.toContain('shop-purchase-rpc-invoker');
    expect(readRouteSource).not.toContain('shop-purchase-rpc-invoker');
  });
});

function createRpcMock(
  response: Awaited<ReturnType<ShopPurchaseRpcClient['rpc']>>,
) {
  return vi.fn<ShopPurchaseRpcClient['rpc']>().mockResolvedValue(response);
}
