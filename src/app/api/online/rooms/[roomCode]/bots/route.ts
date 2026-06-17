import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseBotDifficulty, parseSeatIndex } from '@/online/server/validation';

export async function POST(request: Request, context: { params: Promise<{ roomCode: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { roomCode } = await context.params;
    const body = assertRecord(await readJson(request));
    const room = await getOnlineGameService().addBot(roomCode, identity, parseBotDifficulty(body.difficulty ?? 'medium'));

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ roomCode: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { roomCode } = await context.params;
    const body = assertRecord(await readJson(request));
    const room = await getOnlineGameService().removeBot(roomCode, identity, parseSeatIndex(body.seatIndex));

    return okJson({ ok: true, room });
  } catch (error) {
    return errorJson(error);
  }
}
