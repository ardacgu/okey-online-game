import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdminConfig } from './config';
import type { Database } from '@/types/supabase';

export function createSupabaseAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('Supabase admin client is only available on the server.');
  }

  const config = getSupabaseAdminConfig();

  return createClient<Database>(config.url, config.secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
