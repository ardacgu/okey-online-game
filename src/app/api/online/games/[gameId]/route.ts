import { errorJson, getIdentityFromRequest, okJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { enrichGameViewWithPublicShopSelections } from '@/online/shop/shop-public-selection';
import { enrichGameViewWithOwnWinReward } from '@/online/shop/online-game-reward';

export async function GET(request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { gameId } = await context.params;
    const game = await enrichGameViewWithOwnWinReward(
      await enrichGameViewWithPublicShopSelections(
        await getOnlineGameService().getPlayerGameView(gameId, identity),
      ),
    );

    return okJson({ ok: true, game });
  } catch (error) {
    return errorJson(error);
  }
}
