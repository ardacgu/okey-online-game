'use client';

import { createBrowserSupabaseClient } from '@/lib/supabase/browser';
import { generateGuestDisplayName } from '@/online/domain/online-display-name';
import { authHeaders as developmentAuthHeaders, ensureDevelopmentIdentity, readStoredDevelopmentIdentity, type StoredDevelopmentIdentity } from './dev-identity-client';

export type OnlineClientMode = 'memory' | 'supabase';

export type OnlineClientIdentity = Readonly<{
  mode: OnlineClientMode;
  developmentIdentity: StoredDevelopmentIdentity | null;
}>;

const profileRequestTimeoutMs = 900;

let cachedMode: OnlineClientMode | null = null;

export async function getOnlineClientMode(): Promise<OnlineClientMode> {
  if (cachedMode) {
    return cachedMode;
  }

  const response = await fetch('/api/online/config', { cache: 'no-store' });
  const data = (await response.json()) as { mode?: OnlineClientMode };

  cachedMode = data.mode === 'supabase' ? 'supabase' : 'memory';

  return cachedMode;
}

export async function ensureOnlineIdentity(displayName?: string): Promise<OnlineClientIdentity> {
  const mode = await getOnlineClientMode();

  if (mode === 'memory') {
    return {
      mode,
      developmentIdentity: await ensureDevelopmentIdentity(displayName ?? generateGuestDisplayName()),
    };
  }

  const supabase = createBrowserSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();

  if (!sessionData.session) {
    await ensureSupabaseFallbackIdentity(displayName);
  }

  return {
    mode,
    developmentIdentity: null,
  };
}

export async function readOnlineIdentity(): Promise<OnlineClientIdentity | null> {
  const mode = await getOnlineClientMode();

  if (mode === 'memory') {
    const developmentIdentity = readStoredDevelopmentIdentity();

    return developmentIdentity ? { mode, developmentIdentity } : null;
  }

  const supabase = createBrowserSupabaseClient();
  const { data } = await supabase.auth.getSession();

  return data.session ? { mode, developmentIdentity: null } : null;
}

export function onlineAuthHeaders(identity: OnlineClientIdentity): HeadersInit {
  if (identity.mode === 'memory') {
    if (!identity.developmentIdentity) {
      throw new Error('Missing development identity.');
    }

    return developmentAuthHeaders(identity.developmentIdentity);
  }

  return {
    'content-type': 'application/json',
  };
}

async function ensureSupabaseFallbackIdentity(displayName?: string): Promise<void> {
  const response = await fetch('/api/online/fallback-identity', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(displayName ? { displayName } : {}),
  });

  if (!response.ok) {
    throw new Error(await readOnlineIdentityError(response));
  }
}

async function readOnlineIdentityError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string } };

    return data.error?.message ?? 'Anonyme Anmeldung fehlgeschlagen.';
  } catch {
    return 'Anonyme Anmeldung fehlgeschlagen.';
  }
}
export async function saveOnlineProfileBestEffort(identity: OnlineClientIdentity, displayName: string): Promise<boolean> {
  if (identity.mode !== 'supabase') {
    return true;
  }

  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), profileRequestTimeoutMs);

  try {
    const response = await fetch('/api/online/profiles', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn('Online profile save failed', await readProfileError(response));
      return false;
    }

    return true;
  } catch (error) {
    if (isAbortError(error)) {
      return false;
    }

    console.warn('Online profile save failed', error);
    return false;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

async function readProfileError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string } };

    return data.error?.message ?? 'Profil konnte nicht gespeichert werden.';
  } catch {
    return 'Profil konnte nicht gespeichert werden.';
  }
}
