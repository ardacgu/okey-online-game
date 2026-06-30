import type { ShopPurchaseResult } from '@/online/shop/shop-purchase-contracts';
import type { ShopPurchaseRepository } from '@/online/shop/shop-purchase-repository';
import { handleShopPurchase } from '@/online/shop/shop-purchase-use-case';

const disabledPurchaseRepository: ShopPurchaseRepository = {
  async purchaseItem() {
    return { ok: false, error: 'SERVER_ERROR' };
  },
};

export async function POST(request: Request): Promise<Response> {
  const body = await readRequestBody(request);
  const result = await handleShopPurchase({
    requestBody: body,
    authInput: { kind: 'anonymous' },
    repository: disabledPurchaseRepository,
  });

  return Response.json(result, { status: statusForPurchaseResult(result) });
}

async function readRequestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function statusForPurchaseResult(result: ShopPurchaseResult): number {
  if (result.ok) {
    return 501;
  }

  switch (result.error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'UNAUTHENTICATED':
      return 401;
    case 'GUEST_NOT_ALLOWED':
      return 403;
    default:
      return 501;
  }
}
