import { adminErrorResponse, readAdminJson } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { runOnlineCleanup } from '@/online/server/online-cleanup';
import type { OnlineCleanupPolicy } from '@/online/application/online-cleanup-service';

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdminIdentity();
    const policy = parseCleanupPolicy(await readAdminJson(request));
    const result = await runOnlineCleanup(policy);

    return Response.json({ ok: true, cleanup: result }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

function parseCleanupPolicy(body: unknown): OnlineCleanupPolicy {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }

  return {
    emptyRoomRetentionMs: readNonNegativeInteger(body, 'emptyRoomRetentionMs'),
    inactiveRoomRetentionMs: readNonNegativeInteger(body, 'inactiveRoomRetentionMs'),
    finishedGameRetentionMs: readNonNegativeInteger(body, 'finishedGameRetentionMs'),
    technicalDataRetentionMs: readNonNegativeInteger(body, 'technicalDataRetentionMs'),
  };
}

function readNonNegativeInteger(body: object, key: keyof OnlineCleanupPolicy): number | undefined {
  const value = (body as Record<string, unknown>)[key];

  return Number.isSafeInteger(value) && typeof value === 'number' && value >= 0 ? value : undefined;
}
