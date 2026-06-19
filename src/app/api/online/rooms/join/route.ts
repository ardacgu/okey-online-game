import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseDisplayNameOrDefault, parseRoomCode } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const body = assertRecord(await readJson(request));
    const authenticatedIdentity = await getIdentityFromRequest(request);
    const identity = { ...authenticatedIdentity, displayName: parseDisplayNameOrDefault(body.displayName, authenticatedIdentity.displayName) };
    const room = await getOnlineGameService().joinRoom(parseRoomCode(body.roomCode), identity);

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}
