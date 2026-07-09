import { adminErrorResponse } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { searchAdminUsers } from '@/admin/server/admin-coin-service';

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdminIdentity();
    const url = new URL(request.url);
    const query = url.searchParams.get('query') ?? '';
    const users = await searchAdminUsers(query);

    return Response.json({ ok: true, users }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
