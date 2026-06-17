import { hasSupabasePublicConfig, shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { okJson, errorJson } from '@/online/server/http';

export function GET() {
  try {
    const useSupabase = shouldUseSupabaseRepository();

    return okJson({
      ok: true,
      mode: useSupabase ? 'supabase' : 'memory',
      supabasePublicConfigAvailable: hasSupabasePublicConfig(),
    });
  } catch (error) {
    return errorJson(error);
  }
}
