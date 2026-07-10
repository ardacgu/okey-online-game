import { createCookieSupabaseServerClient } from '@/lib/supabase/server';

export type AdminAuthErrorCode = 'UNAUTHENTICATED' | 'FORBIDDEN' | 'ADMIN_NOT_CONFIGURED';

export class AdminAuthError extends Error {
  readonly code: AdminAuthErrorCode;
  readonly status: number;

  constructor(code: AdminAuthErrorCode, message: string, status: number) {
    super(message);
    this.name = 'AdminAuthError';
    this.code = code;
    this.status = status;
  }
}

export type AdminIdentity = Readonly<{
  userId: string;
}>;

export async function requireAdminIdentity(): Promise<AdminIdentity> {
  const supabase = await createCookieSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data.user;

  if (error || !user) {
    throw new AdminAuthError('UNAUTHENTICATED', 'Bitte melde dich als Admin an.', 401);
  }

  if (user.is_anonymous !== false) {
    throw new AdminAuthError('FORBIDDEN', 'Gastkonten dürfen den Admin-Bereich nicht nutzen.', 403);
  }

  const userId = user.id.trim();

  if (!userId) {
    throw new AdminAuthError('UNAUTHENTICATED', 'Die Admin-Session ist unvollständig.', 401);
  }

  if (!hasConfiguredAdminUsers()) {
    throw new AdminAuthError('ADMIN_NOT_CONFIGURED', 'Es ist kein Admin konfiguriert.', 403);
  }

  if (!isConfiguredAdminUserId(userId)) {
    throw new AdminAuthError('FORBIDDEN', 'Du hast keine Admin-Berechtigung.', 403);
  }

  return { userId };
}

export function isConfiguredAdminUserId(userId: string, configuredValue = readAdminUserIdsEnv()): boolean {
  const normalizedUserId = normalizeUserId(userId);

  if (!normalizedUserId) {
    return false;
  }

  return parseConfiguredAdminUserIds(configuredValue).has(normalizedUserId);
}

export function hasConfiguredAdminUsers(configuredValue = readAdminUserIdsEnv()): boolean {
  return parseConfiguredAdminUserIds(configuredValue).size > 0;
}

export function parseConfiguredAdminUserIds(configuredValue: string | undefined): ReadonlySet<string> {
  const ids = new Set<string>();

  for (const rawValue of (configuredValue ?? '').split(',')) {
    const id = normalizeUserId(rawValue);

    if (id) {
      ids.add(id);
    }
  }

  return ids;
}

function normalizeUserId(value: string): string {
  return value.trim().toLowerCase();
}

function readAdminUserIdsEnv(): string | undefined {
  return process.env.ADMIN_USER_IDS;
}
