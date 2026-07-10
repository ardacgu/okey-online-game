import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { generateGuestDisplayName } from '@/online/domain/online-display-name';
import { issueDevelopmentIdentity } from '@/online/server/dev-identity';
import { assertSupabaseUserIsAllowed, errorJson, okJson, readJson } from '@/online/server/http';
import { assertRecord, parseDisplayNameOrDefault } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const body = assertRecord(await readJson(request));
    const displayName = parseDisplayNameOrDefault(body.displayName, generateGuestDisplayName());

    if (!shouldUseSupabaseRepository()) {
      const identity = issueDevelopmentIdentity(displayName);

      return okJson({ ok: true, mode: 'memory', token: identity.token });
    }

    const supabase = await createCookieSupabaseServerClient();
    const { data: existing } = await supabase.auth.getUser();

    if (!existing.user) {
      const { error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName } } });

      if (error) {
        console.warn('ONLINE_ROOM_CREATE_SUPABASE_FAILED', {
          message: error.message,
          code: error.code ?? null,
          status: error.status ?? null,
        });
        throw new Error(error.message || 'Anonyme Anmeldung fehlgeschlagen.');
      }
    } else {
      await assertSupabaseUserIsAllowed(existing.user.id);
    }

    if (existing.user?.is_anonymous && !hasUsableDisplayName(existing.user.user_metadata)) {
      const { error } = await supabase.auth.updateUser({ data: { display_name: displayName } });

      if (error) {
        console.warn('ONLINE_ROOM_CREATE_SUPABASE_FAILED', {
          message: error.message,
          code: error.code ?? null,
          status: error.status ?? null,
        });
        throw new Error(error.message || 'Gastname konnte nicht gespeichert werden.');
      }
    }

    return okJson({ ok: true, mode: 'supabase' });
  } catch (error) {
    return errorJson(error);
  }
}

function hasUsableDisplayName(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== 'object') {
    return false;
  }

  const displayName = (metadata as Record<string, unknown>).display_name;

  return typeof displayName === 'string' && displayName.trim().length >= 2;
}
