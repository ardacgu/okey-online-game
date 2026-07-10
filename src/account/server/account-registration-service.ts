import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { validateRegistrationCredentials } from '@/lib/auth/validation';
import { parseFixedProfileName } from '@/online/server/profile-name';
import type { Database } from '@/types/supabase';

export type AccountRegistrationRequest = Readonly<{
  email: string;
  password: string;
  displayName: string;
}>;

export type AccountRegistrationResult = Readonly<
  | {
      ok: true;
      userId: string;
      displayName: string;
    }
  | {
      ok: false;
      error:
        | 'INVALID_REQUEST'
        | 'DISPLAY_NAME_TAKEN'
        | 'EMAIL_ALREADY_REGISTERED'
        | 'REGISTRATION_FAILED';
      message: string;
    }
>;

type ProfileRow = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'user_id' | 'display_name' | 'display_name_normalized' | 'display_name_locked' | 'account_deleted_at' | 'updated_at'
>;

type AccountRegistrationClient = {
  auth: {
    admin: {
      createUser: (attributes: {
        email: string;
        password: string;
        email_confirm: boolean;
        user_metadata: { display_name: string };
      }) => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
      deleteUser: (userId: string) => Promise<unknown>;
    };
  };
  from(table: string): {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        is: (column: string, value: null) => {
          maybeSingle: () => Promise<{ data: Pick<ProfileRow, 'user_id'> | null; error: unknown }>;
        };
      };
      ilike: (column: string, value: string) => {
        is: (column: string, value: null) => {
          maybeSingle: () => Promise<{ data: Pick<ProfileRow, 'user_id'> | null; error: unknown }>;
        };
      };
    };
    insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
  };
};

export function validateAccountRegistrationRequest(body: unknown): AccountRegistrationRequest | null {
  if (!isRecord(body)) {
    return null;
  }

  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName : '';

  try {
    return validateRegistrationCredentials(email, password, displayName);
  } catch {
    return null;
  }
}

export async function registerAccount(
  request: AccountRegistrationRequest,
  client = createDefaultAccountRegistrationClient(),
): Promise<AccountRegistrationResult> {
  let credentials: AccountRegistrationRequest;
  let parsedName: ReturnType<typeof parseFixedProfileName>;

  try {
    credentials = validateRegistrationCredentials(request.email, request.password, request.displayName);
    parsedName = parseFixedProfileName(credentials.displayName);
  } catch (error) {
    return {
      ok: false,
      error: 'INVALID_REQUEST',
      message: error instanceof Error ? error.message : 'Registrierungsdaten sind ungültig.',
    };
  }

  const duplicateResult = await hasActiveDuplicateProfileName(client, parsedName.displayName, parsedName.normalizedName);

  if (duplicateResult === 'error') {
    return { ok: false, error: 'REGISTRATION_FAILED', message: 'Registrierung fehlgeschlagen.' };
  }

  if (duplicateResult === true) {
    return { ok: false, error: 'DISPLAY_NAME_TAKEN', message: 'Dieser Name ist bereits vergeben.' };
  }

  const createdUser = await client.auth.admin.createUser({
    email: credentials.email,
    password: credentials.password,
    email_confirm: true,
    user_metadata: { display_name: parsedName.displayName },
  });

  if (createdUser.error || !createdUser.data.user) {
    return {
      ok: false,
      error: isAlreadyRegisteredError(createdUser.error) ? 'EMAIL_ALREADY_REGISTERED' : 'REGISTRATION_FAILED',
      message: isAlreadyRegisteredError(createdUser.error)
        ? 'Diese E-Mail-Adresse ist bereits registriert.'
        : 'Registrierung fehlgeschlagen.',
    };
  }

  const userId = createdUser.data.user.id;
  const profileResult = await client.from('profiles').insert({
    user_id: userId,
    display_name: parsedName.displayName,
    display_name_normalized: parsedName.normalizedName,
    display_name_locked: true,
    updated_at: new Date().toISOString(),
  } satisfies Database['public']['Tables']['profiles']['Insert']);

  if (profileResult.error) {
    await client.auth.admin.deleteUser(userId);

    if (isUniqueConstraintError(profileResult.error)) {
      return { ok: false, error: 'DISPLAY_NAME_TAKEN', message: 'Dieser Name ist bereits vergeben.' };
    }

    return { ok: false, error: 'REGISTRATION_FAILED', message: 'Registrierung fehlgeschlagen.' };
  }

  return { ok: true, userId, displayName: parsedName.displayName };
}

async function hasActiveDuplicateProfileName(
  client: AccountRegistrationClient,
  displayName: string,
  normalizedName: string,
): Promise<boolean | 'error'> {
  const normalizedDuplicate = await client
    .from('profiles')
    .select('user_id')
    .eq('display_name_normalized', normalizedName)
    .is('account_deleted_at', null)
    .maybeSingle();

  if (normalizedDuplicate.error) {
    return 'error';
  }

  if (normalizedDuplicate.data) {
    return true;
  }

  const legacyDuplicate = await client
    .from('profiles')
    .select('user_id')
    .ilike('display_name', displayName)
    .is('account_deleted_at', null)
    .maybeSingle();

  if (legacyDuplicate.error) {
    return 'error';
  }

  return Boolean(legacyDuplicate.data);
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === '23505';
}

function isAlreadyRegisteredError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const message = 'message' in error && typeof error.message === 'string' ? error.message.toLowerCase() : '';

  return message.includes('already') || message.includes('registered');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createRegistrationProfileRow(
  userId: string,
  displayName: string,
  normalizedName: string,
): ProfileRow {
  return {
    user_id: userId,
    display_name: displayName,
    display_name_normalized: normalizedName,
    display_name_locked: true,
    account_deleted_at: null,
    updated_at: new Date().toISOString(),
  };
}

function createDefaultAccountRegistrationClient(): AccountRegistrationClient {
  return createSupabaseAdminClient() as unknown as AccountRegistrationClient;
}
