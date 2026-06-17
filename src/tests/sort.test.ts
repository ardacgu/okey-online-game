import { describe, expect, it } from 'vitest';
import { sortTilesByColorThenNumber, sortTilesByNumberThenColor } from '@/game-engine';
import type { Tile } from '@/types/game';

const hand: readonly Tile[] = [
  { id: 'yellow-2-1', kind: 'number', color: 'yellow', number: 2, copy: 1 },
  { id: 'red-13-2', kind: 'number', color: 'red', number: 13, copy: 2 },
  { id: 'false-joker-1', kind: 'false-joker', copy: 1 },
  { id: 'blue-1-1', kind: 'number', color: 'blue', number: 1, copy: 1 },
  { id: 'red-1-1', kind: 'number', color: 'red', number: 1, copy: 1 },
  { id: 'black-1-1', kind: 'number', color: 'black', number: 1, copy: 1 },
];

describe('tile sorting', () => {
  it('sorts by color then number', () => {
    expect(sortTilesByColorThenNumber(hand).map((tile) => tile.id)).toEqual([
      'red-1-1',
      'red-13-2',
      'blue-1-1',
      'black-1-1',
      'yellow-2-1',
      'false-joker-1',
    ]);
  });

  it('sorts by number then color', () => {
    expect(sortTilesByNumberThenColor(hand).map((tile) => tile.id)).toEqual([
      'red-1-1',
      'blue-1-1',
      'black-1-1',
      'yellow-2-1',
      'red-13-2',
      'false-joker-1',
    ]);
  });

  it('does not mutate the input hand', () => {
    const originalIds = hand.map((tile) => tile.id);

    sortTilesByColorThenNumber(hand);
    sortTilesByNumberThenColor(hand);

    expect(hand.map((tile) => tile.id)).toEqual(originalIds);
  });
});
