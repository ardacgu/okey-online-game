import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineGameError } from '@/online/domain/errors';

const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateSupabaseAdminClient = vi.hoisted(() => vi.fn());
const mockGetIdentityFromRequest = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: mockCreateSupabaseAdminClient,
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
  display_name_normalized: string | null;
  display_name_locked: boolean;
  account_deleted_at: string | null;
  updated_at: string;
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
  mockGetIdentityFromRequest.mockResolvedValue({
    playerId: 'session-user-id',
    displayName: 'SessionUser',
    isAnonymous: false,
    hasStoredProfileName: true,
  });
});

describe('online profile route', () => {
  it('returns the current locked session profile name', async () => {
    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as {
      profile: { userId: string; displayName: string; isGuest: boolean; requiresDisplayNameSetup: boolean; displayNameLocked: boolean };
    };

    expect(response.status).toBe(200);
    expect(data.profile).toEqual({
      userId: 'session-user-id',
      displayName: 'SessionUser',
      isGuest: false,
      requiresDisplayNameSetup: false,
      displayNameLocked: true,
    });
  });

  it('marks signed-in users without a stored profile name for one-time setup', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'SessionUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as { profile: { isGuest: boolean; requiresDisplayNameSetup: boolean; displayNameLocked: boolean } };

    expect(response.status).toBe(200);
    expect(data.profile).toMatchObject({ isGuest: false, requiresDisplayNameSetup: true, displayNameLocked: false });
  });

  it('marks anonymous Supabase users as guests without editable name setup', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'guest-user-id',
      displayName: 'Spieler 4827',
      isAnonymous: true,
      hasStoredProfileName: false,
    });

    const response = await GET(new Request('http://localhost/api/online/profiles'));
    const data = (await response.json()) as { profile: { displayName: string; isGuest: boolean; requiresDisplayNameSetup: boolean; displayNameLocked: boolean } };

    expect(response.status).toBe(200);
    expect(data.profile).toMatchObject({
      displayName: 'Spieler 4827',
      isGuest: true,
      requiresDisplayNameSetup: false,
      displayNameLocked: false,
    });
  });

  it('accepts and locks a valid one-time displayName request body', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'Arda',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: '  Arda42  ' }));
    const data = (await response.json()) as { profile: { userId: string; displayName: string; displayNameLocked: boolean } };

    expect(response.status).toBe(200);
    expect(data.profile).toEqual({ userId: 'session-user-id', displayName: 'Arda42', displayNameLocked: true });
    expect(rows.get('session-user-id')).toMatchObject({
      display_name: 'Arda42',
      display_name_normalized: 'arda42',
      display_name_locked: true,
    });
  });

  it('rejects names with spaces or special characters without writing a profile', async () => {
    const rows = new Map<string, ProfileRow>();
    const client = createProfileClient(rows);
    mockCreateSupabaseAdminClient.mockReturnValue(client);

    const response = await POST(jsonRequest({ displayName: 'Ada Lovelace' }));
    const data = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Nur Buchstaben und Zahlen sind erlaubt.');
    expect(client.insert).not.toHaveBeenCalled();
    expect(client.update).not.toHaveBeenCalled();
  });

  it('rejects a duplicate name case-insensitively', async () => {
    const rows = new Map<string, ProfileRow>([
      ['other-user-id', createProfileRow('other-user-id', 'Arda', true)],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'SessionUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: 'arda' }));
    const data = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Dieser Name ist bereits vergeben.');
    expect(rows.has('session-user-id')).toBe(false);
  });

  it('rejects a second registered user with the exact same fixed name', async () => {
    const rows = new Map<string, ProfileRow>();
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValueOnce({
      playerId: 'first-user-id',
      displayName: 'FirstUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const firstResponse = await POST(jsonRequest({ displayName: 'Murat' }));

    expect(firstResponse.status).toBe(200);

    mockGetIdentityFromRequest.mockResolvedValueOnce({
      playerId: 'second-user-id',
      displayName: 'SecondUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const secondResponse = await POST(jsonRequest({ displayName: 'Murat' }));
    const data = (await secondResponse.json()) as { error: { message: string } };

    expect(secondResponse.status).toBe(400);
    expect(data.error.message).toBe('Dieser Name ist bereits vergeben.');
    expect(rows.has('second-user-id')).toBe(false);
  });

  it('rejects mixed-case numeric duplicate names', async () => {
    const rows = new Map<string, ProfileRow>([
      ['other-user-id', createProfileRow('other-user-id', 'Arda123', true)],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'SessionUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: 'arda123' }));
    const data = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Dieser Name ist bereits vergeben.');
  });

  it('rejects legacy duplicate display names even when the legacy row has no normalized reservation', async () => {
    const rows = new Map<string, ProfileRow>([
      ['legacy-user-id', createProfileRow('legacy-user-id', 'Arda', false)],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'SessionUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: 'arda' }));
    const data = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Dieser Name ist bereits vergeben.');
  });

  it('allows reusing a name after the previous account was deleted', async () => {
    const deletedRow = createProfileRow('deleted-user-id', 'Arda', true);
    deletedRow.account_deleted_at = '2026-07-10T10:00:00.000Z';
    deletedRow.display_name_normalized = null;
    deletedRow.display_name_locked = false;
    const rows = new Map<string, ProfileRow>([
      ['deleted-user-id', deletedRow],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'SessionUser',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: 'Arda' }));

    expect(response.status).toBe(200);
    expect(rows.get('session-user-id')).toMatchObject({
      display_name: 'Arda',
      display_name_normalized: 'arda',
      display_name_locked: true,
    });
  });

  it('does not allow changing an already locked display name', async () => {
    const rows = new Map<string, ProfileRow>([
      ['session-user-id', createProfileRow('session-user-id', 'Arda', true)],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));

    const response = await POST(jsonRequest({ displayName: 'Mert' }));
    const data = (await response.json()) as { error: { message: string } };

    expect(response.status).toBe(400);
    expect(data.error.message).toBe('Der Spielername ist bereits festgelegt.');
    expect(rows.get('session-user-id')?.display_name).toBe('Arda');
  });

  it('allows a user without a locked name to set it once', async () => {
    const rows = new Map<string, ProfileRow>([
      ['session-user-id', createProfileRow('session-user-id', 'Old Name', false)],
    ]);
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(rows));
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'session-user-id',
      displayName: 'Old Name',
      isAnonymous: false,
      hasStoredProfileName: false,
    });

    const response = await POST(jsonRequest({ displayName: 'Mert99' }));

    expect(response.status).toBe(200);
    expect(rows.get('session-user-id')).toMatchObject({
      display_name: 'Mert99',
      display_name_normalized: 'mert99',
      display_name_locked: true,
    });
  });

  it('rejects guests trying to reserve a fixed profile name', async () => {
    mockGetIdentityFromRequest.mockResolvedValue({
      playerId: 'guest-user-id',
      displayName: 'Spieler 4827',
      isAnonymous: true,
      hasStoredProfileName: false,
    });
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(new Map()));

    const response = await POST(jsonRequest({ displayName: 'Gast123' }));
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(403);
    expect(data.error.code).toBe('GUEST_NOT_ALLOWED');
  });

  it('rejects a missing Supabase session', async () => {
    mockGetIdentityFromRequest.mockRejectedValue(new OnlineGameError('UNAUTHORIZED', 'Bitte melde dich anonym an, bevor du online spielst.'));
    mockCreateSupabaseAdminClient.mockReturnValue(createProfileClient(new Map()));

    const response = await POST(jsonRequest({ displayName: 'Ada' }));
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(401);
    expect(data.error.code).toBe('UNAUTHORIZED');
    expect(mockCreateSupabaseAdminClient).not.toHaveBeenCalled();
  });
});

function createProfileClient(rows: Map<string, ProfileRow>, error: unknown = null) {
  const insert = vi.fn(async (row: ProfileRow) => {
    if (error) {
      return { error };
    }

    const duplicateError = createDuplicateErrorForProfileWrite(rows, row.user_id, row.display_name);

    if (duplicateError) {
      return { error: duplicateError };
    }

    rows.set(row.user_id, { ...createProfileRow(row.user_id, row.display_name, row.display_name_locked), ...row });

    return { error: null };
  });
  const update = vi.fn((patch: Partial<ProfileRow>) => ({
    eq: vi.fn(async (_column: string, userId: string) => {
      if (error) {
        return { error };
      }

      const existing = rows.get(userId);

      if (existing) {
        const nextDisplayName = patch.display_name ?? existing.display_name;
        const duplicateError = createDuplicateErrorForProfileWrite(rows, userId, nextDisplayName);

        if (duplicateError) {
          return { error: duplicateError };
        }

        rows.set(userId, { ...existing, ...patch });
      }

      return { error: null };
    }),
  }));

  return {
    insert,
    update,
    from(table: string) {
      expect(table).toBe('profiles');

      return {
        insert,
        update,
        select(columns: string) {
          return {
            eq(column: string, value: string) {
              return createProfileSelectQuery(rows, columns, column, value, error);
            },
            ilike(column: string, value: string) {
              return createProfileSelectQuery(rows, columns, column, value, error, true);
            },
          };
        },
      };
    },
  };
}

function createProfileSelectQuery(
  rows: Map<string, ProfileRow>,
  columns: string,
  column: string,
  value: string,
  error: unknown,
  isIlike = false,
) {
  const filters: Record<string, { value: string | null; mode: 'eq' | 'ilike' }> = {
    [column]: { value, mode: isIlike ? 'ilike' : 'eq' },
  };
  const query = {
    is(isColumn: string, isValue: null) {
      filters[isColumn] = { value: isValue, mode: 'eq' };
      return query;
    },
    neq(neqColumn: string, neqValue: string) {
      filters[`neq:${neqColumn}`] = { value: neqValue, mode: 'eq' };
      return query;
    },
    async maybeSingle() {
      if (error) {
        return { data: null, error };
      }

      const row = [...rows.values()].find((candidate) => {
        const eqMatch = Object.entries(filters).every(([filterColumn, filter]) => {
          if (filterColumn.startsWith('neq:')) {
            const actualColumn = filterColumn.slice('neq:'.length) as keyof ProfileRow;
            return candidate[actualColumn] !== filter.value;
          }

          const candidateValue = candidate[filterColumn as keyof ProfileRow];

          if (filter.mode === 'ilike' && typeof candidateValue === 'string' && typeof filter.value === 'string') {
            return candidateValue.toLocaleLowerCase('de-DE') === filter.value.toLocaleLowerCase('de-DE');
          }

          return candidateValue === filter.value;
        });

        return eqMatch;
      });

      return { data: row ? selectProfileColumns(row, columns) : null, error: null };
    },
  };

  return query;
}

function createDuplicateErrorForProfileWrite(
  rows: Map<string, ProfileRow>,
  userId: string,
  displayName: string,
): { code: '23505' } | null {
  const normalizedName = displayName.trim().toLocaleLowerCase('de-DE');
  const duplicate = [...rows.values()].some((row) => (
    row.user_id !== userId
    && row.account_deleted_at === null
    && (
      row.display_name_normalized === normalizedName
      || row.display_name.trim().toLocaleLowerCase('de-DE') === normalizedName
    )
  ));

  return duplicate ? { code: '23505' } : null;
}

function selectProfileColumns(row: ProfileRow, columns: string): Partial<ProfileRow> {
  const selected: Partial<ProfileRow> = {};

  for (const column of columns.split(',').map((value) => value.trim())) {
    if (column in row) {
      selected[column as keyof ProfileRow] = row[column as keyof ProfileRow] as never;
    }
  }

  return selected;
}

function createProfileRow(userId: string, displayName: string, locked: boolean): ProfileRow {
  return {
    user_id: userId,
    display_name: displayName,
    display_name_normalized: locked ? displayName.toLocaleLowerCase('de-DE') : null,
    display_name_locked: locked,
    account_deleted_at: null,
    updated_at: '2026-07-10T10:00:00.000Z',
  };
}

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/online/profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
