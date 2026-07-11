import type { PlayerGameViewResponse } from '../domain/types';
import { ONLINE_BOT_TIMER_COMMAND_LEAD_MS } from '../domain/turn-timer-command-timing';

export type OnlineTurnTimerCommandSnapshot = Readonly<{
  type: 'botTurn' | 'timeoutTurn';
  expectedVersion: number;
  activePlayerId: string;
  turnKey: string;
}>;

export type OnlineTurnTimerFailureAction = 'report' | 'resync' | 'retry';

export class OnlineApiResponseError extends Error {
  constructor(
    public readonly code: string | null,
    message: string,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'OnlineApiResponseError';
  }
}

export function classifyOnlineTurnTimerFailure(error: unknown): OnlineTurnTimerFailureAction {
  if (!(error instanceof OnlineApiResponseError)) {
    return 'report';
  }

  if (error.code === 'VERSION_CONFLICT' || error.code === 'NOT_ACTIVE_PLAYER' || error.code === 'GAME_ALREADY_FINISHED') {
    return 'resync';
  }

  if (error.code === 'TIMER_NOT_DUE') {
    return 'retry';
  }

  if (
    error.code === 'INVALID_COMMAND' &&
    /timer-zug.*(?:noch nicht faellig|nicht mehr aktuell)/i.test(error.message)
  ) {
    return 'retry';
  }

  return 'report';
}

export function getOnlineTurnTimerRetryDelayMs(
  error: unknown,
  elapsedSinceFailureMs: number,
  fallbackDelayMs = 250,
  safetyMarginMs = 25,
): number {
  if (
    error instanceof OnlineApiResponseError &&
    error.retryAfterMs !== null &&
    Number.isFinite(error.retryAfterMs) &&
    error.retryAfterMs >= 0
  ) {
    return Math.max(0, Math.ceil(error.retryAfterMs - Math.max(0, elapsedSinceFailureMs))) + safetyMarginMs;
  }

  return fallbackDelayMs;
}

export function getOnlineTurnTimerCommandDelayMs(
  type: OnlineTurnTimerCommandSnapshot['type'],
  deadlineAt: number,
  now: number,
  _botCommandLeadMs = ONLINE_BOT_TIMER_COMMAND_LEAD_MS,
): number {
  void _botCommandLeadMs;

  if (type === 'botTurn') {
    return 0;
  }

  return Math.max(0, Math.ceil(deadlineAt - now));
}

export function isOnlineTurnTimerCommandCurrent(
  game: PlayerGameViewResponse,
  command: OnlineTurnTimerCommandSnapshot,
): boolean {
  const timer = game.turnTimer;
  const expectedKind = command.type === 'botTurn' ? 'bot' : 'human';

  return (
    game.status === 'active' &&
    game.version === command.expectedVersion &&
    game.activePlayerId === command.activePlayerId &&
    timer?.activePlayerId === command.activePlayerId &&
    timer.turnKey === command.turnKey &&
    timer.kind === expectedKind
  );
}

export function canViewerSendOnlineTurnTimerCommand(
  game: PlayerGameViewResponse,
  type: OnlineTurnTimerCommandSnapshot['type'],
): boolean {
  const viewer = game.players.find((player) => player.id === game.selfPlayerId);

  if (viewer?.memberType !== 'human') {
    return false;
  }

  if (type === 'botTurn') {
    return true;
  }

  return viewer.isHost;
}

export function createOnlineBotTurnCommandId(
  gameId: string,
  command: OnlineTurnTimerCommandSnapshot,
  deadlineAt: number,
): string {
  return ['bot', gameId, command.expectedVersion, command.turnKey, Math.trunc(deadlineAt)].join(':');
}
