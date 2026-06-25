import type { BotDifficulty, GameState } from '@/types/game';

export const LOCAL_BOT_THINKING_MS: Readonly<Record<BotDifficulty, number>> = {
  easy: 3500,
  medium: 5500,
  hard: 7500,
};

export type LocalBotThinkingTimer = Readonly<{
  playerId: string;
  revision: number;
  turnKey: string;
  delayMs: number;
}>;

export type PreparedLocalBotTurn<TResult> = Readonly<{
  timer: LocalBotThinkingTimer;
  result: TResult;
}>;

export type LocalBotWorkerRequest = Readonly<{
  game: GameState;
  playerId: string;
  turnKey: string;
}>;

export type LocalBotWorkerResponse<TResult> =
  | Readonly<{ success: true; turnKey: string; result: TResult; computeMs: number }>
  | Readonly<{ success: false; turnKey: string; error: string; computeMs: number }>;

export type LocalBotWorkerStatus = 'pending' | 'ready' | 'failed';

export type LocalBotTurnResolution<TResult> =
  | Readonly<{ type: 'apply'; result: TResult }>
  | Readonly<{ type: 'wait' }>
  | Readonly<{ type: 'fallback' }>
  | Readonly<{ type: 'cancel' }>;

export function getLocalBotThinkingPlayerId(game: GameState, animationLocked = false): string | null {
  if (animationLocked || game.status === 'finished') {
    return null;
  }

  const activePlayer = game.players.find((player) => player.id === game.activePlayerId);

  return activePlayer?.isBot ? activePlayer.id : null;
}

export function createLocalBotThinkingTimer(
  game: GameState,
  playerId: string,
  options: Readonly<{ reducedMotion?: boolean; random?: () => number }> = {},
): LocalBotThinkingTimer {
  const player = game.players.find((candidate) => candidate.id === playerId);

  return {
    playerId,
    revision: game.revision,
    turnKey: createLocalBotTurnKey(playerId, game.revision),
    delayMs: getLocalBotThinkingDelay(player?.botDifficulty ?? 'medium', options),
  };
}

export function getLocalBotThinkingDelay(
  difficulty: BotDifficulty,
  options: Readonly<{ reducedMotion?: boolean; random?: () => number }> = {},
): number {
  void options;

  return LOCAL_BOT_THINKING_MS[difficulty];
}

export function isLocalBotTurnStillCurrent(game: GameState, timer: Pick<LocalBotThinkingTimer, 'playerId' | 'revision'>): boolean {
  if (game.status === 'finished' || game.phase === 'finished') {
    return false;
  }

  if (game.revision !== timer.revision || game.activePlayerId !== timer.playerId) {
    return false;
  }

  return getLocalBotThinkingPlayerId(game) === timer.playerId;
}

export function createPreparedLocalBotTurn<TResult>(timer: LocalBotThinkingTimer, result: TResult): PreparedLocalBotTurn<TResult> {
  return { timer, result };
}

export function getPreparedLocalBotTurnResult<TResult>(
  game: GameState,
  timer: LocalBotThinkingTimer,
  prepared: PreparedLocalBotTurn<TResult> | null,
): TResult | null {
  if (!prepared || prepared.timer.turnKey !== timer.turnKey || !isLocalBotTurnStillCurrent(game, prepared.timer)) {
    return null;
  }

  return prepared.result;
}

export function resolveLocalBotTurnResolution<TResult>(
  game: GameState,
  timer: LocalBotThinkingTimer,
  workerStatus: LocalBotWorkerStatus,
  prepared: PreparedLocalBotTurn<TResult> | null,
  minimumThinkingElapsed: boolean,
): LocalBotTurnResolution<TResult> {
  if (!isLocalBotTurnStillCurrent(game, timer)) {
    return { type: 'cancel' };
  }

  const preparedResult = getPreparedLocalBotTurnResult(game, timer, prepared);

  if (preparedResult && minimumThinkingElapsed) {
    return { type: 'apply', result: preparedResult };
  }

  if (workerStatus === 'failed' && minimumThinkingElapsed) {
    return { type: 'fallback' };
  }

  return { type: 'wait' };
}

function createLocalBotTurnKey(playerId: string, revision: number): string {
  return playerId + ':' + revision;
}
