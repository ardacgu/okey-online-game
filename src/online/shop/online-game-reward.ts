import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import type { OnlineCommandResult, PlayerGameViewResponse } from '../domain/types';

export async function enrichGameViewWithOwnWinReward(
  game: PlayerGameViewResponse,
): Promise<PlayerGameViewResponse> {
  if (!shouldUseSupabaseRepository() || game.status !== 'finished') {
    return { ...game, winRewardCoins: null };
  }

  const supabase = await createCookieSupabaseServerClient();
  const { data, error } = await supabase
    .from('shop_coin_rewards')
    .select('amount')
    .eq('source_type', 'online_game_win')
    .eq('source_id', game.gameId)
    .eq('user_id', game.selfPlayerId)
    .maybeSingle();

  if (error) {
    logSafeSupabaseError('Online game reward read failed', error);
    return { ...game, winRewardCoins: null };
  }

  return { ...game, winRewardCoins: data?.amount ?? null };
}

export async function enrichOnlineCommandResultWithOwnWinReward(
  result: OnlineCommandResult,
): Promise<OnlineCommandResult> {
  if (!result.game || !('selfPlayerId' in result.game)) {
    return result;
  }

  return {
    ...result,
    game: await enrichGameViewWithOwnWinReward(result.game),
  };
}
