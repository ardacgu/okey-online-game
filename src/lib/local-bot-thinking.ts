import type { GameState } from '@/types/game';

export const LOCAL_BOT_THINKING_MS = 3000;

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
  return {
    playerId,
    revision: game.revision,
    turnKey: createLocalBotTurnKey(playerId, game.revision),
    delayMs: getLocalBotThinkingDelay(options),
  };
}

export function getLocalBotThinkingDelay(options: Readonly<{ reducedMotion?: boolean; random?: () => number }> = {}): number {
  void options;

  return LOCAL_BOT_THINKING_MS;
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

function createLocalBotTurnKey(playerId: string, revision: number): string {
  return playerId + ':' + revision;
}
