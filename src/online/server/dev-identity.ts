import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { OnlineGameError } from '../domain/errors';
import type { OnlinePlayerIdentity } from '../domain/types';

const TOKEN_VERSION = 'v1';

export function issueDevelopmentIdentity(displayName: string, now = Date.now()): { identity: OnlinePlayerIdentity; token: string } {
  assertDevelopmentAuthEnabled();
  const identity: OnlinePlayerIdentity = {
    playerId: 'dev-' + randomBytes(12).toString('hex'),
    displayName,
  };
  const payload = Buffer.from(JSON.stringify({ ...identity, issuedAt: now })).toString('base64url');
  const signature = sign(payload);

  return {
    identity,
    token: TOKEN_VERSION + '.' + payload + '.' + signature,
  };
}

export function verifyDevelopmentToken(token: string): OnlinePlayerIdentity {
  assertDevelopmentAuthEnabled();
  const [version, payload, signature] = token.split('.');

  if (version !== TOKEN_VERSION || !payload || !signature) {
    throw new OnlineGameError('UNAUTHORIZED', 'Die Entwicklungsidentität ist ungültig.');
  }

  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);

  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new OnlineGameError('UNAUTHORIZED', 'Die Entwicklungsidentität wurde verändert.');
  }

  let parsed: Partial<OnlinePlayerIdentity>;

  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<OnlinePlayerIdentity>;
  } catch {
    throw new OnlineGameError('UNAUTHORIZED', 'Die Entwicklungsidentität ist ungültig.');
  }

  if (!parsed.playerId || !parsed.displayName) {
    throw new OnlineGameError('UNAUTHORIZED', 'Die Entwicklungsidentität ist unvollständig.');
  }

  return {
    playerId: parsed.playerId,
    displayName: parsed.displayName,
  };
}

function sign(payload: string): string {
  return createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

function getSecret(): string {
  return process.env.LOCAL_ONLINE_AUTH_SECRET || 'local-development-only-secret-change-me';
}

function assertDevelopmentAuthEnabled(): void {
  if (shouldUseSupabaseRepository()) {
    throw new OnlineGameError('DEVELOPMENT_AUTH_DISABLED', 'Entwicklungsidentitäten sind im Supabase-Modus deaktiviert.');
  }

  if (process.env.NODE_ENV === 'production') {
    throw new OnlineGameError('DEVELOPMENT_AUTH_DISABLED', 'Entwicklungsidentitäten sind in Produktion deaktiviert.');
  }
}
