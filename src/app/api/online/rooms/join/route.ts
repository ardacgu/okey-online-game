import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseRoomCode } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const identity = await getIdentityFromRequest(request);
    const body = assertRecord(await readJson(request));
    const room = await getOnlineGameService().joinRoom(parseRoomCode(body.roomCode), identity);

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}
