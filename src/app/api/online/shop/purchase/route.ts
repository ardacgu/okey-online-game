import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { isOnlineGameError } from '@/online/domain/errors';
import type { ShopPurchaseSupabaseUserSnapshot } from '@/online/shop/shop-purchase-anonymous-status';
import type { ShopPurchaseResult } from '@/online/shop/shop-purchase-contracts';
import { mapExistingIdentityToShopPurchaseServerIdentity } from '@/online/shop/shop-purchase-identity-adapter';
import { resolveExistingIdentityForShopPurchaseFromProjectUser } from '@/online/shop/shop-purchase-real-identity-adapter';
import { createShopPurchaseRepositoryForRuntime } from '@/online/shop/shop-purchase-repository-factory';
import { mapServerIdentityToPurchaseSessionSnapshot } from '@/online/shop/shop-purchase-server-identity';
import { mapShopPurchaseSessionToAuthInput } from '@/online/shop/shop-purchase-session';
import { resolveShopPurchaseSessionFromSnapshot } from '@/online/shop/shop-purchase-session-resolver';
import { handleShopPurchase } from '@/online/shop/shop-purchase-use-case';

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readRequestBody(request);
    const supabase = shouldUseSupabaseRepository() ? await createCookieSupabaseServerClient() : null;
    const existingIdentity = await resolveExistingIdentityForShopPurchaseFromProjectUser(request, {
      getUserSnapshot: async () => getPurchaseSupabaseUserSnapshot(supabase),
    });
    const serverIdentity = mapExistingIdentityToShopPurchaseServerIdentity(existingIdentity);
    const sessionSnapshot = mapServerIdentityToPurchaseSessionSnapshot(serverIdentity);
    const session = resolveShopPurchaseSessionFromSnapshot(sessionSnapshot);
    const authInput = mapShopPurchaseSessionToAuthInput(session);
    const result = await handleShopPurchase({
      requestBody: body,
      authInput,
      repository: createShopPurchaseRepositoryForRuntime(supabase),
    });

    return Response.json(result, { status: statusForPurchaseResult(result) });
  } catch (error) {
    if (isOnlineGameError(error) && error.code === 'ACCOUNT_BANNED') {
      return Response.json({ ok: false, error: 'ACCOUNT_BANNED' }, { status: 403 });
    }

    throw error;
  }
}

async function getPurchaseSupabaseUserSnapshot(
  supabase: Awaited<ReturnType<typeof createCookieSupabaseServerClient>> | null,
): Promise<ShopPurchaseSupabaseUserSnapshot> {
  if (!supabase) {
    return null;
  }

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
    return 200;
  }

  switch (result.error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'UNAUTHENTICATED':
      return 401;
    case 'ACCOUNT_BANNED':
    case 'GUEST_NOT_ALLOWED':
      return 403;
    case 'ITEM_NOT_FOUND':
      return 404;
    case 'ITEM_NOT_AVAILABLE':
    case 'ALREADY_OWNED':
    case 'INSUFFICIENT_FUNDS':
    case 'PURCHASE_CONFLICT':
      return 409;
    default:
      return 500;
  }
}
