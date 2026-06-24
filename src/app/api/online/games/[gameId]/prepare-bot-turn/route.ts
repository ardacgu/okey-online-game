import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { parseOnlineTurnTimerCommand } from '@/online/server/validation';

export async function POST(request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { gameId } = await context.params;
    const command = parseOnlineTurnTimerCommand(await readJson(request), gameId);
    await getOnlineGameService().prepareBotTurn(command, identity);

    return okJson({ prepared: true });
  } catch (error) {
    return errorJson(error);
  }
}
