import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCAL_BOT_THINKING_MAX_MS,
  LOCAL_BOT_THINKING_MIN_MS,
  LOCAL_BOT_THINKING_REDUCED_MOTION_MS,
  createLocalBotThinkingTimer,
  getLocalBotThinkingDelay,
  getLocalBotThinkingPlayerId,
  isLocalBotTurnStillCurrent,
  type LocalBotThinkingTimer,
} from '@/lib/local-bot-thinking';
import { createInitialGameState, discardTile } from '@/game-engine';
import type { GameState } from '@/types/game';

afterEach(() => {
  vi.useRealTimers();
});

describe('local bot thinking timing', () => {
  it('uses a short but visible delay for normal motion', () => {
    expect(getLocalBotThinkingDelay({ random: () => 0 })).toBe(LOCAL_BOT_THINKING_MIN_MS);
    expect(getLocalBotThinkingDelay({ random: () => 1 })).toBe(LOCAL_BOT_THINKING_MAX_MS);
    expect(getLocalBotThinkingDelay({ random: () => 0.5 })).toBe(1050);
  });

  it('uses a compact delay when reduced motion is requested', () => {
    expect(getLocalBotThinkingDelay({ reducedMotion: true, random: () => 1 })).toBe(LOCAL_BOT_THINKING_REDUCED_MOTION_MS);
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

    vi.advanceTimersByTime(LOCAL_BOT_THINKING_MAX_MS);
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

    vi.advanceTimersByTime(firstTimer.delayMs - 1);
    expect(executed).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(executed).toEqual([firstBotId]);

    vi.advanceTimersByTime(LOCAL_BOT_THINKING_MIN_MS - 1);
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
