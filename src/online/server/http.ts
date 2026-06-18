import { NextResponse } from 'next/server';
import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { isOnlineGameError, OnlineGameError } from '../domain/errors';
import type { OnlinePlayerIdentity } from '../domain/types';
import { verifyDevelopmentToken } from './dev-identity';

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

    const profileDisplayName = await readProfileDisplayName(supabase, user.id);

    return {
      playerId: user.id,
      displayName: profileDisplayName ?? (typeof user.user_metadata.display_name === 'string' ? user.user_metadata.display_name : 'Gast'),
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

async function readProfileDisplayName(
  supabase: Awaited<ReturnType<typeof createCookieSupabaseServerClient>>,
  userId: string,
): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('display_name').eq('user_id', userId).maybeSingle();

  if (error) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Profil konnte nicht gelesen werden.');
  }

  return typeof data?.display_name === 'string' ? data.display_name : null;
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
    case 'NOT_ROOM_HOST':
    case 'NOT_ROOM_MEMBER':
      return 403;
    case 'ROOM_NOT_FOUND':
    case 'GAME_NOT_FOUND':
      return 404;
    case 'VERSION_CONFLICT':
    case 'DUPLICATE_COMMAND':
      return 409;
    default:
      return 400;
  }
}
