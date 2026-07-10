import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireAdminIdentity = vi.hoisted(() => vi.fn());
const mockRunOnlineCleanup = vi.hoisted(() => vi.fn());

vi.mock('@/admin/server/admin-auth', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-auth')>(
    '@/admin/server/admin-auth',
  );

  return {
    ...actual,
    requireAdminIdentity: mockRequireAdminIdentity,
  };
});

vi.mock('@/online/server/online-cleanup', () => ({
  runOnlineCleanup: mockRunOnlineCleanup,
}));

const cleanupRoute = await import('@/app/api/admin/online-cleanup/route');
const { AdminAuthError } = await import('@/admin/server/admin-auth');

beforeEach(() => {
  vi.resetAllMocks();
  mockRequireAdminIdentity.mockResolvedValue({ userId: 'admin-user' });
  mockRunOnlineCleanup.mockResolvedValue({
    gameIds: [],
    roomIds: ['old-room'],
    deletedGameIds: [],
    deletedRoomIds: ['old-room'],
    deletedTechnicalRowCount: 0,
  });
});

describe('admin online cleanup API', () => {
  it('requires admin access', async () => {
    mockRequireAdminIdentity.mockRejectedValue(
      new AdminAuthError('FORBIDDEN', 'Du hast keine Admin-Berechtigung.', 403),
    );

    const response = await cleanupRoute.POST(jsonRequest({}));

    expect(response.status).toBe(403);
    expect(mockRunOnlineCleanup).not.toHaveBeenCalled();
  });

  it('runs cleanup with optional retention overrides', async () => {
    const response = await cleanupRoute.POST(jsonRequest({ emptyRoomRetentionMs: 1, inactiveRoomRetentionMs: 2, finishedGameRetentionMs: 3 }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      cleanup: {
        gameIds: [],
        roomIds: ['old-room'],
        deletedGameIds: [],
        deletedRoomIds: ['old-room'],
        deletedTechnicalRowCount: 0,
      },
    });
    expect(mockRunOnlineCleanup).toHaveBeenCalledWith({ emptyRoomRetentionMs: 1, inactiveRoomRetentionMs: 2, finishedGameRetentionMs: 3 });
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/admin/online-cleanup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
