import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/browser', () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const { saveOnlineProfileBestEffort } = await import('@/online/client/online-auth-client');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('online profile persistence client', () => {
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
