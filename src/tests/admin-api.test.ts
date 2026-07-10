import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireAdminIdentity = vi.hoisted(() => vi.fn());
const mockSearchAdminUsers = vi.hoisted(() => vi.fn());
const mockListAdminCoinAudit = vi.hoisted(() => vi.fn());
const mockAdjustAdminCoins = vi.hoisted(() => vi.fn());
const mockBanAdminUser = vi.hoisted(() => vi.fn());
const mockUnbanAdminUser = vi.hoisted(() => vi.fn());
const mockGetUserBanStatus = vi.hoisted(() => vi.fn());
const mockListAdminUserBanAudit = vi.hoisted(() => vi.fn());
const mockDeleteUserAccountByAdmin = vi.hoisted(() => vi.fn());

vi.mock('@/admin/server/admin-auth', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-auth')>(
    '@/admin/server/admin-auth',
  );

  return {
    ...actual,
    requireAdminIdentity: mockRequireAdminIdentity,
  };
});

vi.mock('@/admin/server/admin-coin-service', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-coin-service')>(
    '@/admin/server/admin-coin-service',
  );

  return {
    ...actual,
    searchAdminUsers: mockSearchAdminUsers,
    listAdminCoinAudit: mockListAdminCoinAudit,
    adjustAdminCoins: mockAdjustAdminCoins,
  };
});

vi.mock('@/admin/server/admin-ban-service', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-ban-service')>(
    '@/admin/server/admin-ban-service',
  );

  return {
    ...actual,
    banAdminUser: mockBanAdminUser,
    unbanAdminUser: mockUnbanAdminUser,
    getUserBanStatus: mockGetUserBanStatus,
    listAdminUserBanAudit: mockListAdminUserBanAudit,
  };
});

vi.mock('@/account/server/account-deletion-service', async () => {
  const actual = await vi.importActual<typeof import('@/account/server/account-deletion-service')>(
    '@/account/server/account-deletion-service',
  );

  return {
    ...actual,
    deleteUserAccountByAdmin: mockDeleteUserAccountByAdmin,
  };
});

const usersRoute = await import('@/app/api/admin/users/route');
const auditRoute = await import('@/app/api/admin/coin-audit/route');
const adjustRoute = await import('@/app/api/admin/coins/adjust/route');
const banRoute = await import('@/app/api/admin/users/ban/route');
const unbanRoute = await import('@/app/api/admin/users/unban/route');
const banStatusRoute = await import('@/app/api/admin/users/ban-status/route');
const deleteRoute = await import('@/app/api/admin/users/delete/route');
const { AdminAuthError } = await import('@/admin/server/admin-auth');

beforeEach(() => {
  vi.resetAllMocks();
  mockRequireAdminIdentity.mockResolvedValue({ userId: 'admin-user' });
  mockSearchAdminUsers.mockResolvedValue([
    { userId: 'target-user', displayName: 'Ada', coinBalance: 125, banStatus: { state: 'active' } },
  ]);
  mockListAdminCoinAudit.mockResolvedValue([]);
  mockGetUserBanStatus.mockResolvedValue({ state: 'active' });
  mockListAdminUserBanAudit.mockResolvedValue([]);
  mockAdjustAdminCoins.mockResolvedValue({
    ok: true,
    id: 'adjustment-1',
    adminUserId: 'admin-user',
    targetUserId: 'target-user',
    amountDelta: 50,
    balanceBefore: 125,
    balanceAfter: 175,
    reason: 'Testbonus',
    createdAt: '2026-07-10T10:00:00.000Z',
  });
  mockBanAdminUser.mockResolvedValue({
    ok: true,
    targetUserId: 'target-user',
    status: { state: 'temporary', bannedUntil: '2026-07-11T10:00:00.000Z', reason: 'Regelverstoß' },
  });
  mockUnbanAdminUser.mockResolvedValue({
    ok: true,
    targetUserId: 'target-user',
    status: { state: 'active' },
  });
  mockDeleteUserAccountByAdmin.mockResolvedValue({
    ok: true,
    targetUserId: 'target-user',
  });
});

