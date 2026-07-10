import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetBrowserSupabaseClient = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/browser', () => ({
  getBrowserSupabaseClient: mockGetBrowserSupabaseClient,
}));

const { loginWithPassword, logoutCurrentUser, registerWithPassword } = await import('@/lib/auth/client');

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('auth client', () => {
  it('logs in with normalized credentials', async () => {
    const signInWithPassword = vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null }));
    mockGetBrowserSupabaseClient.mockReturnValue({ auth: { signInWithPassword } });

    await expect(loginWithPassword(' PLAYER@example.com ', 'secret-value')).resolves.toBeUndefined();
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'player@example.com', password: 'secret-value' });
  });

  it('logs out through the shared Supabase browser client', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    mockGetBrowserSupabaseClient.mockReturnValue({ auth: { signOut } });

    await expect(logoutCurrentUser()).resolves.toBeUndefined();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('ends an anonymous guest session before registering an account through the server API', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    const signInWithPassword = vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null }));
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { user: { is_anonymous: true } } } })),
        signOut,
        signInWithPassword,
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, userId: 'user-1', displayName: 'Ada42', displayNameLocked: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(registerWithPassword(' PLAYER@example.com ', 'secret-value', '  Ada42 ')).resolves.toEqual({
      needsEmailConfirmation: false,
    });

    expect(signOut).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/register', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ email: 'player@example.com', password: 'secret-value', displayName: 'Ada42' }),
    }));
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'player@example.com', password: 'secret-value' });
  });

  it('surfaces duplicate player names from the server registration API', async () => {
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: null } })),
        signOut: vi.fn(),
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: 'Dieser Name ist bereits vergeben.' } }), { status: 409 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(registerWithPassword('player@example.com', 'secret-value', 'Ada')).rejects.toThrow('Dieser Name ist bereits vergeben.');
  });

  it('logs in after the server has created the locked profile name', async () => {
    const signInWithPassword = vi.fn(async () => ({ data: { user: { id: 'user-1' } }, error: null }));
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: null } })),
        signOut: vi.fn(),
        signInWithPassword,
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, userId: 'user-1', displayName: 'Ada', displayNameLocked: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(registerWithPassword('player@example.com', 'secret-value', 'Ada')).resolves.toEqual({ needsEmailConfirmation: false });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'player@example.com', password: 'secret-value', displayName: 'Ada' }) }),
    );
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'player@example.com', password: 'secret-value' });
  });

  it('returns a readable German message for rejected login credentials', async () => {
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        signInWithPassword: vi.fn(async () => ({ data: { user: null }, error: { message: 'Invalid login credentials' } })),
      },
    });

    await expect(loginWithPassword('player@example.com', 'wrong-password')).rejects.toThrow(
      'E-Mail-Adresse oder Passwort ist falsch.',
    );
  });
});
