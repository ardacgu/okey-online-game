import { describe, expect, it } from 'vitest';
import { createBotGameView } from '@/bots/views';
import { createInitialGameState, discardTile, getPreviousPlayerId } from '@/game-engine';

function createSeededRandom(seed = 1717) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function createBotTurnState() {
  const state = createInitialGameState({ random: createSeededRandom() });
  const activePlayer = state.players.find((player) => player.id === state.activePlayerId);

  if (!activePlayer) {
    throw new Error('Missing active player.');
  }

  return discardTile(state, activePlayer.id, activePlayer.hand[0].id);
}

describe('createBotGameView', () => {
  it('includes the bot private hand', () => {
    const state = createBotTurnState();
    const view = createBotGameView(state, state.activePlayerId);

    expect(view.self.id).toBe(state.activePlayerId);
    expect(view.self.hand).toHaveLength(14);
  });

  it('does not include opponent hands in the player list', () => {
    const state = createBotTurnState();
    const view = createBotGameView(state, state.activePlayerId);

    for (const player of view.players.filter((candidate) => candidate.id !== state.activePlayerId)) {
      expect('hand' in player).toBe(false);
      expect(player.handCount).toBeGreaterThan(0);
    }
  });

  it('does not expose draw pile order', () => {
    const state = createBotTurnState();
    const view = createBotGameView(state, state.activePlayerId);
    const serialized = JSON.stringify(view);

    expect(view.drawPileCount).toBe(state.drawPile.length);
    expect(serialized).not.toContain(state.drawPile[0].id);
  });

  it('exposes only public discard top tiles', () => {
    const state = createBotTurnState();
    const previousPlayerId = getPreviousPlayerId(state.players, state.activePlayerId);
    const previousTopTile = state.discardPiles[previousPlayerId].at(-1);
    const view = createBotGameView(state, state.activePlayerId);

    expect(view.previousDiscard.topTile?.id).toBe(previousTopTile?.id);
    expect(view.previousDiscard.count).toBe(1);
  });

  it('rejects human viewers', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = state.players.find((player) => !player.isBot);

    expect(() => createBotGameView(state, human?.id ?? '')).toThrow(/human/i);
  });

  it('rejects missing viewers', () => {
    const state = createBotTurnState();

    expect(() => createBotGameView(state, 'missing-bot')).toThrow(/missing/i);
  });

  it('keeps public player difficulty visible without revealing tiles', () => {
    const state = createBotTurnState();
    const view = createBotGameView(state, state.activePlayerId);
    const botViews = view.players.filter((player) => player.isBot);

    expect(botViews.every((player) => player.botDifficulty !== null)).toBe(true);
    expect(botViews.every((player) => 'handCount' in player)).toBe(true);
  });

  it('uses a copied hand array for the private bot view', () => {
    const state = createBotTurnState();
    const bot = state.players.find((player) => player.id === state.activePlayerId);
    const view = createBotGameView(state, state.activePlayerId);

    expect(view.self.hand).toEqual(bot?.hand);
    expect(view.self.hand).not.toBe(bot?.hand);
  });
});
