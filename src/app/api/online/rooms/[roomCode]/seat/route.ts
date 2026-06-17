import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseSeatIndex } from '@/online/server/validation';

export async function POST(request: Request, context: { params: Promise<{ roomCode: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { roomCode } = await context.params;
    const body = assertRecord(await readJson(request));
    const room = await getOnlineGameService().changeSeat(roomCode, identity, parseSeatIndex(body.seatIndex));

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}
