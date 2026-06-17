import { describe, expect, it } from 'vitest';
import {
  InvalidGameActionError,
  createInitialGameState,
  discardTile,
  discardTileAndDeclareWin,
  drawTileFromPile,
} from '@/game-engine';
import type { GameState, OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';

const redSixOkey: OkeyTile = { color: 'red', number: 6 };

function tile(color: TileColor, number: TileNumber, copy = 1, id = color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function createWinningFourteen(): readonly Tile[] {
  return [
    tile('red', 1),
    tile('blue', 1),
    tile('black', 1),
    tile('red', 2),
    tile('red', 3),
    tile('red', 4),
    tile('blue', 5),
    tile('blue', 6),
    tile('blue', 7),
    tile('blue', 8),
    tile('red', 9),
    tile('blue', 9),
    tile('black', 9),
    tile('yellow', 9),
  ];
}

function createSevenPairsFourteen(): readonly Tile[] {
  return [
    tile('red', 1, 1),
    tile('red', 1, 2),
    tile('blue', 2, 1),
    tile('blue', 2, 2),
    tile('black', 3, 1),
    tile('black', 3, 2),
    tile('yellow', 4, 1),
    tile('yellow', 4, 2),
    tile('red', 5, 1),
    tile('red', 5, 2),
    tile('blue', 8, 1),
    tile('blue', 8, 2),
    tile('black', 9, 1),
    tile('black', 9, 2),
  ];
}

function createWinState(hand: readonly Tile[]): GameState {
  const state = createInitialGameState({ random: () => 0.42 });
  const human = state.players.find((player) => player.id === 'human');

  if (!human) {
    throw new Error('Missing human player.');
  }

  return {
    ...state,
    phase: 'waitingForDiscard',
    status: 'active',
    activePlayerId: 'human',
    indicatorTile: tile('red', 5, 1, 'indicator-red-5') as Extract<Tile, { kind: 'number' }>,
    okeyTile: redSixOkey,
    players: state.players.map((player) =>
      player.id === 'human' ? { ...player, hand } : { ...player, hand: [] },
    ),
    drawPile: [],
    discardPiles: Object.fromEntries(state.players.map((player) => [player.id, []])),
    result: null,
    finishReason: null,
  };
}

describe('discardTileAndDeclareWin', () => {
  it('declares a standard win', () => {
    const discard = tile('yellow', 13, 1, 'discard-yellow-13');
    const state = createWinState([...createWinningFourteen(), discard]);
    const nextState = discardTileAndDeclareWin(state, 'human', discard.id);

    expect(nextState.status).toBe('finished');
    expect(nextState.result?.winnerId).toBe('human');
    expect(nextState.result?.winType).toBe('standard');
    expect(nextState.result?.arrangement).toBeTruthy();
    expect(nextState.result?.finalDiscardTile.id).toBe(discard.id);
  });

  it('declares a seven-pairs win', () => {
    const discard = tile('yellow', 13, 1, 'discard-seven-pairs');
    const state = createWinState([...createSevenPairsFourteen(), discard]);
    const nextState = discardTileAndDeclareWin(state, 'human', discard.id);

    expect(nextState.result?.winType).toBe('sevenPairs');
    expect(nextState.result?.arrangement.pairs).toHaveLength(7);
  });

  it('records a win by discarding a real Okey', () => {
    const discard = tile('red', 6, 1);
    const state = createWinState([...createWinningFourteen(), discard]);
    const nextState = discardTileAndDeclareWin(state, 'human', discard.id);

    expect(nextState.result?.finalDiscardWasOkey).toBe(true);
  });

  it('rejects wrong player, wrong phase, missing tile, and invalid remaining hand', () => {
    const discard = tile('yellow', 13, 1, 'discard-invalid');
    const state = createWinState([...createWinningFourteen(), discard]);
    const wrongPhase = { ...state, phase: 'waitingForDraw' as const };
    const invalidHand = createWinState([...createWinningFourteen().slice(0, 13), tile('yellow', 12), discard]);

    expect(() => discardTileAndDeclareWin(state, 'opponent-left', discard.id)).toThrow(InvalidGameActionError);
    expect(() => discardTileAndDeclareWin(wrongPhase, 'human', discard.id)).toThrow(InvalidGameActionError);
    expect(() => discardTileAndDeclareWin(state, 'human', 'missing-tile')).toThrow();
    expect(() => discardTileAndDeclareWin(invalidHand, 'human', discard.id)).toThrow(InvalidGameActionError);
  });

  it('does not mutate input state on failure and blocks actions after a win', () => {
    const discard = tile('yellow', 13, 1, 'discard-final');
    const invalidHand = createWinState([...createWinningFourteen().slice(0, 13), tile('yellow', 12), discard]);
    const originalIds = invalidHand.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id);

    expect(() => discardTileAndDeclareWin(invalidHand, 'human', discard.id)).toThrow(InvalidGameActionError);
    expect(invalidHand.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id)).toEqual(originalIds);

    const wonState = discardTileAndDeclareWin(createWinState([...createWinningFourteen(), discard]), 'human', discard.id);
    expect(() => drawTileFromPile(wonState, 'human')).toThrow(InvalidGameActionError);
    expect(() => discardTile(wonState, 'human', wonState.players[0].hand[0].id)).toThrow(InvalidGameActionError);
  });
});
