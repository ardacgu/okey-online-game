import { describe, expect, it, vi } from 'vitest';
import { registerAccount, validateAccountRegistrationRequest } from '@/account/server/account-registration-service';

type ProfileRow = {
  user_id: string;
  display_name: string;
  display_name_normalized: string | null;
  display_name_locked: boolean;
  account_deleted_at: string | null;
  updated_at: string;
};

describe('account registration service', () => {
  it('rejects missing and invalid player names before creating an auth user', async () => {
    expect(validateAccountRegistrationRequest({ email: 'player@example.com', password: 'secret-value' })).toBeNull();
    expect(validateAccountRegistrationRequest({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda 123' })).toBeNull();

    const client = createRegistrationClient();

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'ab' }, client)).resolves.toMatchObject({
      ok: false,
      error: 'INVALID_REQUEST',
    });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('creates an auth account and locks the fixed profile name immediately', async () => {
    const client = createRegistrationClient();

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda123' }, client)).resolves.toEqual({
      ok: true,
      userId: 'created-user-1',
      displayName: 'Arda123',
    });

    expect(client.createUser).toHaveBeenCalledWith({
      email: 'player@example.com',
      password: 'secret-value',
      email_confirm: true,
      user_metadata: { display_name: 'Arda123' },
    });
    expect(client.rows.get('created-user-1')).toMatchObject({
      display_name: 'Arda123',
      display_name_normalized: 'arda123',
      display_name_locked: true,
    });
  });

  it('rejects duplicate names case-insensitively before creating the auth user', async () => {
    const rows = new Map<string, ProfileRow>([
      ['existing-user', createProfileRow('existing-user', 'Arda', true)],
    ]);
    const client = createRegistrationClient(rows);

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'arda' }, client)).resolves.toEqual({
      ok: false,
      error: 'DISPLAY_NAME_TAKEN',
      message: 'Dieser Name ist bereits vergeben.',
    });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('rejects numeric mixed-case duplicates such as Arda123 and arda123', async () => {
    const rows = new Map<string, ProfileRow>([
      ['existing-user', createProfileRow('existing-user', 'Arda123', true)],
    ]);
    const client = createRegistrationClient(rows);

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'arda123' }, client)).resolves.toMatchObject({
      ok: false,
      error: 'DISPLAY_NAME_TAKEN',
    });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('rejects legacy duplicate display names without normalized reservations', async () => {
    const rows = new Map<string, ProfileRow>([
      ['legacy-user', createProfileRow('legacy-user', 'Murat', false)],
    ]);
    const client = createRegistrationClient(rows);

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'murat' }, client)).resolves.toMatchObject({
      ok: false,
      error: 'DISPLAY_NAME_TAKEN',
    });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('allows reusing names from deleted accounts', async () => {
    const deleted = createProfileRow('deleted-user', 'Arda', true);
    deleted.account_deleted_at = '2026-07-10T10:00:00.000Z';
    deleted.display_name_normalized = null;
    deleted.display_name_locked = false;
    const client = createRegistrationClient(new Map([['deleted-user', deleted]]));

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'arda' }, client)).resolves.toMatchObject({
      ok: true,
      displayName: 'arda',
    });
  });

  it('rolls the auth user back if the database unique index rejects the profile insert race', async () => {
    const client = createRegistrationClient(new Map(), { insertError: { code: '23505' } });

    await expect(registerAccount({ email: 'player@example.com', password: 'secret-value', displayName: 'Arda' }, client)).resolves.toEqual({
      ok: false,
      error: 'DISPLAY_NAME_TAKEN',
      message: 'Dieser Name ist bereits vergeben.',
    });
    expect(client.deleteUser).toHaveBeenCalledWith('created-user-1');
  });
});

function createRegistrationClient(
  rows = new Map<string, ProfileRow>(),
  options: { insertError?: unknown; createUserError?: unknown } = {},
) {
  const createUser = vi.fn(async () => ({
    data: { user: options.createUserError ? null : { id: 'created-user-1' } },
    error: options.createUserError ?? null,
  }));
  const deleteUser = vi.fn(async () => ({ error: null }));
  const insert = vi.fn(async (row: Record<string, unknown>) => {
    if (options.insertError) {
      return { error: options.insertError };
    }

    const profileRow = row as ProfileRow;
    rows.set(profileRow.user_id, { ...createProfileRow(profileRow.user_id, profileRow.display_name, true), ...profileRow });

    return { error: null };
  });

  return {
    rows,
    createUser,
    deleteUser,
    auth: {
      admin: {
        createUser,
        deleteUser,
      },
    },
    from(table: string) {
      expect(table).toBe('profiles');

      return {
        insert,
        select() {
          return {
            eq(column: string, value: string) {
              return createProfileQuery(rows, column, value, false);
            },
            ilike(column: string, value: string) {
              return createProfileQuery(rows, column, value, true);
            },
          };
        },
      };
    },
  };
}

function createProfileQuery(rows: Map<string, ProfileRow>, column: string, value: string, isIlike: boolean) {
  const filters: Record<string, { value: string | null; isIlike: boolean }> = {
    [column]: { value, isIlike },
  };

  return {
    is(isColumn: string, isValue: null) {
      filters[isColumn] = { value: isValue, isIlike: false };
      return {
        async maybeSingle() {
          const row = [...rows.values()].find((candidate) => Object.entries(filters).every(([filterColumn, filter]) => {
            const candidateValue = candidate[filterColumn as keyof ProfileRow];

            if (filter.isIlike && typeof candidateValue === 'string' && typeof filter.value === 'string') {
              return candidateValue.toLocaleLowerCase('de-DE') === filter.value.toLocaleLowerCase('de-DE');
            }

            return candidateValue === filter.value;
          }));

          return { data: row ? { user_id: row.user_id } : null, error: null };
        },
      };
    },
  };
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
