import { resolveShopPurchaseActor, type ShopPurchaseAuthInput } from './shop-purchase-auth';
import { validateShopPurchaseRequest, type ShopPurchaseResult } from './shop-purchase-contracts';
import type { ShopPurchaseRepository } from './shop-purchase-repository';

export type HandleShopPurchaseInput = Readonly<{
  requestBody: unknown;
  authInput: ShopPurchaseAuthInput;
  repository: ShopPurchaseRepository;
}>;

export async function handleShopPurchase({
  requestBody,
  authInput,
  repository,
}: HandleShopPurchaseInput): Promise<ShopPurchaseResult> {
  const validation = validateShopPurchaseRequest(requestBody);

  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const actor = resolveShopPurchaseActor(authInput);

  if (!actor.ok) {
    return { ok: false, error: actor.error };
  }

  return repository.purchaseItem({
    userId: actor.viewer.userId,
    itemId: validation.value.itemId,
    requestId: validation.value.requestId,
  });
}
