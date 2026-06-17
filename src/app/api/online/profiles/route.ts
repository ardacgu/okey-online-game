import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { assertRecord, parseDisplayName } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const identity = await getIdentityFromRequest(request);
    const body = assertRecord(await readJson(request));
    const displayName = parseDisplayName(body.displayName);

    if (shouldUseSupabaseRepository()) {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase.from('profiles').upsert(
        {
          user_id: identity.playerId,
          display_name: displayName,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        throw new Error('Profil konnte nicht gespeichert werden.');
      }
    }

    return okJson({ ok: true, profile: { userId: identity.playerId, displayName } });
  } catch (error) {
    return errorJson(error);
  }
}
