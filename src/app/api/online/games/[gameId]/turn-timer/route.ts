import { errorJson, getIdentityFromRequest, okJson, readJson } from '@/online/server/http';
import { getOnlineGameService } from '@/online/server/online-service';
import { parseOnlineTurnTimerCommand } from '@/online/server/validation';
import { logOnlineBotTiming } from '@/online/diagnostics/bot-timing-logs';

export async function POST(request: Request, context: { params: Promise<{ gameId: string }> }) {
  try {
    const identity = await getIdentityFromRequest(request);
    const { gameId } = await context.params;
    const command = parseOnlineTurnTimerCommand(await readJson(request), gameId);
    logOnlineBotTiming('TURN_TIMER_ROUTE_RECEIVED', {
      gameId,
      expectedVersion: command.expectedVersion,
      commandId: command.commandId,
      receivedAt: Date.now(),
      commandType: command.type,
    });
    const result = await getOnlineGameService().submitTurnTimerCommand(command, identity);

    return okJson(result);
  } catch (error) {
    return errorJson(error);
  }
}
