import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import {
  selectOwnedShopItem,
  validateShopSelectionRequest,
  type ShopSelectionResult,
} from '@/online/shop/shop-select-service';

export async function POST(request: Request): Promise<Response> {
  const validation = validateShopSelectionRequest(await readRequestBody(request));

  if (!validation.ok) {
    return Response.json(validation, { status: 400 });
  }

  if (!shouldUseSupabaseRepository()) {
    return Response.json({ ok: false, error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const supabase = await createCookieSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data.user;

  if (error || !user || typeof user.is_anonymous !== 'boolean') {
    return Response.json({ ok: false, error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  if (user.is_anonymous) {
    return Response.json({ ok: false, error: 'GUEST_NOT_ALLOWED' }, { status: 403 });
  }

  const result = await selectOwnedShopItem(supabase, user.id, validation.itemId);

  return Response.json(result, { status: statusForSelectionResult(result) });
}

async function readRequestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function statusForSelectionResult(result: ShopSelectionResult): number {
  if (result.ok) {
    return 200;
  }

  switch (result.error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'UNAUTHENTICATED':
      return 401;
    case 'GUEST_NOT_ALLOWED':
      return 403;
    case 'ITEM_NOT_FOUND':
      return 404;
    case 'ITEM_NOT_OWNED':
      return 409;
    default:
      return 500;
  }
}
