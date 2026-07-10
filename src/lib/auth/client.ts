'use client';

import type { User } from '@supabase/supabase-js';
import { getBrowserSupabaseClient } from '@/lib/supabase/browser';
import { validateDisplayName, validateLoginCredentials, validateRegistrationCredentials } from './validation';

export type AuthProfile = Readonly<{
  userId: string;
  displayName: string;
  displayNameLocked?: boolean;
}>;

export type RegistrationResult = Readonly<{
  needsEmailConfirmation: boolean;
}>;

export async function loginWithPassword(email: string, password: string): Promise<void> {
  const credentials = validateLoginCredentials(email, password);
  const supabase = getBrowserSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword(credentials);

  if (error || !data.user) {
    throw new Error(toGermanAuthError(error?.message, 'Einloggen fehlgeschlagen.'));
  }
}

export async function logoutCurrentUser(): Promise<void> {
  const { error } = await getBrowserSupabaseClient().auth.signOut();

  if (error) {
    throw new Error(toGermanAuthError(error.message, 'Abmelden fehlgeschlagen.'));
  }
}

export async function registerWithPassword(email: string, password: string, displayName: string): Promise<RegistrationResult> {
  const credentials = validateRegistrationCredentials(email, password, displayName);
  const supabase = getBrowserSupabaseClient();
  const { data: currentSession } = await supabase.auth.getSession();

  if (currentSession.session?.user.is_anonymous) {
    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      throw new Error(toGermanAuthError(signOutError.message, 'Der Gastmodus konnte nicht beendet werden.'));
    }
  }

  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    const data = (await response.json()) as { error?: { message?: string } };

    throw new Error(data.error?.message ?? 'Registrierung fehlgeschlagen.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: credentials.email,
    password: credentials.password,
  });

  if (error || !data.user) {
    if (error?.message.toLowerCase().includes('email not confirmed')) {
      return { needsEmailConfirmation: true };
    }

    throw new Error(toGermanAuthError(error?.message, 'Einloggen nach Registrierung fehlgeschlagen.'));
  }

  return { needsEmailConfirmation: false };
}

export async function readCurrentProfile(): Promise<AuthProfile | null> {
  const response = await fetch('/api/online/profiles', { cache: 'no-store' });

  if (response.status === 401) {
    return null;
  }

  return readProfileResponse(response);
}

export async function saveCurrentProfile(displayName: string): Promise<AuthProfile> {
  const normalizedDisplayName = validateDisplayName(displayName);
  const response = await fetch('/api/online/profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ displayName: normalizedDisplayName }),
  });

  return readProfileResponse(response);
}

export function getMetadataDisplayName(user: User): string {
  const displayName = user.user_metadata?.display_name;

  return typeof displayName === 'string' && displayName.trim().length >= 2 ? displayName.trim() : user.email?.split('@')[0] ?? 'Spieler';
}

async function readProfileResponse(response: Response): Promise<AuthProfile> {
  const data = (await response.json()) as { profile?: AuthProfile; error?: { message?: string } };

  if (!response.ok || !data.profile) {
    throw new Error(data.error?.message ?? 'Profil konnte nicht geladen werden.');
  }

  return data.profile;
}

function toGermanAuthError(message: string | undefined, fallback: string): string {
  const normalized = message?.toLowerCase() ?? '';

  if (normalized.includes('invalid login credentials')) {
    return 'E-Mail-Adresse oder Passwort ist falsch.';
  }

  if (normalized.includes('email not confirmed')) {
    return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  }

  if (normalized.includes('user already registered')) {
    return 'Diese E-Mail-Adresse ist bereits registriert.';
  }

  if (normalized.includes('password')) {
    return 'Das Passwort erfüllt die Anforderungen nicht.';
  }

  return message || fallback;
}
