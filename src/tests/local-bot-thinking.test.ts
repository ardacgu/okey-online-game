import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCAL_BOT_THINKING_MS,
  createPreparedLocalBotTurn,
  createLocalBotThinkingTimer,
  getPreparedLocalBotTurnResult,
  getLocalBotThinkingDelay,
  getLocalBotThinkingPlayerId,
  isLocalBotTurnStillCurrent,
  resolveLocalBotTurnResolution,
  type LocalBotThinkingTimer,
} from '@/lib/local-bot-thinking';
import { createInitialGameState, discardTile } from '@/game-engine';
import type { BotDifficulty, GameState } from '@/types/game';

afterEach(() => {
  vi.useRealTimers();
});

describe('local bot thinking timing', () => {
  it('uses a fixed delay for each bot difficulty', () => {
    expect(getLocalBotThinkingDelay('easy', { random: () => 0 })).toBe(3500);
    expect(getLocalBotThinkingDelay('medium', { random: () => 0.5 })).toBe(5500);
    expect(getLocalBotThinkingDelay('hard', { random: () => 1 })).toBe(7500);
    expect(LOCAL_BOT_THINKING_MS).toEqual({ easy: 3500, medium: 5500, hard: 7500 });
  });

  it('keeps the difficulty-specific turn delay when reduced motion is requested', () => {
    expect(getLocalBotThinkingDelay('hard', { reducedMotion: true, random: () => 1 })).toBe(7500);
  });

  it('sets thinking only for the active local bot', () => {
    const botState = createBotTurnState();
    const humanState = { ...botState, activePlayerId: 'human' };

    expect(getLocalBotThinkingPlayerId(botState)).toBe(botState.activePlayerId);
    expect(getLocalBotThinkingPlayerId(humanState)).toBeNull();
    expect(getLocalBotThinkingPlayerId({ ...botState, status: 'finished' })).toBeNull();
    expect(getLocalBotThinkingPlayerId(botState, true)).toBeNull();
  });

  it('keeps thinking timer metadata free of hidden bot hand values', () => {
    const state = createBotTurnState();
    const activeBot = state.players.find((player) => player.id === state.activePlayerId);
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId, { random: () => 0.25 });
    const serializedTimer = JSON.stringify(timer);

    expect(activeBot?.isBot).toBe(true);
    expect(serializedTimer).not.toContain(activeBot?.hand[0]?.id);
    expect(serializedTimer).not.toContain(activeBot?.hand.at(-1)?.id);
  });

  it('rejects bot timers when revision, active player, or status changed', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId, { random: () => 0 });

    expect(isLocalBotTurnStillCurrent(state, timer)).toBe(true);
    expect(isLocalBotTurnStillCurrent({ ...state, revision: state.revision + 1 }, timer)).toBe(false);
    expect(isLocalBotTurnStillCurrent({ ...state, activePlayerId: 'human' }, timer)).toBe(false);
    expect(isLocalBotTurnStillCurrent({ ...state, status: 'finished', phase: 'finished' }, timer)).toBe(false);
  });

  it('creates a distinct thinking key for every new bot turn', () => {
    const state = createBotTurnState();
    const firstTimer = createLocalBotThinkingTimer(state, state.activePlayerId);
    const nextBotId = state.players.find((player) => player.isBot && player.id !== state.activePlayerId)?.id;

    if (!nextBotId) {
      throw new Error('Missing next bot player.');
    }

    const nextState = { ...state, activePlayerId: nextBotId, revision: state.revision + 1 };
    const secondTimer = createLocalBotThinkingTimer(nextState, nextBotId);

    expect(secondTimer.turnKey).not.toBe(firstTimer.turnKey);
    expect(firstTimer.delayMs).toBe(getLocalBotThinkingDelay(getBotDifficulty(state, state.activePlayerId)));
    expect(secondTimer.delayMs).toBe(getLocalBotThinkingDelay(getBotDifficulty(nextState, nextBotId)));
  });

  it('uses a prepared bot result only for the matching active turn', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);
    const result = { stateRevision: state.revision + 1 };
    const prepared = createPreparedLocalBotTurn(timer, result);

    expect(getPreparedLocalBotTurnResult(state, timer, prepared)).toBe(result);
    expect(getPreparedLocalBotTurnResult({ ...state, revision: state.revision + 1 }, timer, prepared)).toBeNull();
    expect(getPreparedLocalBotTurnResult({ ...state, activePlayerId: 'human' }, timer, prepared)).toBeNull();
  });

  it('uses the worker result after the minimum thinking duration', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);
    const result = { stateRevision: state.revision + 1 };
    const prepared = createPreparedLocalBotTurn(timer, result);

    expect(resolveLocalBotTurnResolution(state, timer, 'ready', prepared, false)).toEqual({ type: 'wait' });
    expect(resolveLocalBotTurnResolution(state, timer, 'ready', prepared, true)).toEqual({ type: 'apply', result });
  });

  it('keeps thinking when the worker is still running after the deadline', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);

    expect(resolveLocalBotTurnResolution(state, timer, 'pending', null, true)).toEqual({ type: 'wait' });
  });

  it('allows a main-thread fallback only after a worker failure and the deadline', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);

    expect(resolveLocalBotTurnResolution(state, timer, 'failed', null, false)).toEqual({ type: 'wait' });
    expect(resolveLocalBotTurnResolution(state, timer, 'failed', null, true)).toEqual({ type: 'fallback' });
  });

  it('ignores an outdated worker result', () => {
    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);
    const prepared = createPreparedLocalBotTurn(timer, { stateRevision: state.revision + 1 });

    expect(resolveLocalBotTurnResolution({ ...state, revision: state.revision + 1 }, timer, 'ready', prepared, true)).toEqual({ type: 'cancel' });
  });

  it('keeps a prepared bot result pending until the fixed thinking duration ends', () => {
    vi.useFakeTimers();

    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId);
    const result = { stateRevision: state.revision + 1 };
    const prepared = createPreparedLocalBotTurn(timer, result);
    const applyPrepared = vi.fn();

    setTimeout(() => {
      const preparedResult = getPreparedLocalBotTurnResult(state, timer, prepared);

      if (preparedResult) {
        applyPrepared(preparedResult);
      }
    }, timer.delayMs);

    vi.advanceTimersByTime(timer.delayMs - 1);
    expect(applyPrepared).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(applyPrepared).toHaveBeenCalledWith(result);
  });

  it('does not execute the bot turn immediately or more than once', () => {
    vi.useFakeTimers();

    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId, { random: () => 0 });
    const execute = vi.fn();
    let thinkingPlayerId: string | null = timer.playerId;

    setTimeout(() => {
      thinkingPlayerId = null;
      execute(timer);
    }, timer.delayMs);

    expect(thinkingPlayerId).toBe(timer.playerId);
    expect(execute).not.toHaveBeenCalled();

    vi.advanceTimersByTime(timer.delayMs - 1);
    expect(execute).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(thinkingPlayerId).toBeNull();

    vi.advanceTimersByTime(timer.delayMs);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending timer when another player becomes active', () => {
    vi.useFakeTimers();

    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId, { random: () => 0 });
    const execute = vi.fn();
    let latestState: GameState = state;

    setTimeout(() => {
      if (isLocalBotTurnStillCurrent(latestState, timer)) {
        execute(timer);
      }
    }, timer.delayMs);

    latestState = { ...state, activePlayerId: 'human' };
    vi.advanceTimersByTime(timer.delayMs);

    expect(execute).not.toHaveBeenCalled();
  });

  it('cancels a pending timer when the game is finished', () => {
    vi.useFakeTimers();

    const state = createBotTurnState();
    const timer = createLocalBotThinkingTimer(state, state.activePlayerId, { random: () => 0 });
    const execute = vi.fn();
    let latestState: GameState = state;

    setTimeout(() => {
      if (isLocalBotTurnStillCurrent(latestState, timer)) {
        execute(timer);
      }
    }, timer.delayMs);

    latestState = { ...state, status: 'finished', phase: 'finished' };
    vi.advanceTimersByTime(timer.delayMs);

    expect(execute).not.toHaveBeenCalled();
  });

  it('runs multiple bot turns in sequence instead of together', () => {
    vi.useFakeTimers();

    const firstState = createBotTurnState();
    const firstBotId = firstState.activePlayerId;
    const secondBotId = firstState.players.find((player) => player.isBot && player.id !== firstBotId)?.id;

    if (!secondBotId) {
      throw new Error('Missing second bot.');
    }

    const executed: string[] = [];
    let latestState: GameState = firstState;

    const schedule = (state: GameState) => {
      const playerId = getLocalBotThinkingPlayerId(state);

      if (!playerId) {
        return null;
      }

      const timer = createLocalBotThinkingTimer(state, playerId, { random: () => 0 });
      setTimeout(() => {
        if (!isLocalBotTurnStillCurrent(latestState, timer)) {
          return;
        }

        executed.push(timer.playerId);

        if (executed.length < 2) {
          latestState = { ...latestState, activePlayerId: secondBotId, revision: latestState.revision + 1 };
          schedule(latestState);
        }
      }, timer.delayMs);

      return timer;
    };

    const firstTimer = schedule(latestState) as LocalBotThinkingTimer;
    const secondDelayMs = getLocalBotThinkingDelay(getBotDifficulty(firstState, secondBotId));

    vi.advanceTimersByTime(firstTimer.delayMs - 1);
    expect(executed).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(executed).toEqual([firstBotId]);

    vi.advanceTimersByTime(secondDelayMs - 1);
    expect(executed).toEqual([firstBotId]);

    vi.advanceTimersByTime(1);
    expect(executed).toEqual([firstBotId, secondBotId]);
  });
});

function createBotTurnState(): GameState {
  const initial = createInitialGameState();
  const human = initial.players.find((player) => !player.isBot);

  if (!human) {
    throw new Error('Missing human player.');
  }

  return discardTile(initial, human.id, human.hand[0].id);
}

function getBotDifficulty(state: GameState, playerId: string): BotDifficulty {
  const player = state.players.find((candidate) => candidate.id === playerId);

  if (!player?.botDifficulty) {
    throw new Error('Missing bot difficulty.');
  }

  return player.botDifficulty;
}
