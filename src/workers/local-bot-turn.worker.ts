import { executeBotTurn, type ExecutedBotTurn } from '@/bots/strategy';
import type { LocalBotWorkerRequest, LocalBotWorkerResponse } from '@/lib/local-bot-thinking';

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<LocalBotWorkerRequest>) => void) | null;
  postMessage: (message: LocalBotWorkerResponse<ExecutedBotTurn>) => void;
};

workerScope.onmessage = (event: MessageEvent<LocalBotWorkerRequest>) => {
  const request = event.data;
  const startedAt = performance.now();

  try {
    const result = executeBotTurn(request.game, request.playerId);
    const response: LocalBotWorkerResponse<ExecutedBotTurn> = {
      success: true,
      turnKey: request.turnKey,
      result,
      computeMs: performance.now() - startedAt,
    };

    workerScope.postMessage(response);
  } catch (error) {
    const response: LocalBotWorkerResponse<ExecutedBotTurn> = {
      success: false,
      turnKey: request.turnKey,
      error: error instanceof Error ? error.message : 'Unknown bot worker error.',
      computeMs: performance.now() - startedAt,
    };

    workerScope.postMessage(response);
  }
};
