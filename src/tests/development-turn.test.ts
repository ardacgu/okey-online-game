import { describe, expect, it } from 'vitest';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { createInitialGameState, discardTile } from '@/game-engine';

function createSeededRandom(seed = 99) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('executeDevelopmentTurn', () => {
  it('uses regular engine actions for a local non-human test player', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = state.players.find((player) => player.id === state.activePlayerId);
    const afterHumanDiscard = discardTile(state, state.activePlayerId, human?.hand[0].id ?? '');
    const activeTestPlayer = afterHumanDiscard.players.find((player) => player.id === afterHumanDiscard.activePlayerId);
    const nextState = executeDevelopmentTurn(afterHumanDiscard, () => 0);

    expect(activeTestPlayer?.isBot).toBe(true);
    expect(nextState.lastAction.type).toBe('developmentTurn');
    expect(nextState.turnNumber).toBe(afterHumanDiscard.turnNumber + 1);
    expect(nextState.activePlayerId).not.toBe(afterHumanDiscard.activePlayerId);
  }, 15_000);
});
