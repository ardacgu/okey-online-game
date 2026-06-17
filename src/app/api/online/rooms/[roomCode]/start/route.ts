import { errorJson, getIdentityFromRequest, okJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';

export async function POST(request: Request, context: { params: Promise<{ roomCode: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { roomCode } = await context.params;
    const result = await getOnlineGameService().startGame(roomCode, identity);

    return okJson({ ok: true, ...result });
  } catch (error) {
    return errorJson(error);
  }
}
