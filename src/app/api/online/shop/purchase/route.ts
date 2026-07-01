import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import type { ShopPurchaseSupabaseUserSnapshot } from '@/online/shop/shop-purchase-anonymous-status';
import type { ShopPurchaseResult } from '@/online/shop/shop-purchase-contracts';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { resolveExistingIdentityForShopPurchaseFromProjectUser } from '@/online/shop/shop-purchase-real-identity-adapter';
import type { ShopPurchaseRepository } from '@/online/shop/shop-purchase-repository';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';
import { handleShopPurchase } from '@/online/shop/shop-purchase-use-case';

const disabledPurchaseRepository: ShopPurchaseRepository = {
  async purchaseItem() {
    return { ok: false, error: 'SERVER_ERROR' };
  },
};

export async function POST(request: Request): Promise<Response> {
  const body = await readRequestBody(request);
  const existingIdentity = await resolveExistingIdentityForShopPurchaseFromProjectUser(request, {
    getUserSnapshot: getPurchaseSupabaseUserSnapshot,
  });
  const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
  const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
  const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
  const authInput = mapShopPurchaseSessionToAuthInput(session);
  const result = await handleShopPurchase({
    requestBody: body,
    authInput,
    repository: disabledPurchaseRepository,
  });

  return Response.json(result, { status: statusForPurchaseResult(result) });
}

async function getPurchaseSupabaseUserSnapshot(): Promise<ShopPurchaseSupabaseUserSnapshot> {
  if (!shouldUseSupabaseRepository()) {
    return null;
  }

  const supabase = await createCookieSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data.user;

  if (error || !user) {
    return null;
  }

  return {
    id: user.id,
    is_anonymous: typeof user.is_anonymous === 'boolean' ? user.is_anonymous : null,
  };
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
