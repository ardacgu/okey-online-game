import type { OnlinePlayerIdentity } from '../domain/types';

const storageKey = 'okey-online-dev-identity';

export type StoredDevelopmentIdentity = Readonly<{
  identity: OnlinePlayerIdentity;
  token: string;
}>;

export function readStoredDevelopmentIdentity(): StoredDevelopmentIdentity | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = window.sessionStorage.getItem(storageKey) ?? window.localStorage.getItem(storageKey);

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as StoredDevelopmentIdentity;

    return parsed.identity?.playerId && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

export function storeDevelopmentIdentity(identity: StoredDevelopmentIdentity): void {
  window.sessionStorage.setItem(storageKey, JSON.stringify(identity));
}

export async function ensureDevelopmentIdentity(displayName: string): Promise<StoredDevelopmentIdentity> {
  const existing = readStoredDevelopmentIdentity();

  if (existing) {
    return existing;
  }

  const response = await fetch('/api/online/dev-identity', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  const data = (await response.json()) as StoredDevelopmentIdentity & { ok?: boolean; error?: { message: string } };

  if (!response.ok || !data.token) {
    throw new Error(data.error?.message ?? 'Die Entwicklungsidentitaet konnte nicht erstellt werden.');
  }

  const stored = { identity: data.identity, token: data.token };
  storeDevelopmentIdentity(stored);

  return stored;
}

export function authHeaders(identity: StoredDevelopmentIdentity): HeadersInit {
  return {
    authorization: 'Bearer ' + identity.token,
    'content-type': 'application/json',
  };
}