describe('admin APIs', () => {
  it('returns 403 for non-admin users', async () => {
    mockRequireAdminIdentity.mockRejectedValue(
      new AdminAuthError('FORBIDDEN', 'Du hast keine Admin-Berechtigung.', 403),
    );

    const response = await usersRoute.GET(new Request('http://localhost/api/admin/users'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Du hast keine Admin-Berechtigung.',
      },
    });
  });

  it('lets admins search users with coin balances', async () => {
    const response = await usersRoute.GET(
      new Request('http://localhost/api/admin/users?query=Ada'),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      users: [{ userId: 'target-user', displayName: 'Ada', coinBalance: 125, banStatus: { state: 'active' } }],
    });
    expect(mockSearchAdminUsers).toHaveBeenCalledWith('Ada');
  });

  it('lets admins read the audit log for a user', async () => {
    mockListAdminCoinAudit.mockResolvedValue([
      {
        id: 'adjustment-1',
        adminUserId: 'admin-user',
        targetUserId: 'target-user',
        amountDelta: -25,
        balanceBefore: 125,
        balanceAfter: 100,
        reason: 'Korrektur',
        createdAt: '2026-07-10T10:00:00.000Z',
      },
    ]);

    const response = await auditRoute.GET(
      new Request('http://localhost/api/admin/coin-audit?userId=target-user'),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      audit: [
        {
          id: 'adjustment-1',
          adminUserId: 'admin-user',
          targetUserId: 'target-user',
          amountDelta: -25,
          balanceBefore: 125,
          balanceAfter: 100,
          reason: 'Korrektur',
          createdAt: '2026-07-10T10:00:00.000Z',
        },
      ],
    });
  });

  it('lets admins add coins through the server-side adjustment path', async () => {
    const response = await adjustRoute.POST(
      jsonRequest({ targetUserId: 'target-user', amountDelta: 50, reason: 'Testbonus' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      adjustment: {
        ok: true,
        id: 'adjustment-1',
        adminUserId: 'admin-user',
        targetUserId: 'target-user',
        amountDelta: 50,
        balanceBefore: 125,
        balanceAfter: 175,
        reason: 'Testbonus',
        createdAt: '2026-07-10T10:00:00.000Z',
      },
    });
    expect(mockAdjustAdminCoins).toHaveBeenCalledWith('admin-user', {
      targetUserId: 'target-user',
      amountDelta: 50,
      reason: 'Testbonus',
    });
  });

  it('blocks adjustments that would make the balance negative', async () => {
    mockAdjustAdminCoins.mockResolvedValue({
      ok: false,
      error: 'NEGATIVE_BALANCE',
      coinBalance: 10,
    });

    const response = await adjustRoute.POST(
      jsonRequest({ targetUserId: 'target-user', amountDelta: -50, reason: 'Korrektur' }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        code: 'NEGATIVE_BALANCE',
        message: 'Der Coin-Stand darf nicht negativ werden.',
      },
      coinBalance: 10,
    });
  });

  it('does not accept malformed adjustment bodies', async () => {
    const response = await adjustRoute.POST(
      jsonRequest({ targetUserId: 'target-user', amountDelta: 0, reason: 'x' }),
    );

    expect(response.status).toBe(400);
    expect(mockAdjustAdminCoins).not.toHaveBeenCalled();
  });

  it('returns 403 when a non-admin tries to ban a user', async () => {
    mockRequireAdminIdentity.mockRejectedValue(
      new AdminAuthError('FORBIDDEN', 'Du hast keine Admin-Berechtigung.', 403),
    );

    const response = await banRoute.POST(
      jsonRequest('/api/admin/users/ban', {
        targetUserId: 'target-user',
        isPermanent: true,
        reason: 'Regelverstoß',
      }),
    );

    expect(response.status).toBe(403);
    expect(mockBanAdminUser).not.toHaveBeenCalled();
  });

  it('lets admins temporarily ban a user', async () => {
    const response = await banRoute.POST(
      jsonRequest('/api/admin/users/ban', {
        targetUserId: 'target-user',
        isPermanent: false,
        bannedUntil: '2026-07-11T10:00:00.000Z',
        reason: 'Regelverstoß',
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      ban: {
        ok: true,
        targetUserId: 'target-user',
        status: { state: 'temporary', bannedUntil: '2026-07-11T10:00:00.000Z', reason: 'Regelverstoß' },
      },
    });
    expect(mockBanAdminUser).toHaveBeenCalledWith('admin-user', {
      targetUserId: 'target-user',
      isPermanent: false,
      bannedUntil: '2026-07-11T10:00:00.000Z',
      reason: 'Regelverstoß',
    });
  });

  it('lets admins permanently ban a user', async () => {
    mockBanAdminUser.mockResolvedValue({
      ok: true,
      targetUserId: 'target-user',
      status: { state: 'permanent', reason: 'Schwerer Regelverstoß' },
    });

    const response = await banRoute.POST(
      jsonRequest('/api/admin/users/ban', {
        targetUserId: 'target-user',
        isPermanent: true,
        reason: 'Schwerer Regelverstoß',
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      ban: {
        ok: true,
        targetUserId: 'target-user',
        status: { state: 'permanent', reason: 'Schwerer Regelverstoß' },
      },
    });
  });

  it('prevents admins from banning themselves', async () => {
    mockBanAdminUser.mockResolvedValue({ ok: false, error: 'SELF_BAN_NOT_ALLOWED' });

    const response = await banRoute.POST(
      jsonRequest('/api/admin/users/ban', {
        targetUserId: 'admin-user',
        isPermanent: true,
        reason: 'Selbsttest',
      }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        code: 'SELF_BAN_NOT_ALLOWED',
        message: 'Admins können sich nicht selbst sperren.',
      },
    });
  });

  it('lets admins unban a user and writes history through the service', async () => {
    const response = await unbanRoute.POST(
      jsonRequest('/api/admin/users/unban', {
        targetUserId: 'target-user',
        reason: 'Einspruch akzeptiert',
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      unban: {
        ok: true,
        targetUserId: 'target-user',
        status: { state: 'active' },
      },
    });
    expect(mockUnbanAdminUser).toHaveBeenCalledWith('admin-user', {
      targetUserId: 'target-user',
      reason: 'Einspruch akzeptiert',
    });
  });

  it('returns ban status and ban audit history', async () => {
    mockGetUserBanStatus.mockResolvedValue({ state: 'permanent', reason: 'Regelverstoß' });
    mockListAdminUserBanAudit.mockResolvedValue([
      {
        id: 'ban-audit-1',
        adminUserId: 'admin-user',
        targetUserId: 'target-user',
        action: 'ban',
        bannedUntil: null,
        reason: 'Regelverstoß',
        createdAt: '2026-07-10T10:00:00.000Z',
      },
    ]);

    const response = await banStatusRoute.GET(
      new Request('http://localhost/api/admin/users/ban-status?userId=target-user'),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: { state: 'permanent', reason: 'Regelverstoß' },
      audit: [
        {
          id: 'ban-audit-1',
          adminUserId: 'admin-user',
          targetUserId: 'target-user',
          action: 'ban',
          bannedUntil: null,
          reason: 'Regelverstoß',
          createdAt: '2026-07-10T10:00:00.000Z',
        },
      ],
    });
  });

  it('returns 403 when a non-admin tries to delete a user', async () => {
    mockRequireAdminIdentity.mockRejectedValue(
      new AdminAuthError('FORBIDDEN', 'Du hast keine Admin-Berechtigung.', 403),
    );

    const response = await deleteRoute.POST(
      jsonRequest('/api/admin/users/delete', {
        targetUserId: 'target-user',
        confirmation: 'LÖSCHEN',
        reason: 'Nutzerwunsch',
      }),
    );

    expect(response.status).toBe(403);
    expect(mockDeleteUserAccountByAdmin).not.toHaveBeenCalled();
  });

  it('lets admins delete another account through the server-side deletion path', async () => {
    const response = await deleteRoute.POST(
      jsonRequest('/api/admin/users/delete', {
        targetUserId: 'target-user',
        confirmation: 'LÖSCHEN',
        reason: 'Nutzerwunsch',
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      targetUserId: 'target-user',
    });
    expect(mockDeleteUserAccountByAdmin).toHaveBeenCalledWith('admin-user', {
      targetUserId: 'target-user',
      confirmation: 'LÖSCHEN',
      reason: 'Nutzerwunsch',
    });
  });

  it('prevents admins from deleting themselves', async () => {
    mockDeleteUserAccountByAdmin.mockResolvedValue({ ok: false, error: 'SELF_DELETE_NOT_ALLOWED' });

    const response = await deleteRoute.POST(
      jsonRequest('/api/admin/users/delete', {
        targetUserId: 'admin-user',
        confirmation: 'LÖSCHEN',
        reason: 'Selbsttest',
      }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        code: 'SELF_DELETE_NOT_ALLOWED',
        message: 'Admins können sich nicht selbst löschen.',
      },
    });
  });
});

function jsonRequest(pathOrBody: string | unknown, maybeBody?: unknown): Request {
  const path = typeof pathOrBody === 'string' ? pathOrBody : '/api/admin/coins/adjust';
  const body = typeof pathOrBody === 'string' ? maybeBody : pathOrBody;

  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
