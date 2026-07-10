export type OnlineErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_ALREADY_STARTED'
  | 'ROOM_CLOSED'
  | 'NOT_ROOM_MEMBER'
  | 'NOT_ROOM_HOST'
  | 'SEAT_TAKEN'
  | 'INVALID_ROOM_CODE'
  | 'GAME_NOT_FOUND'
  | 'GAME_NOT_STARTED'
  | 'GAME_ALREADY_FINISHED'
  | 'NOT_ACTIVE_PLAYER'
  | 'INVALID_GAME_PHASE'
  | 'TIMER_NOT_DUE'
  | 'VERSION_CONFLICT'
  | 'DUPLICATE_COMMAND'
  | 'INVALID_COMMAND'
  | 'UNAUTHORIZED'
  | 'ACCOUNT_BANNED'
  | 'ACCOUNT_DELETED'
  | 'GUEST_NOT_ALLOWED'
  | 'DEVELOPMENT_AUTH_DISABLED'
  | 'VALIDATION_ERROR';

export class OnlineGameError extends Error {
  constructor(
    public readonly code: OnlineErrorCode,
    message: string,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'OnlineGameError';
  }
}

export function isOnlineGameError(error: unknown): error is OnlineGameError {
  return error instanceof OnlineGameError;
}
