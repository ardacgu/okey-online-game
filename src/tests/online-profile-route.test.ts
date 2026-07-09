import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineGameError } from '@/online/domain/errors';

const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockGetIdentityFromRequest = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/online/server/http', async () => {
  const actual = await vi.importActual<typeof import('@/online/server/http')>('@/online/server/http');

  return {
    ...actual,
    getIdentityFromRequest: mockGetIdentityFromRequest,
  };
});

const { GET, POST } = await import('@/app/api/online/profiles/route');

type ProfileRow = {
  user_id: string;
  display_name: string;
  updated_at: string;
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
  mockGetIdentityFromRequest.mockResolvedValue({ playerId: 'session-user-id', displayName: 'Session User' });
});

describe('online profile route', () => {
  it('returns the current session profile name', async () => {
    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as {
      profile: { userId: string; displayName: string; isGuest: boolean; requiresDisplayNameSetup: boolean };
    };

    expect(response.status).toBe(200);
    expect(data.profile).toEqual({
      userId: 'session-user-id',
      displayName: 'Session User',
      isGuest: false,
      requiresDisplayNameSetup: false,
    });
  });

  it('marks signed-in users without a stored profile name for one-time setup', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'Session User',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as { profile: { isGuest: boolean; requiresDisplayNameSetup: boolean } };

    expect(response.status).toBe(200);
    expect(data.profile).toMatchObject({ isGuest: false, requiresDisplayNameSetup: true });
  });

  it('marks anonymous Supabase users as guests without editable name setup', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'guest-user-id',
      displayName: 'Spieler 4827',
      isAnonymous: true,
      hasStoredProfileName: false,
    });

    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as { profile: { displayName: string; isGuest: boolean; requiresDisplayNameSetup: boolean } };

    expect(response.status).toBe(200);
    expect(data.profile).toMatchObject({
      displayName: 'Spieler 4827',
      isGuest: true,
      requiresDisplayNameSetup: false,
    });
  });

  it('accepts a valid displayName request body', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(rows));

    const response = await POST(jsonRequest({ displayName: '  Ada   Lovelace  ' }));
    const data = (await response.json()) as { profile: { userId: string; displayName: string } };

    expect(response.status).toBe(200);
    expect(data.profile).toEqual({ userId: 'session-user-id', displayName: 'Ada Lovelace' });
    expect(rows.get('session-user-id')?.display_name).toBe('Ada Lovelace');
  });

  it('rejects an invalid request body without writing a profile', async () => {
    const rows = new Map<string, ProfileRow>();
    const client = createProfileClient(rows);
    mockCreateCookieSupabaseServerClient.mockResolvedValue(client);

    const response = await POST(jsonRequest({ display_name: 'Ada Lovelace' }));
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(400);
    expect(data.error.code).toBe('VALIDATION_ERROR');
    expect(client.upsert).not.toHaveBeenCalled();
    expect(rows.size).toBe(0);
  });

  it('rejects a missing Supabase session', async () => {
    mockGetIdentityFromRequest.mockRejectedValue(new OnlineGameError('UNAUTHORIZED', 'Bitte melde dich anonym an, bevor du online spielst.'));
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(new Map()));

    const response = await POST(jsonRequest({ displayName: 'Ada' }));
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(401);
    expect(data.error.code).toBe('UNAUTHORIZED');
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });

  it('uses the user id from the session and ignores browser-provided ids', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(rows));

    const response = await POST(jsonRequest({ displayName: 'Ada', user_id: 'browser-user-id', userId: 'browser-user-id' }));

    expect(response.status).toBe(200);
    expect(rows.has('session-user-id')).toBe(true);
    expect(rows.has('browser-user-id')).toBe(false);
  });

  it('logs only safe Supabase error fields in development', async () => {
    const error = {
      code: '42501',
      message: 'permission denied for table profiles',
      details: 'safe detail',
      hint: 'safe hint',
      access_token: 'secret-access-token',
      refresh_token: 'secret-refresh-token',
      apikey: 'secret-key',
    };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(new Map(), error));

    const response = await POST(jsonRequest({ displayName: 'Ada' }));
    const data = (await response.json()) as { developmentDetails: Record<string, string>; error: { message: string } };
    const loggedText = JSON.stringify(consoleError.mock.calls);

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Profil konnte nicht gespeichert werden.');
    expect(data.developmentDetails).toEqual({
      code: '42501',
      message: 'permission denied for table profiles',
      details: 'safe detail',
      hint: 'safe hint',
    });
    expect(loggedText).not.toContain('secret-access-token');
    expect(loggedText).not.toContain('secret-refresh-token');
    expect(loggedText).not.toContain('secret-key');
  });

  it('does not include tokens or keys in error responses', async () => {
    const error = {
      code: '42501',
      message: 'permission denied for table profiles',
      details: 'safe detail',
      hint: 'safe hint',
      access_token: 'secret-access-token',
      refresh_token: 'secret-refresh-token',
      apikey: 'secret-key',
    };
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(new Map(), error));

    const response = await POST(jsonRequest({ displayName: 'Ada' }));
    const responseText = JSON.stringify(await response.json());

    expect(response.status).toBe(400);
    expect(responseText).not.toContain('secret-access-token');
    expect(responseText).not.toContain('secret-refresh-token');
    expect(responseText).not.toContain('secret-key');
  });

  it('creates a profile', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(rows));

    const response = await POST(jsonRequest({ displayName: 'Ada' }));

    expect(response.status).toBe(200);
    expect(rows.size).toBe(1);
    expect(rows.get('session-user-id')?.display_name).toBe('Ada');
  });

  it('updates an existing profile', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createProfileClient(rows));

    const createResponse = await POST(jsonRequest({ displayName: 'Ada' }));
    const updateResponse = await POST(jsonRequest({ displayName: 'Ada Updated' }));

    expect(createResponse.status).toBe(200);
    expect(updateResponse.status).toBe(200);
    expect(rows.size).toBe(1);
    expect(rows.get('session-user-id')?.display_name).toBe('Ada Updated');
  });
});

function createProfileClient(rows: Map<string, ProfileRow>, error: unknown = null) {
  const upsert = vi.fn(async (row: ProfileRow) => {
    if (error) {
      return { error };
    }

    rows.set(row.user_id, row);

    return { error: null };
  });

  return {
    upsert,
    from(table: string) {
      expect(table).toBe('profiles');

      return { upsert };
    },
  };
}

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
