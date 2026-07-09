import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseShopReadModel } from '@/online/shop/shop-supabase-read-service';

export async function GET(): Promise<Response> {
  try {
    const supabase = await createCookieSupabaseServerClient();
    const readModel = await getSupabaseShopReadModel(supabase);

    return Response.json(readModel, {
      headers: { 'cache-control': 'no-store' },
    });
  } catch (error) {
    console.error('Online shop read failed.', error instanceof Error ? error.message : 'Unknown error');

    return Response.json(
      { ok: false, error: 'SHOP_READ_FAILED' },
      { status: 500, headers: { 'cache-control': 'no-store' } },
    );
  }
}
