import { describe, expect, it } from 'vitest';
import {
  InvalidVisibleWinningArrangementError,
  createInitialGameState,
  createTileSet,
  discardTileAndDeclareVisibleWin,
  validateVisibleWinningArrangement,
} from '@/game-engine';
import type { GameState, IndicatorTile, OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';
import type { RackLayout } from '@/lib/rack-layout';
import { createRackLayout } from '@/lib/rack-layout';

const redSixOkey: OkeyTile = { color: 'red', number: 6 };

function tile(color: TileColor, number: TileNumber, copy = 1, id = color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function falseJoker(copy = 1): Tile {
  return { id: 'false-joker-' + copy, kind: 'false-joker', copy: copy as 1 | 2 };
}

const winningHand = [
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
  tile('blue', 9, 2),
  tile('black', 9),
  tile('yellow', 9),
] satisfies readonly Tile[];

function winningLayout(hand: readonly Tile[] = winningHand): RackLayout {
  return {
    rows: [hand.slice(0, 10).map((candidate) => candidate.id), hand.slice(10).map((candidate) => candidate.id)],
    groupBoundaries: [[3, 6], []],
  };
}

describe('visible winning arrangement validation', () => {
  it('accepts a visibly grouped standard winning hand', () => {
    const validation = validateVisibleWinningArrangement(winningHand, winningLayout(), redSixOkey);

    expect(validation.isValid).toBe(true);
    expect(validation.arrangement?.type).toBe('standard');
    expect(validation.arrangement?.melds).toHaveLength(4);
  });

  it('does not auto-correct the same tiles when the visible grouping is invalid', () => {
    const validation = validateVisibleWinningArrangement(winningHand, createRackLayout(winningHand), redSixOkey);

    expect(validation.isValid).toBe(false);
    expect(validation.invalidGroups.length).toBeGreaterThan(0);
  });

  it('marks groups with fewer than three tiles', () => {
    const layout: RackLayout = {
      rows: [[winningHand[0].id, winningHand[1].id, ...winningHand.slice(2, 14).map((candidate) => candidate.id)], []],
      groupBoundaries: [[2], []],
    };
    const validation = validateVisibleWinningArrangement(winningHand, layout, redSixOkey);

    expect(validation.invalidGroups[0].reason).toBe('tooFewTiles');
  });

  it('accepts the visible run 12-13-1', () => {
    const tail = [winningHand[0], winningHand[1], winningHand[2], ...winningHand.slice(6, 14)];
    const hand = [
      tile('yellow', 12),
      tile('yellow', 13),
      tile('yellow', 1),
      ...tail,
    ];
    const layout: RackLayout = {
      rows: [hand.slice(0, 3).map((candidate) => candidate.id), hand.slice(3).map((candidate) => candidate.id)],
      groupBoundaries: [[], [3, 7]],
    };
    const validation = validateVisibleWinningArrangement(hand, layout, redSixOkey);

    expect(validation.isValid).toBe(true);
  });

  it('rejects the visible run 12-13-1-2', () => {
    const run = [tile('yellow', 12), tile('yellow', 13), tile('yellow', 1), tile('yellow', 2)];
    const tail = [winningHand[0], winningHand[1], winningHand[2], ...winningHand.slice(3, 6), ...winningHand.slice(10, 14)];
    const hand = [...run, ...tail];
    const layout: RackLayout = {
      rows: [run.map((candidate) => candidate.id), hand.slice(4).map((candidate) => candidate.id)],
      groupBoundaries: [[], [3, 6]],
    };
    const validation = validateVisibleWinningArrangement(hand, layout, redSixOkey);

    expect(validation.isValid).toBe(false);
    expect(validation.invalidGroups[0].group.tileIds).toEqual(run.map((candidate) => candidate.id));
  });

  it('uses real jokers as replacements but keeps false jokers fixed', () => {
    const hand = [
      tile('red', 6, 1),
      tile('blue', 7),
      tile('black', 7),
      falseJoker(),
      tile('blue', 6),
      tile('black', 6),
      tile('blue', 8),
      tile('blue', 9),
      tile('blue', 10),
      tile('blue', 11),
      tile('red', 9),
      tile('blue', 9, 2),
      tile('black', 9),
      tile('yellow', 9),
    ];
    const layout: RackLayout = {
      rows: [hand.slice(0, 6).map((candidate) => candidate.id), hand.slice(6).map((candidate) => candidate.id)],
      groupBoundaries: [[3], [4]],
    };
    const validation = validateVisibleWinningArrangement(hand, layout, redSixOkey);

    expect(validation.isValid).toBe(true);
    expect(validation.arrangement?.jokerAssignments.some((assignment) => assignment.tileId === 'red-6-1')).toBe(true);
  });

  it('rejects duplicate physical tile ids', () => {
    const layout = winningLayout();
    const duplicated: RackLayout = {
      rows: [[layout.rows[0][0], ...layout.rows[0].slice(0, -1)], layout.rows[1]],
      groupBoundaries: layout.groupBoundaries,
    };

    expect(validateVisibleWinningArrangement(winningHand, duplicated, redSixOkey).invalidGroups[0].reason).toBe('duplicateTile');
  });

  it('does not mutate inputs', () => {
    const layout = winningLayout();
    const originalRows = layout.rows.map((row) => [...row]);

    validateVisibleWinningArrangement(winningHand, layout, redSixOkey);

    expect(layout.rows.map((row) => [...row])).toEqual(originalRows);
  });
});

describe('discardTileAndDeclareVisibleWin', () => {
  it('finishes the match for a valid visible win', () => {
    const discard = tile('yellow', 13, 1, 'final-discard');
    const state = createWinState([...winningHand, discard]);
    const nextState = discardTileAndDeclareVisibleWin(state, 'human', lastHumanTileId(state), winningLayout());

    expect(nextState.status).toBe('finished');
    expect(nextState.result?.winnerId).toBe('human');
    expect(nextState.result?.winType).toBe('standard');
  });

  it('leaves state unchanged for an invalid visible win', () => {
    const discard = tile('yellow', 13, 1, 'final-discard');
    const state = createWinState([...winningHand, discard]);
    const originalHand = state.players.find((player) => player.id === 'human')?.hand.map((candidate) => candidate.id);

    expect(() => discardTileAndDeclareVisibleWin(state, 'human', lastHumanTileId(state), createRackLayout(winningHand))).toThrow(
      InvalidVisibleWinningArrangementError,
    );
    expect(state.status).toBe('active');
    expect(state.phase).toBe('waitingForDiscard');
    expect(state.players.find((player) => player.id === 'human')?.hand.map((candidate) => candidate.id)).toEqual(originalHand);
  });
});

function createWinState(hand: readonly Tile[]): GameState {
  const state = createInitialGameState({ random: () => 0.42 });
  const tiles = createTileSet();
  const indicatorTile = findCanonicalTile(tiles, tile('red', 5)) as IndicatorTile;
  const normalizedHand = hand.map((candidate) => findCanonicalTile(tiles, candidate));
  const assignedTileIds = new Set([indicatorTile.id, ...normalizedHand.map((candidate) => candidate.id)]);

  return {
    ...state,
    phase: 'waitingForDiscard',
    status: 'active',
    activePlayerId: 'human',
    indicatorTile,
    okeyTile: redSixOkey,
    players: state.players.map((player) => (player.id === 'human' ? { ...player, hand: normalizedHand } : { ...player, hand: [] })),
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
