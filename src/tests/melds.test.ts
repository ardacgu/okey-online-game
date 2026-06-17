import { describe, expect, it } from 'vitest';
import {
  findGroupAssignments,
  findRunAssignments,
  getEffectiveTileIdentity,
  isFalseJoker,
  isOkeyTile,
  isValidGroup,
  isValidRun,
} from '@/game-engine';
import type { OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';

const redSixOkey: OkeyTile = { color: 'red', number: 6 };
const blackOneOkey: OkeyTile = { color: 'black', number: 1 };

function tile(color: TileColor, number: TileNumber, copy = 1, id = color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function falseJoker(copy = 1): Tile {
  return { id: 'false-joker-' + copy, kind: 'false-joker', copy: copy as 1 | 2 };
}

describe('effective tile identity', () => {
  it('keeps normal non-Okey tiles as their own identity', () => {
    expect(getEffectiveTileIdentity(tile('blue', 8), redSixOkey)).toEqual({
      kind: 'natural',
      color: 'blue',
      number: 8,
    });
  });

  it('recognizes real Okey tiles as universal jokers', () => {
    const okey = tile('red', 6, 1);

    expect(isOkeyTile(okey, redSixOkey)).toBe(true);
    expect(getEffectiveTileIdentity(okey, redSixOkey)).toEqual({ kind: 'okey' });
  });

  it('treats false jokers as the fixed Okey value', () => {
    expect(isFalseJoker(falseJoker())).toBe(true);
    expect(getEffectiveTileIdentity(falseJoker(), redSixOkey)).toEqual({
      kind: 'natural',
      color: 'red',
      number: 6,
    });
  });

  it('supports the Okey transition from 13 to 1', () => {
    expect(getEffectiveTileIdentity(falseJoker(), blackOneOkey)).toEqual({
      kind: 'natural',
      color: 'black',
      number: 1,
    });
    expect(isOkeyTile(tile('black', 1), blackOneOkey)).toBe(true);
  });

  it('does not mutate the original tile', () => {
    const original = tile('yellow', 11);
    const copy = { ...original };

    getEffectiveTileIdentity(original, redSixOkey);

    expect(original).toEqual(copy);
  });
});

describe('groups', () => {
  it('accepts a valid three-tile group', () => {
    expect(isValidGroup([tile('red', 7), tile('blue', 7), tile('black', 7)], redSixOkey)).toBe(true);
  });

  it('accepts a valid four-tile group', () => {
    expect(isValidGroup([tile('red', 7), tile('blue', 7), tile('black', 7), tile('yellow', 7)], redSixOkey)).toBe(true);
  });

  it('rejects different numbers', () => {
    expect(isValidGroup([tile('red', 7), tile('blue', 8), tile('black', 7)], redSixOkey)).toBe(false);
  });

  it('rejects duplicate colors', () => {
    expect(isValidGroup([tile('red', 7, 1), tile('red', 7, 2), tile('blue', 7)], redSixOkey)).toBe(false);
  });

  it('rejects too few or too many stones', () => {
    expect(isValidGroup([tile('red', 7), tile('blue', 7)], redSixOkey)).toBe(false);
    expect(
      isValidGroup([tile('red', 7), tile('blue', 7), tile('black', 7), tile('yellow', 7), tile('red', 7, 2)], redSixOkey),
    ).toBe(false);
  });

  it('accepts a group with one real Okey assignment', () => {
    const group = findGroupAssignments([tile('red', 6, 1), tile('blue', 7), tile('black', 7)], redSixOkey);

    expect(group?.jokerAssignments).toEqual([
      {
        tileId: 'red-6-1',
        represents: { color: 'red', number: 7 },
      },
    ]);
  });

  it('accepts a group with two real Okey assignments', () => {
    const group = findGroupAssignments([tile('red', 6, 1), tile('red', 6, 2), tile('blue', 7), tile('black', 7)], redSixOkey);

    expect(group?.jokerAssignments).toHaveLength(2);
    expect(group?.resolvedTiles.map((resolved) => resolved.number)).toEqual([7, 7, 7, 7]);
  });

  it('uses false jokers only as their fixed value', () => {
    expect(isValidGroup([falseJoker(), tile('blue', 6), tile('black', 6)], redSixOkey)).toBe(true);
    expect(isValidGroup([falseJoker(), tile('blue', 7), tile('black', 7)], redSixOkey)).toBe(false);
  });
});

describe('runs', () => {
  it('accepts a valid three-tile run and a longer run', () => {
    expect(isValidRun([tile('red', 4), tile('red', 5), tile('red', 6, 2)], { color: 'blue', number: 9 })).toBe(true);
    expect(isValidRun([tile('blue', 8), tile('blue', 9), tile('blue', 10), tile('blue', 11)], redSixOkey)).toBe(true);
  });

  it('rejects different colors, gaps, and duplicate numbers', () => {
    expect(isValidRun([tile('red', 4), tile('blue', 5), tile('red', 6, 2)], { color: 'blue', number: 9 })).toBe(false);
    expect(isValidRun([tile('red', 4), tile('red', 5), tile('red', 7)], redSixOkey)).toBe(false);
    expect(isValidRun([tile('red', 4, 1), tile('red', 4, 2), tile('red', 5)], redSixOkey)).toBe(false);
  });

  it('handles 1 as low or high without looping beyond 1', () => {
    expect(isValidRun([tile('black', 1), tile('black', 2), tile('black', 3)], redSixOkey)).toBe(true);
    expect(isValidRun([tile('yellow', 12), tile('yellow', 13), tile('yellow', 1)], redSixOkey)).toBe(true);
    expect(isValidRun([tile('yellow', 13), tile('yellow', 1), tile('yellow', 2)], redSixOkey)).toBe(false);
    expect(isValidRun([tile('yellow', 12), tile('yellow', 13), tile('yellow', 1), tile('yellow', 2)], redSixOkey)).toBe(false);
  });

  it('assigns real Okey tiles at the beginning, middle, and end', () => {
    expect(findRunAssignments([tile('red', 6, 1), tile('blue', 8), tile('blue', 9)], redSixOkey)?.jokerAssignments).toEqual([
      { tileId: 'red-6-1', represents: { color: 'blue', number: 7 } },
    ]);
    expect(findRunAssignments([tile('blue', 8), tile('red', 6, 1), tile('blue', 10)], redSixOkey)?.jokerAssignments).toEqual([
      { tileId: 'red-6-1', represents: { color: 'blue', number: 9 } },
    ]);
    expect(isValidRun([tile('blue', 8), tile('blue', 9), tile('red', 6, 1)], redSixOkey)).toBe(true);
  });

  it('assigns two real Okey tiles in a run', () => {
    const run = findRunAssignments([tile('blue', 8), tile('red', 6, 1), tile('red', 6, 2), tile('blue', 11)], redSixOkey);

    expect(run?.jokerAssignments).toEqual([
      { tileId: 'red-6-1', represents: { color: 'blue', number: 9 } },
      { tileId: 'red-6-2', represents: { color: 'blue', number: 10 } },
    ]);
  });

  it('uses false jokers only as their fixed value in runs', () => {
    expect(isValidRun([tile('red', 4), tile('red', 5), falseJoker()], redSixOkey)).toBe(true);
    expect(isValidRun([tile('blue', 4), tile('blue', 5), falseJoker()], redSixOkey)).toBe(false);
  });
});
