import { errorJson, getIdentityFromRequest, okJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';

export async function GET(request: Request, context: { params: Promise<{ roomCode: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { roomCode } = await context.params;
    const room = await getOnlineGameService().getRoomView(roomCode, identity);

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}
