import type { GameState } from '@/types/game';

export const LOCAL_BOT_THINKING_MIN_MS = 700;
export const LOCAL_BOT_THINKING_MAX_MS = 1400;
export const LOCAL_BOT_THINKING_REDUCED_MOTION_MS = 180;

export type LocalBotThinkingTimer = Readonly<{
  playerId: string;
  revision: number;
  turnKey: string;
  delayMs: number;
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
  if (options.reducedMotion) {
    return LOCAL_BOT_THINKING_REDUCED_MOTION_MS;
  }

  const random = clampRandom(options.random?.() ?? Math.random());
  const span = LOCAL_BOT_THINKING_MAX_MS - LOCAL_BOT_THINKING_MIN_MS;

  return Math.round(LOCAL_BOT_THINKING_MIN_MS + random * span);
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

function createLocalBotTurnKey(playerId: string, revision: number): string {
  return playerId + ':' + revision;
}

function clampRandom(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(1, Math.max(0, value));
}
