import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { assertRecord, parseDisplayNameOrDefault } from '@/online/server/validation';

export async function POST(request: Request) {
  try {
    const body = assertRecord(await readJson(request));
    const authenticatedIdentity = await getRoomCreateIdentity(request);
    const identity = { ...authenticatedIdentity, displayName: parseDisplayNameOrDefault(body.displayName, authenticatedIdentity.displayName) };
    const room = await getOnlineGameService().createRoom(identity);

    return okJson({ ok: true, room }, 201);
  } catch (error) {
    logRoomCreateFailure(error);
    return errorJson(error);
  }
}

async function getRoomCreateIdentity(request: Request) {
  try {
    return await getIdentityFromRequest(request);
  } catch (error) {
    console.warn('ONLINE_ROOM_CREATE_AUTH_FAILED', toSafeRoomCreateLog(error));
    throw error;
  }
}

function logRoomCreateFailure(error: unknown): void {
  console.warn('ONLINE_ROOM_CREATE_FAILED', toSafeRoomCreateLog(error));
}

function toSafeRoomCreateLog(error: unknown): Record<string, string | null> {
  return {
    name: error instanceof Error ? error.name : null,
    message: error instanceof Error ? error.message : String(error),
    code: typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : null,
  };
}
