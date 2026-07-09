import { adminErrorResponse } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { getUserBanStatus, listAdminUserBanAudit } from '@/admin/server/admin-ban-service';

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdminIdentity();
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') ?? '';
    const status = await getUserBanStatus(userId);
    const audit = await listAdminUserBanAudit(userId);

    return Response.json({ ok: true, status, audit }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
