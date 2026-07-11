import type { BotDifficulty, GameState, Player } from '@/types/game';

export const ONLINE_BOT_TURN_MS_BY_DIFFICULTY: Readonly<Record<BotDifficulty, number>> = {
  easy: 8500,
  medium: 9000,
  hard: 9500,
};
export const ONLINE_HUMAN_TURN_MS = 45000;

export type OnlineTurnTimerKind = 'bot' | 'human';

export type OnlineTurnTimerState = Readonly<{
  turnKey: string;
  activePlayerId: string;
  turnNumber: number;
  startedAt: number;
  deadlineAt: number;
  durationMs: number;
  kind: OnlineTurnTimerKind;
}>;

export function createOnlineTurnTimerState(game: GameState, now: number): OnlineTurnTimerState | null {
  if (game.status === 'finished' || game.phase === 'finished') {
    return null;
  }

  const activePlayer = getActivePlayer(game);

  if (!activePlayer) {
    return null;
  }

  const durationMs = activePlayer.isBot ? ONLINE_BOT_TURN_MS_BY_DIFFICULTY[activePlayer.botDifficulty ?? 'medium'] : ONLINE_HUMAN_TURN_MS;

  return {
    turnKey: createOnlineTurnKey(game),
    activePlayerId: activePlayer.id,
    turnNumber: game.turnNumber,
    startedAt: now,
    deadlineAt: now + durationMs,
    durationMs,
    kind: activePlayer.isBot ? 'bot' : 'human',
  };
}

export function updateOnlineTurnTimerState(
  previous: OnlineTurnTimerState | null,
  game: GameState,
  now: number,
): OnlineTurnTimerState | null {
  if (!previous) {
    return createOnlineTurnTimerState(game, now);
  }

  if (isOnlineTurnTimerCurrent(game, previous)) {
    return previous;
  }

  return createOnlineTurnTimerState(game, now);
}

export function isOnlineTurnTimerCurrent(game: GameState, timer: Pick<OnlineTurnTimerState, 'activePlayerId' | 'turnKey'>): boolean {
  if (game.status === 'finished' || game.phase === 'finished') {
    return false;
  }

  return game.activePlayerId === timer.activePlayerId && createOnlineTurnKey(game) === timer.turnKey;
}

export function parseOnlineTurnTimerState(value: unknown): OnlineTurnTimerState | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.turnKey !== 'string' ||
    typeof value.activePlayerId !== 'string' ||
    !isNonNegativeInteger(value.turnNumber) ||
    !isFiniteNumber(value.startedAt) ||
    !isFiniteNumber(value.deadlineAt) ||
    !isPositiveInteger(value.durationMs) ||
    (value.kind !== 'bot' && value.kind !== 'human')
  ) {
    return null;
  }

  return {
    turnKey: value.turnKey,
    activePlayerId: value.activePlayerId,
    turnNumber: value.turnNumber,
    startedAt: value.startedAt,
    deadlineAt: value.deadlineAt,
    durationMs: value.durationMs,
    kind: value.kind,
  };
}

export function getActivePlayer(game: GameState): Player | null {
  return game.players.find((player) => player.id === game.activePlayerId) ?? null;
}

function createOnlineTurnKey(game: GameState): string {
  return game.activePlayerId + ':' + game.turnNumber;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}
