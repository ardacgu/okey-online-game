import { errorJson, getIdentityFromRequest, okJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';

export async function POST(request: Request) {
  try {
    const identity = await getIdentityFromRequest(request);
    const room = await getOnlineGameService().createRoom(identity);

    return okJson({ ok: true, room }, 201);
  } catch (error) {
    return errorJson(error);
  }
}
