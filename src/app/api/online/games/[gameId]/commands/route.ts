import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { parseOnlineCommand } from '@/online/server/validation';

export async function POST(request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { gameId } = await context.params;
    const command = parseOnlineCommand(await readJson(request), gameId, identity);
    const result = await getOnlineGameService().submitGameCommand(command, identity);

    return okJson(result);
  } catch (error) {
    return errorJson(error);
  }
}
