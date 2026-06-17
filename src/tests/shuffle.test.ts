import { describe, expect, it } from 'vitest';
import { InvalidRandomValueError, createTileSet, shuffleTiles } from '@/game-engine';

describe('shuffleTiles', () => {
  it('shuffles deterministically with an injected random source', () => {
    const tiles = createTileSet().slice(0, 5);
    const values = [0.2, 0.8, 0.1, 0.6];
    const shuffled = shuffleTiles(tiles, () => values.shift() ?? 0);

    expect(shuffled.map((tile) => tile.id)).toEqual([
      'red-2-1',
      'red-3-1',
      'red-1-1',
      'red-2-2',
      'red-1-2',
    ]);
  });

  it('does not mutate the input array', () => {
    const tiles = createTileSet().slice(0, 8);
    const originalIds = tiles.map((tile) => tile.id);

    shuffleTiles(tiles, () => 0.4);

    expect(tiles.map((tile) => tile.id)).toEqual(originalIds);
  });

  it.each([-0.01, 1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid random value %s',
    (randomValue) => {
      expect(() => shuffleTiles(createTileSet().slice(0, 3), () => randomValue)).toThrow(InvalidRandomValueError);
    },
  );
});
