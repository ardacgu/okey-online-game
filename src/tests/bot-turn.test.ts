import { describe, expect, it } from 'vitest';
import { executeBotTurn } from '@/bots/strategy';
import { createInitialGameState, discardTile, validateGameState } from '@/game-engine';

function createSeededRandom(seed = 5252) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function createBotTurnState() {
  const state = createInitialGameState({ random: createSeededRandom() });
  const human = state.players.find((player) => player.id === state.activePlayerId);

  if (!human) {
    throw new Error('Missing active player.');
  }

  return discardTile(state, human.id, human.hand[0].id);
}

describe('executeBotTurn', () => {
  it('draws and discards through regular engine actions', () => {
    const state = createBotTurnState();
    const result = executeBotTurn(state, state.activePlayerId, { random: () => 0.8 });

    expect(result.state.turnNumber).toBe(state.turnNumber + 1);
    expect(result.state.activePlayerId).not.toBe(state.activePlayerId);
    expect(result.decision.discard?.tileId).toBeTruthy();
  }, 15_000);

  it('keeps the resulting state valid', () => {
    const state = createBotTurnState();
    const result = executeBotTurn(state, state.activePlayerId, { random: () => 0.2 });

    expect(() => validateGameState(result.state)).not.toThrow();
  }, 15_000);

  it('records a botTurn last action', () => {
    const state = createBotTurnState();
    const result = executeBotTurn(state, state.activePlayerId, { random: () => 0.8 });

    expect(result.state.lastAction.type).toBe('botTurn');
  }, 15_000);

  it('rejects human bot-turn execution', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = state.players.find((player) => !player.isBot);

    expect(() => executeBotTurn(state, human?.id ?? '')).toThrow(/bot/i);
  });

  it('rejects an inactive bot', () => {
    const state = createBotTurnState();
    const inactiveBot = state.players.find((player) => player.isBot && player.id !== state.activePlayerId);

    expect(() => executeBotTurn(state, inactiveBot?.id ?? '')).toThrow(/active/i);
  });

  it('returns before and after draw evaluations', () => {
    const state = createBotTurnState();
    const result = executeBotTurn(state, state.activePlayerId, { random: () => 0.8 });

    expect(result.decision.before.score).toEqual(expect.any(Number));
    expect(result.decision.afterDraw?.score).toEqual(expect.any(Number));
  });

  it('does not mutate the input state', () => {
    const state = createBotTurnState();
    const originalActiveHand = state.players.find((player) => player.id === state.activePlayerId)?.hand.map((tile) => tile.id);

    executeBotTurn(state, state.activePlayerId, { random: () => 0.8 });

    expect(state.players.find((player) => player.id === state.activePlayerId)?.hand.map((tile) => tile.id)).toEqual(originalActiveHand);
  });

  it('can chain through several bot turns until the human is active again', () => {
    let state = createBotTurnState();

    while (state.players.find((player) => player.id === state.activePlayerId)?.isBot && state.status === 'active') {
      state = executeBotTurn(state, state.activePlayerId, { random: () => 0.8 }).state;
    }

    expect(state.players.find((player) => player.id === state.activePlayerId)?.isBot).toBe(false);
  }, 20_000);
});
