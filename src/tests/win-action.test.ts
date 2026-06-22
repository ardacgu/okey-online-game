import { describe, expect, it } from 'vitest';
import {
  InvalidGameActionError,
  createInitialGameState,
  createTileSet,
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
    tile('yellow', 5, 1),
    tile('yellow', 5, 2),
    tile('blue', 8, 1),
    tile('blue', 8, 2),
    tile('black', 9, 1),
    tile('black', 9, 2),
  ];
}

function createWinState(hand: readonly Tile[]): GameState {
  const state = createInitialGameState({ random: () => 0.42 });
  const tiles = createTileSet();
  const indicatorTile = findCanonicalTile(tiles, tile('red', 5)) as Extract<Tile, { kind: 'number' }>;
  const normalizedHand = hand.map((candidate) => findCanonicalTile(tiles, candidate));
  const assignedTileIds = new Set([indicatorTile.id, ...normalizedHand.map((candidate) => candidate.id)]);

  return {
    ...state,
    phase: 'waitingForDiscard',
    status: 'active',
    activePlayerId: 'human',
    indicatorTile,
    okeyTile: redSixOkey,
    players: state.players.map((player) =>
      player.id === 'human' ? { ...player, hand: normalizedHand } : { ...player, hand: [] },
    ),
    drawPile: tiles.filter((candidate) => !assignedTileIds.has(candidate.id)),
    discardPiles: Object.fromEntries(state.players.map((player) => [player.id, []])),
    result: null,
    finishReason: null,
  };
}

function findCanonicalTile(tiles: readonly Tile[], candidate: Tile): Tile {
  const matchingTile = tiles.find(
    (tile) =>
      tile.kind === candidate.kind &&
      tile.copy === candidate.copy &&
      (tile.kind !== 'number' || (candidate.kind === 'number' && tile.color === candidate.color && tile.number === candidate.number)),
  );

  if (!matchingTile) {
    throw new Error('Missing canonical tile for test fixture.');
  }

  return matchingTile;
}

function lastHumanTileId(state: GameState): string {
  const tileId = state.players.find((player) => player.id === 'human')?.hand.at(-1)?.id;

  if (!tileId) {
    throw new Error('Missing final human tile in test state.');
  }

  return tileId;
}

describe('discardTileAndDeclareWin', () => {
  it('declares a standard win', () => {
    const discard = tile('yellow', 13, 1, 'discard-yellow-13');
    const state = createWinState([...createWinningFourteen(), discard]);
    const discardId = lastHumanTileId(state);
    const nextState = discardTileAndDeclareWin(state, 'human', discardId);

    expect(nextState.status).toBe('finished');
    expect(nextState.result?.winnerId).toBe('human');
    expect(nextState.result?.winType).toBe('standard');
    expect(nextState.result?.arrangement).toBeTruthy();
    expect(nextState.result?.finalDiscardTile.id).toBe(discardId);
  });

  it('rejects seven pairs in the active standard mode', () => {
    const discard = tile('yellow', 13, 1, 'discard-seven-pairs');
    const state = createWinState([...createSevenPairsFourteen(), discard]);

    expect(() => discardTileAndDeclareWin(state, 'human', lastHumanTileId(state))).toThrow(InvalidGameActionError);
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
    const discardId = lastHumanTileId(state);
    const invalidDiscardId = lastHumanTileId(invalidHand);

    expect(() => discardTileAndDeclareWin(state, 'opponent-left', discardId)).toThrow(InvalidGameActionError);
    expect(() => discardTileAndDeclareWin(wrongPhase, 'human', discardId)).toThrow(InvalidGameActionError);
    expect(() => discardTileAndDeclareWin(state, 'human', 'missing-tile')).toThrow();
    expect(() => discardTileAndDeclareWin(invalidHand, 'human', invalidDiscardId)).toThrow(InvalidGameActionError);
  });

  it('does not mutate input state on failure and blocks actions after a win', () => {
    const discard = tile('yellow', 13, 1, 'discard-final');
    const invalidHand = createWinState([...createWinningFourteen().slice(0, 13), tile('yellow', 12), discard]);
    const originalIds = invalidHand.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id);

    expect(() => discardTileAndDeclareWin(invalidHand, 'human', lastHumanTileId(invalidHand))).toThrow(InvalidGameActionError);
    expect(invalidHand.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id)).toEqual(originalIds);

    const winningState = createWinState([...createWinningFourteen(), discard]);
    const wonState = discardTileAndDeclareWin(winningState, 'human', lastHumanTileId(winningState));
    expect(() => drawTileFromPile(wonState, 'human')).toThrow(InvalidGameActionError);
    expect(() => discardTile(wonState, 'human', wonState.players[0].hand[0].id)).toThrow(InvalidGameActionError);
  });
});
