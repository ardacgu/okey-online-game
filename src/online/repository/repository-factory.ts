import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import type { OnlineGameRepository } from './online-game-repository';
import { getInMemoryOnlineGameRepository } from './in-memory-online-game-repository';
import { SupabaseOnlineGameRepository } from './supabase-online-game-repository';

const globalRepositories = globalThis as typeof globalThis & {
  __okeySupabaseOnlineRepository?: SupabaseOnlineGameRepository;
};

export function getOnlineGameRepository(): OnlineGameRepository {
  if (!shouldUseSupabaseRepository()) {
    return getInMemoryOnlineGameRepository();
  }

  globalRepositories.__okeySupabaseOnlineRepository ??= new SupabaseOnlineGameRepository();

  return globalRepositories.__okeySupabaseOnlineRepository;
}
