'use client';

import { createBrowserSupabaseClient } from '@/lib/supabase/browser';
import { authHeaders as developmentAuthHeaders, ensureDevelopmentIdentity, readStoredDevelopmentIdentity, type StoredDevelopmentIdentity } from './dev-identity-client';

export type OnlineClientMode = 'memory' | 'supabase';

export type OnlineClientIdentity = Readonly<{
  mode: OnlineClientMode;
  developmentIdentity: StoredDevelopmentIdentity | null;
}>;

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

export async function ensureOnlineIdentity(displayName: string): Promise<OnlineClientIdentity> {
  const mode = await getOnlineClientMode();

  if (mode === 'memory') {
    return {
      mode,
      developmentIdentity: await ensureDevelopmentIdentity(displayName),
    };
  }

  const supabase = createBrowserSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();

  if (!sessionData.session) {
    const { error } = await supabase.auth.signInAnonymously({
      options: {
        data: {
          display_name: displayName,
        },
      },
    });

    if (error) {
      throw new Error(error.message || 'Anonyme Anmeldung fehlgeschlagen.');
    }
  }

  await saveSupabaseProfile(displayName);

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

async function saveSupabaseProfile(displayName: string): Promise<void> {
  const response = await fetch('/api/online/profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  const data = (await response.json()) as { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Profil konnte nicht gespeichert werden.');
  }
}
