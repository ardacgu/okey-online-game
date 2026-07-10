import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());
const mockAssertUserIsNotBanned = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

vi.mock('@/admin/server/admin-ban-service', async () => {
  const actual = await vi.importActual<typeof import('@/admin/server/admin-ban-service')>(
    '@/admin/server/admin-ban-service',
  );

  return {
    ...actual,
    assertUserIsNotBanned: mockAssertUserIsNotBanned,
  };
});

const { getIdentityFromRequest } = await import('@/online/server/http');
const { OnlineGameError } = await import('@/online/domain/errors');

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
  mockAssertUserIsNotBanned.mockResolvedValue(undefined);
});

describe('online request identity', () => {
  it('uses the current profile display name instead of stale auth metadata', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createIdentityClient('Testspieler', 'Arda'));

    const identity = await getIdentityFromRequest(jsonRequest({ playerId: 'browser-user-id', displayName: 'Browser Name' }));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Testspieler',
      isAnonymous: false,
      hasStoredProfileName: true,
    });
  });

  it('treats unlocked registered profiles as requiring one-time name setup', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(
      createIdentityClient('AlterName', 'Arda', null, false, false),
    );

    const identity = await getIdentityFromRequest(jsonRequest({}));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Arda',
      isAnonymous: false,
      hasStoredProfileName: false,
    });
  });

  it('blocks deleted accounts before online actions can continue', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(
      createIdentityClient('Testspieler', 'Arda', null, false, true, '2026-07-10T10:00:00.000Z'),
    );

    await expect(getIdentityFromRequest(jsonRequest({}))).rejects.toEqual(
      new OnlineGameError('ACCOUNT_DELETED', 'Dieser Account wurde gelöscht.'),
    );
  });

  it('falls back to auth metadata when no profile exists', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createIdentityClient(null, 'Arda'));

    const identity = await getIdentityFromRequest(jsonRequest({}));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Arda',
      isAnonymous: false,
      hasStoredProfileName: false,
    });
  });

  it('falls back to auth metadata when the profile lookup fails', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createIdentityClient(null, 'Arda', { code: 'PGRST002', message: 'schema cache unavailable' }));

    const identity = await getIdentityFromRequest(jsonRequest({}));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Arda',
      isAnonymous: false,
      hasStoredProfileName: false,
    });
  });

  it('uses Spieler when neither a profile nor auth metadata provides a usable name', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createIdentityClient(null, ' '));

    const identity = await getIdentityFromRequest(jsonRequest({}));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Spieler',
      isAnonymous: false,
      hasStoredProfileName: false,
    });
  });

  it('keeps anonymous Supabase users marked as guests for lobby naming', async () => {
    mockCreateCookieSupabaseServerClient.mockResolvedValue(createIdentityClient(null, 'Spieler 4827', null, true));

    const identity = await getIdentityFromRequest(jsonRequest({}));

    expect(identity).toMatchObject({
      playerId: 'session-user-id',
      displayName: 'Spieler 4827',
      isAnonymous: true,
      hasStoredProfileName: false,
    });
  });
});

function createIdentityClient(
  profileDisplayName: string | null,
  metadataDisplayName: string,
  profileError: unknown = null,
  isAnonymous = false,
  displayNameLocked = true,
  accountDeletedAt: string | null = null,
) {
  return {
    auth: {
      getUser: vi.fn(async () => ({
        data: {
          user: {
            id: 'session-user-id',
            is_anonymous: isAnonymous,
            user_metadata: {
              display_name: metadataDisplayName,
            },
          },
        },
        error: null,
      })),
    },
    from(table: string) {
      expect(table).toBe('profiles');

      return {
        select(columns: string) {
          expect(columns).toBe('display_name, display_name_locked, account_deleted_at');

          return {
            eq(column: string, userId: string) {
              expect(column).toBe('user_id');
              expect(userId).toBe('session-user-id');

              return {
                maybeSingle: vi.fn(async () => ({
                  data: profileDisplayName
                    ? {
                      display_name: profileDisplayName,
                      display_name_locked: displayNameLocked,
                      account_deleted_at: accountDeletedAt,
                    }
                    : null,
                  error: profileError,
                })),
              };
            },
          };
        },
      };
    },
  };
}

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
