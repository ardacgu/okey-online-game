import { adminErrorResponse } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { listAdminCoinAudit } from '@/admin/server/admin-coin-service';

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdminIdentity();
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') ?? '';
    const audit = await listAdminCoinAudit(userId);

    return Response.json({ ok: true, audit }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
