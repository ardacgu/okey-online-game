import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { OnlineGameError } from '@/online/domain/errors';
import { assertRecord, parseDisplayName } from '@/online/server/validation';

export async function GET(request: Request) {
  try {
    const identity = await getIdentityFromRequest(request);

    return okJson({
      ok: true,
      profile: {
        userId: identity.playerId,
        displayName: identity.displayName,
        isGuest: identity.isAnonymous === true,
        requiresDisplayNameSetup: identity.isAnonymous !== true && identity.hasStoredProfileName === false,
      },
    });
  } catch (error) {
    return errorJson(error);
  }
}

export async function POST(request: Request) {
  try {
    const identity = await getIdentityFromRequest(request);
    const body = assertRecord(await readJson(request));
    const displayName = parseDisplayName(body.displayName);

    if (shouldUseSupabaseRepository()) {
      const supabase = await createCookieSupabaseServerClient();
      const { error } = await supabase.from('profiles').upsert(
        {
          user_id: identity.playerId,
          display_name: displayName,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        const safeError = logSafeSupabaseError('Supabase profile save failed', error);

        return errorJson(new OnlineGameError('VALIDATION_ERROR', 'Profil konnte nicht gespeichert werden.'), {
          developmentDetails: safeError,
        });
      }
    }

    return okJson({ ok: true, profile: { userId: identity.playerId, displayName } });
  } catch (error) {
    return errorJson(error);
  }
}
