import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockDeleteOwnAccount = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/account/server/account-deletion-service', async () => {
  const actual = await vi.importActual<typeof import('@/account/server/account-deletion-service')>(
    '@/account/server/account-deletion-service',
  );

  return {
    ...actual,
    deleteOwnAccount: mockDeleteOwnAccount,
  };
});

const accountDeleteRoute = await import('@/app/api/account/delete/route');

beforeEach(() => {
  vi.resetAllMocks();
  mockCreateCookieSupabaseServerClient.mockResolvedValue({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: 'target-user', is_anonymous: false } }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
  });
  mockDeleteOwnAccount.mockResolvedValue({ ok: true, targetUserId: 'target-user' });
});

describe('account delete API', () => {
  it('lets a signed-in non-guest delete their own account', async () => {
    const response = await accountDeleteRoute.POST(jsonRequest({ confirmation: 'LÖSCHEN', reason: 'Nutzerwunsch' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mockDeleteOwnAccount).toHaveBeenCalledWith('target-user', {
      confirmation: 'LÖSCHEN',
      reason: 'Nutzerwunsch',
    });
  });

  it('rejects guests', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue({
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: 'guest-user', is_anonymous: true } }, error: null })),
      },
    });

    const response = await accountDeleteRoute.POST(jsonRequest({ confirmation: 'LÖSCHEN', reason: 'Nutzerwunsch' }));

    expect(response.status).toBe(403);
    expect(mockDeleteOwnAccount).not.toHaveBeenCalled();
  });
});

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/account/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
