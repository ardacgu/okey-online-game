import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { OnlineGameError } from '@/online/domain/errors';
import { parseFixedProfileName } from '@/online/server/profile-name';
import { assertRecord } from '@/online/server/validation';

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
        displayNameLocked: identity.isAnonymous !== true && identity.hasStoredProfileName === true,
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
    const { displayName, normalizedName } = parseFixedProfileName(body.displayName);

    if (identity.isAnonymous === true) {
      throw new OnlineGameError('GUEST_NOT_ALLOWED', 'Gäste können keinen festen Profilnamen festlegen.');
    }

    if (shouldUseSupabaseRepository()) {
      const supabase = createSupabaseAdminClient();
      const existingProfile = await supabase
        .from('profiles')
        .select('user_id, display_name_locked, account_deleted_at')
        .eq('user_id', identity.playerId)
        .maybeSingle();

      if (existingProfile.error) {
        const safeError = logSafeSupabaseError('Supabase profile read failed', existingProfile.error);

        return errorJson(new OnlineGameError('VALIDATION_ERROR', 'Profil konnte nicht gespeichert werden.'), {
          developmentDetails: safeError,
        });
      }

      if (typeof existingProfile.data?.account_deleted_at === 'string') {
        throw new OnlineGameError('ACCOUNT_DELETED', 'Dieser Account wurde gelöscht.');
      }

      if (existingProfile.data?.display_name_locked === true) {
        throw new OnlineGameError('VALIDATION_ERROR', 'Der Spielername ist bereits festgelegt.');
      }

      const duplicateProfile = await supabase
        .from('profiles')
        .select('user_id')
        .eq('display_name_normalized', normalizedName)
        .is('account_deleted_at', null)
        .neq('user_id', identity.playerId)
        .maybeSingle();

      if (duplicateProfile.error) {
        const safeError = logSafeSupabaseError('Supabase profile duplicate check failed', duplicateProfile.error);

        return errorJson(new OnlineGameError('VALIDATION_ERROR', 'Profil konnte nicht gespeichert werden.'), {
          developmentDetails: safeError,
        });
      }

      if (duplicateProfile.data) {
        throw new OnlineGameError('VALIDATION_ERROR', 'Dieser Name ist bereits vergeben.');
      }

      const legacyDuplicateProfile = await supabase
        .from('profiles')
        .select('user_id')
        .ilike('display_name', displayName)
        .is('account_deleted_at', null)
        .neq('user_id', identity.playerId)
        .maybeSingle();

      if (legacyDuplicateProfile.error) {
        const safeError = logSafeSupabaseError('Supabase legacy profile duplicate check failed', legacyDuplicateProfile.error);

        return errorJson(new OnlineGameError('VALIDATION_ERROR', 'Profil konnte nicht gespeichert werden.'), {
          developmentDetails: safeError,
        });
      }

      if (legacyDuplicateProfile.data) {
        throw new OnlineGameError('VALIDATION_ERROR', 'Dieser Name ist bereits vergeben.');
      }

      const savedProfile = existingProfile.data
        ? await supabase
          .from('profiles')
          .update({
            display_name: displayName,
            display_name_normalized: normalizedName,
            display_name_locked: true,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', identity.playerId)
        : await supabase.from('profiles').insert({
          user_id: identity.playerId,
          display_name: displayName,
          display_name_normalized: normalizedName,
          display_name_locked: true,
          updated_at: new Date().toISOString(),
        });

      const { error } = savedProfile;

      if (error) {
        const safeError = logSafeSupabaseError('Supabase profile save failed', error);
        const message = isUniqueConstraintError(error)
          ? 'Dieser Name ist bereits vergeben.'
          : 'Profil konnte nicht gespeichert werden.';

        return errorJson(new OnlineGameError('VALIDATION_ERROR', message), {
          developmentDetails: safeError,
        });
      }
    }

    return okJson({ ok: true, profile: { userId: identity.playerId, displayName, displayNameLocked: true } });
  } catch (error) {
    return errorJson(error);
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === '23505';
}
