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

  it('ends an anonymous guest session before registering an account', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    const signUp = vi.fn(async () => ({ data: { user: { id: 'user-1' }, session: null }, error: null }));
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { user: { is_anonymous: true } } } })),
        signOut,
        signUp,
      },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(registerWithPassword(' PLAYER@example.com ', 'secret-value', '  Ada   Lovelace ')).resolves.toEqual({
      needsEmailConfirmation: true,
    });

    expect(signOut).toHaveBeenCalledOnce();
    expect(signUp).toHaveBeenCalledWith({
      email: 'player@example.com',
      password: 'secret-value',
      options: { data: { display_name: 'Ada Lovelace' } },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stores the existing profile name when registration creates a session immediately', async () => {
    mockGetBrowserSupabaseClient.mockReturnValue({
      auth: {
        getSession: vi.fn(async () => ({ data: { session: null } })),
        signOut: vi.fn(),
        signUp: vi.fn(async () => ({ data: { user: { id: 'user-1' }, session: { access_token: 'session' } }, error: null })),
      },
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ profile: { userId: 'user-1', displayName: 'Ada' } }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(registerWithPassword('player@example.com', 'secret-value', 'Ada')).resolves.toEqual({
      needsEmailConfirmation: false,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/online/profiles',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ displayName: 'Ada' }) }),
    );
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
