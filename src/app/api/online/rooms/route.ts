import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseDisplayNameOrDefault } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const body = assertRecord(await readJson(request));
    const authenticatedIdentity = await getIdentityFromRequest(request);
    const identity = { ...authenticatedIdentity, displayName: parseDisplayNameOrDefault(body.displayName, authenticatedIdentity.displayName) };
    const room = await getOnlineGameService().createRoom(identity);

    return okJson({ ok: true, room }, 201);
  } catch (error) {
    return errorJson(error);
  }
}
