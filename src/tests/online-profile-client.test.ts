import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/browser', () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const browserSupabase = await import('@/lib/supabase/browser');
const { ensureOnlineIdentity, saveOnlineProfileBestEffort } = await import('@/online/client/online-auth-client');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('online profile persistence client', () => {
  it('uses the server fallback identity route for Supabase guest sessions', async () => {
    vi.mocked(browserSupabase.createBrowserSupabaseClient).mockReturnValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as never);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/online/config') {
        return new Response(JSON.stringify({ mode: 'supabase' }));
      }

      return new Response(JSON.stringify({ ok: true, mode: 'supabase' }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureOnlineIdentity('Ada')).resolves.toEqual({ mode: 'supabase', developmentIdentity: null });
    expect(fetchMock).toHaveBeenCalledWith('/api/online/fallback-identity', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ displayName: 'Ada' }),
    }));
  });

  it('lets the server generate a persistent guest name when no name is provided', async () => {
    vi.mocked(browserSupabase.createBrowserSupabaseClient).mockReturnValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as never);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/online/config') {
        return new Response(JSON.stringify({ mode: 'supabase' }));
      }

      return new Response(JSON.stringify({ ok: true, mode: 'supabase' }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(ensureOnlineIdentity()).resolves.toEqual({ mode: 'supabase', developmentIdentity: null });
    expect(fetchMock).toHaveBeenCalledWith('/api/online/fallback-identity', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({}),
    }));
  });

  it('surfaces disabled anonymous auth from the server fallback identity route', async () => {
    vi.mocked(browserSupabase.createBrowserSupabaseClient).mockReturnValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    } as never);
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/online/config') {
        return new Response(JSON.stringify({ mode: 'supabase' }));
      }

      return new Response(JSON.stringify({ error: { message: 'Anonymous sign-ins are disabled' } }), { status: 400 });
    }));

    await expect(ensureOnlineIdentity('Ada')).rejects.toThrow('Anonymous sign-ins are disabled');
  });

  it('does not reject room setup when profile persistence returns an error', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Profil nicht verfuegbar' } }), { status: 400 }));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', fetchMock);

    await expect(saveOnlineProfileBestEffort({ mode: 'supabase', developmentIdentity: null }, 'Ada')).resolves.toBe(false);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/online/profiles',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ displayName: 'Ada' }) }),
    );
    expect(warning).toHaveBeenCalled();
  });

  it('stops waiting for an unresponsive profile request', async () => {
    vi.useFakeTimers();
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Fetch is aborted'), { name: 'AbortError' })))),
      ),
    );

    const saving = saveOnlineProfileBestEffort({ mode: 'supabase', developmentIdentity: null }, 'Ada');
    await vi.advanceTimersByTimeAsync(900);

    await expect(saving).resolves.toBe(false);
    expect(warning).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('does not perform profile persistence for the local development identity', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      saveOnlineProfileBestEffort(
        { mode: 'memory', developmentIdentity: { identity: { playerId: 'dev-1', displayName: 'Ada' }, token: 'token' } },
        'Ada',
      ),
    ).resolves.toBe(true);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
