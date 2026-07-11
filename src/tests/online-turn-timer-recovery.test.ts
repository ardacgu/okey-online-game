import { describe, expect, it } from 'vitest';
import type { PlayerGameViewResponse } from '@/online/domain/types';
import {
  canViewerSendOnlineTurnTimerCommand,
  classifyOnlineTurnTimerFailure,
  createOnlineBotTurnCommandId,
  getOnlineTurnTimerCommandDelayMs,
  getOnlineTurnTimerRetryDelayMs,
  isOnlineTurnTimerCommandCurrent,
  OnlineApiResponseError,
  type OnlineTurnTimerCommandSnapshot,
} from '@/online/client/online-turn-timer-recovery';

const command: OnlineTurnTimerCommandSnapshot = {
  type: 'botTurn',
  expectedVersion: 7,
  activePlayerId: 'player-2',
  turnKey: 'player-2:4',
};

describe('online turn timer recovery', () => {
  it('retries an online timer command rejected just before its server deadline', () => {
    const error = new OnlineApiResponseError(
      'TIMER_NOT_DUE',
      'Dieser Timer-Zug ist noch nicht faellig.',
      80,
    );

    expect(classifyOnlineTurnTimerFailure(error)).toBe('retry');
    expect(getOnlineTurnTimerRetryDelayMs(error, 30)).toBe(75);
    expect(getOnlineTurnTimerRetryDelayMs(error, 100)).toBe(25);
  });

  it('retains a short fallback for older timer responses without server timing', () => {
    const legacyError = new OnlineApiResponseError(
      'INVALID_COMMAND',
      'Dieser Timer-Zug ist noch nicht faellig oder nicht mehr aktuell.',
    );

    expect(classifyOnlineTurnTimerFailure(legacyError)).toBe('retry');
    expect(getOnlineTurnTimerRetryDelayMs(legacyError, 0)).toBe(250);
  });

  it('resyncs stale timer commands without treating them as invalid player moves', () => {
    expect(classifyOnlineTurnTimerFailure(new OnlineApiResponseError('VERSION_CONFLICT', 'Der Spielstand wurde bereits veraendert.'))).toBe('resync');
    expect(classifyOnlineTurnTimerFailure(new OnlineApiResponseError('NOT_ACTIVE_PLAYER', 'Der Timer gehoert nicht mehr zum aktiven Spieler.'))).toBe('resync');
  });

  it('does not retry unrelated invalid commands indefinitely', () => {
    expect(classifyOnlineTurnTimerFailure(new OnlineApiResponseError('INVALID_COMMAND', 'Der aktive Spieler ist kein Bot.'))).toBe('report');
    expect(classifyOnlineTurnTimerFailure(new Error('Network failed'))).toBe('report');
  });

  it('retries only while version, active player and server timer still match', () => {
    const current = createGameView();

    expect(isOnlineTurnTimerCommandCurrent(current, command)).toBe(true);
    expect(isOnlineTurnTimerCommandCurrent({ ...current, version: 8 }, command)).toBe(false);
    expect(isOnlineTurnTimerCommandCurrent({ ...current, activePlayerId: 'player-3' }, command)).toBe(false);
    expect(isOnlineTurnTimerCommandCurrent({ ...current, turnTimer: { ...current.turnTimer!, turnKey: 'player-3:5' } }, command)).toBe(false);
  });

  it('allows room members to trigger due bot checks but keeps human timeouts host-only', () => {
    const hostView = createGameView();
    const guestView = { ...hostView, selfPlayerId: 'player-3' };

    expect(canViewerSendOnlineTurnTimerCommand(hostView, 'botTurn')).toBe(true);
    expect(canViewerSendOnlineTurnTimerCommand(guestView, 'botTurn')).toBe(true);
    expect(canViewerSendOnlineTurnTimerCommand(hostView, 'timeoutTurn')).toBe(true);
    expect(canViewerSendOnlineTurnTimerCommand(guestView, 'timeoutTurn')).toBe(false);
  });

  it('starts bot timer commands immediately and keeps human timeouts at the deadline', () => {
    expect(getOnlineTurnTimerCommandDelayMs('botTurn', 10_000, 1_000, 900)).toBe(0);
    expect(getOnlineTurnTimerCommandDelayMs('botTurn', 10_000, 9_000, 900)).toBe(0);
    expect(getOnlineTurnTimerCommandDelayMs('timeoutTurn', 10_000, 9_000, 900)).toBe(1_000);
  });

  it('creates a deterministic command id for the same due bot turn', () => {
    expect(createOnlineBotTurnCommandId('game-1', command, 12_000)).toBe('bot:game-1:7:player-2:4:12000');
    expect(createOnlineBotTurnCommandId('game-1', command, 12_000)).toBe(createOnlineBotTurnCommandId('game-1', command, 12_000));
    expect(createOnlineBotTurnCommandId('game-1', { ...command, expectedVersion: 8 }, 12_000)).not.toBe(createOnlineBotTurnCommandId('game-1', command, 12_000));
  });
});

function createGameView(): PlayerGameViewResponse {
  return {
    gameId: 'game-1',
    roomCode: 'ABCDEF',
    status: 'active',
    version: 7,
    phase: 'waitingForDraw',
    players: [
      {
        id: 'player-1',
        name: 'Host',
        seatIndex: 0,
        memberType: 'human',
        handCount: 14,
        connected: true,
        isHost: true,
        botDifficulty: null,
      },
      {
        id: 'player-2',
        name: 'Bot',
        seatIndex: 1,
        memberType: 'bot',
        handCount: 14,
        connected: true,
        isHost: false,
        botDifficulty: 'medium',
      },
      {
        id: 'player-3',
        name: 'Guest',
        seatIndex: 2,
        memberType: 'human',
        handCount: 14,
        connected: true,
        isHost: false,
        botDifficulty: null,
      },
    ],
    selfPlayerId: 'player-1',
    activePlayerId: 'player-2',
    turnNumber: 4,
    drawPileCount: 20,
    discardPiles: [],
    takeableDiscard: { playerId: 'player-1', count: 0, canTake: false, topTile: null },
    indicatorTile: { id: 'indicator', kind: 'number', color: 'red', number: 1, copy: 1 },
    okeyTile: { color: 'red', number: 2 },
    lastAction: { type: 'initialDeal', playerId: null, tileId: null, turnNumber: 0, message: 'Start' },
    result: null,
    turnTimer: {
      kind: 'bot',
      activePlayerId: 'player-2',
      turnKey: 'player-2:4',
      turnNumber: 4,
      startedAt: 1_000,
      deadlineAt: 6_500,
      durationMs: 5_500,
    },
  };
}
