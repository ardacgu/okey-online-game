import { NextResponse } from 'next/server';
import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { assertUserIsNotBanned, UserBannedError } from '@/admin/server/admin-ban-service';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { isOnlineGameError, OnlineGameError } from '../domain/errors';
import type { OnlinePlayerIdentity } from '../domain/types';
import { verifyDevelopmentToken } from './dev-identity';

const profileLookupTimeoutMs = 900;
const fallbackDisplayName = 'Spieler';

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export async function getIdentityFromRequest(request: Request): Promise<OnlinePlayerIdentity> {
  if (shouldUseSupabaseRepository()) {
    const supabase = await createCookieSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    const user = data.user;

    if (error || !user) {
      throw new OnlineGameError('UNAUTHORIZED', 'Bitte melde dich anonym an, bevor du online spielst.');
    }

    await assertSupabaseUserIsAllowed(user.id);

    const profileDisplayName = await readProfileDisplayName(supabase, user.id);

    if (profileDisplayName.isDeleted) {
      throw new OnlineGameError('ACCOUNT_DELETED', 'Dieser Account wurde gelöscht.');
    }

    return {
      playerId: user.id,
      displayName: profileDisplayName.displayName ?? readMetadataDisplayName(user.user_metadata),
      isAnonymous: user.is_anonymous === true,
      hasStoredProfileName: profileDisplayName.displayName !== null,
    };
  }

  const authorization = request.headers.get('authorization');
  const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : null;
  const token = bearerToken ?? request.headers.get('x-dev-token');

  if (!token) {
    throw new OnlineGameError('UNAUTHORIZED', 'Bitte erstelle zuerst eine lokale Entwicklungsidentitaet.');
  }

  return verifyDevelopmentToken(token);
}

export async function assertSupabaseUserIsAllowed(userId: string): Promise<void> {
  try {
    await assertUserIsNotBanned(userId);
  } catch (error) {
    if (error instanceof UserBannedError) {
      throw new OnlineGameError('ACCOUNT_BANNED', error.message);
    }

    throw error;
  }
}

async function readProfileDisplayName(
  supabase: Awaited<ReturnType<typeof createCookieSupabaseServerClient>>,
  userId: string,
): Promise<{ displayName: string | null; isDeleted: boolean }> {
  try {
    const result = await Promise.race([
      supabase
        .from('profiles')
        .select('display_name, display_name_locked, account_deleted_at')
        .eq('user_id', userId)
        .maybeSingle(),
      waitForProfileFallback(),
    ]);

    if (!result) {
      return { displayName: null, isDeleted: false };
    }

    if (result.error) {
      logSafeSupabaseError('Supabase profile read failed', result.error);
      return { displayName: null, isDeleted: false };
    }

    return {
      displayName:
        result.data?.display_name_locked === true && typeof result.data?.display_name === 'string'
          ? result.data.display_name
          : null,
      isDeleted: typeof result.data?.account_deleted_at === 'string',
    };
  } catch (error) {
    logSafeSupabaseError('Supabase profile read failed', error);
    return { displayName: null, isDeleted: false };
  }
}

function readMetadataDisplayName(metadata: unknown): string {
  if (!metadata || typeof metadata !== 'object') {
    return fallbackDisplayName;
  }

  const displayName = (metadata as Record<string, unknown>).display_name;

  return typeof displayName === 'string' && displayName.trim().length >= 2 ? displayName : fallbackDisplayName;
}

function waitForProfileFallback(): Promise<null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), profileLookupTimeoutMs);
  });
}

export function okJson<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

type ErrorJsonOptions = Readonly<{
  developmentDetails?: unknown;
}>;

export function errorJson(error: unknown, options: ErrorJsonOptions = {}): NextResponse {
  const onlineError = isOnlineGameError(error)
    ? error
    : new OnlineGameError('VALIDATION_ERROR', error instanceof Error ? error.message : 'Die Aktion konnte nicht ausgefuehrt werden.');
  const includeDevelopmentDetails = process.env.NODE_ENV !== 'production' && options.developmentDetails !== undefined;

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: onlineError.code,
        message: onlineError.message,
        ...(onlineError.retryAfterMs !== null ? { retryAfterMs: onlineError.retryAfterMs } : {}),
      },
      ...(includeDevelopmentDetails ? { developmentDetails: options.developmentDetails } : {}),
    },
    { status: statusForError(onlineError.code) },
  );
}

function statusForError(code: OnlineGameError['code']): number {
  switch (code) {
    case 'UNAUTHORIZED':
    case 'DEVELOPMENT_AUTH_DISABLED':
      return 401;
    case 'ACCOUNT_BANNED':
    case 'ACCOUNT_DELETED':
    case 'GUEST_NOT_ALLOWED':
    case 'NOT_ROOM_HOST':
    case 'NOT_ROOM_MEMBER':
      return 403;
    case 'ROOM_NOT_FOUND':
    case 'GAME_NOT_FOUND':
      return 404;
    case 'VERSION_CONFLICT':
    case 'DUPLICATE_COMMAND':
    case 'TIMER_NOT_DUE':
      return 409;
    default:
      return 400;
  }
}
