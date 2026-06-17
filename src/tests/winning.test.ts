import { describe, expect, it } from 'vitest';
import { InvalidGameSetupError, findSevenPairsArrangement, findWinningArrangement, isSevenPairsHand, isWinningHand } from '@/game-engine';
import type { OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';

const redSixOkey: OkeyTile = { color: 'red', number: 6 };

function tile(color: TileColor, number: TileNumber, copy = 1, id = color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function falseJoker(copy = 1): Tile {
  return { id: 'false-joker-' + copy, kind: 'false-joker', copy: copy as 1 | 2 };
}

const groupHand: readonly Tile[] = [
  tile('red', 1),
  tile('blue', 1),
  tile('black', 1),
  tile('red', 2),
  tile('blue', 2),
  tile('black', 2),
  tile('red', 3),
  tile('blue', 3),
  tile('black', 3),
  tile('yellow', 3),
  tile('red', 4),
  tile('blue', 4),
  tile('black', 4),
  tile('yellow', 4),
];

const runHand: readonly Tile[] = [
  tile('red', 1),
  tile('red', 2),
  tile('red', 3),
  tile('red', 4),
  tile('blue', 5),
  tile('blue', 6),
  tile('blue', 7),
  tile('black', 8),
  tile('black', 9),
  tile('black', 10),
  tile('yellow', 11),
  tile('yellow', 12),
  tile('yellow', 13),
  tile('yellow', 1),
];

const mixedHand: readonly Tile[] = [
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

describe('standard winning hands', () => {
  it('accepts hands made from groups, runs, and mixed melds', () => {
    expect(isWinningHand(groupHand, redSixOkey)).toBe(true);
    expect(isWinningHand(runHand, { color: 'red', number: 13 })).toBe(true);
    expect(isWinningHand(mixedHand, redSixOkey)).toBe(true);
  });

  it('accepts hands with one real Okey, two real Okeys, and a false joker', () => {
    const oneOkey = [
      tile('red', 6, 1),
      tile('blue', 7),
      tile('black', 7),
      tile('red', 2),
      tile('red', 3),
      tile('red', 4),
      tile('blue', 8),
      tile('blue', 9),
      tile('blue', 10),
      tile('blue', 11),
      tile('red', 9),
      tile('blue', 9, 2),
      tile('black', 9),
      tile('yellow', 9),
    ];
    const twoOkeys = [
      tile('red', 6, 1),
      tile('red', 6, 2),
      tile('blue', 7),
      tile('black', 7),
      tile('red', 2),
      tile('red', 3),
      tile('red', 4),
      tile('blue', 8),
      tile('blue', 9),
      tile('blue', 10),
      tile('red', 9),
      tile('blue', 9, 2),
      tile('black', 9),
      tile('yellow', 9),
    ];
    const withFalseJoker = [
      falseJoker(),
      tile('blue', 6),
      tile('black', 6),
      tile('red', 2),
      tile('red', 3),
      tile('red', 4),
      tile('blue', 8),
      tile('blue', 9),
      tile('blue', 10),
      tile('blue', 11),
      tile('red', 9),
      tile('blue', 9, 2),
      tile('black', 9),
      tile('yellow', 9),
    ];

    expect(isWinningHand(oneOkey, redSixOkey)).toBe(true);
    expect(isWinningHand(twoOkeys, redSixOkey)).toBe(true);
    expect(isWinningHand(withFalseJoker, redSixOkey)).toBe(true);
  });

  it('returns null for invalid 14-tile hands and throws for invalid input shape', () => {
    const invalidRest = [...mixedHand.slice(0, 13), tile('yellow', 12)];

    expect(findWinningArrangement(invalidRest, redSixOkey)).toBeNull();
    expect(() => findWinningArrangement(mixedHand.slice(0, 13), redSixOkey)).toThrow(InvalidGameSetupError);
    expect(() => findWinningArrangement([mixedHand[0], ...mixedHand.slice(0, 13)], redSixOkey)).toThrow(InvalidGameSetupError);
  });

  it('uses every physical tile once, does not mutate input, and is deterministic', () => {
    const originalIds = mixedHand.map((tile) => tile.id);
    const first = findWinningArrangement(mixedHand, redSixOkey);
    const second = findWinningArrangement(mixedHand, redSixOkey);
    const usedIds = first?.melds.flatMap((meld) => meld.tiles.map((tile) => tile.id)) ?? [];

    expect(new Set(usedIds).size).toBe(14);
    expect(usedIds).toHaveLength(14);
    expect(mixedHand.map((tile) => tile.id)).toEqual(originalIds);
    expect(first).toEqual(second);
  });
});

describe('seven pairs winning hands', () => {
  const sevenPairs = [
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
  ] satisfies readonly Tile[];

  it('accepts seven natural pairs', () => {
    const arrangement = findSevenPairsArrangement(sevenPairs, redSixOkey);

    expect(arrangement?.type).toBe('sevenPairs');
    expect(arrangement?.pairs).toHaveLength(7);
  });

  it('uses real Okey tiles as missing partners', () => {
    const withOneOkey = [...sevenPairs.slice(0, 13), tile('red', 6, 1)];
    const withTwoOkeys = [...sevenPairs.slice(0, 12), tile('red', 6, 1), tile('red', 6, 2)];

    expect(isSevenPairsHand(withOneOkey, redSixOkey)).toBe(true);
    expect(findSevenPairsArrangement(withTwoOkeys, redSixOkey)?.jokerAssignments).toHaveLength(2);
  });

  it('treats false jokers as fixed Okey value', () => {
    const withFalseJoker = [...sevenPairs.slice(0, 12), falseJoker(), tile('red', 6, 1)];

    expect(isSevenPairsHand(withFalseJoker, redSixOkey)).toBe(true);
  });

  it('rejects different colors, reused stones, and only six pairs', () => {
    const wrongColorPair = [...sevenPairs.slice(0, 12), tile('red', 10), tile('blue', 10)];

    expect(findSevenPairsArrangement(wrongColorPair, redSixOkey)).toBeNull();
    expect(() => findSevenPairsArrangement([sevenPairs[0], ...sevenPairs.slice(0, 13)], redSixOkey)).toThrow(InvalidGameSetupError);
    expect(findSevenPairsArrangement([...sevenPairs.slice(0, 12), tile('red', 11), tile('blue', 12)], redSixOkey)).toBeNull();
  });

  it('does not mutate the input hand', () => {
    const originalIds = sevenPairs.map((tile) => tile.id);

    findSevenPairsArrangement(sevenPairs, redSixOkey);

    expect(sevenPairs.map((tile) => tile.id)).toEqual(originalIds);
  });
});
