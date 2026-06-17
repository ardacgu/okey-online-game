import { describe, expect, it } from 'vitest';
import { createTileSet } from '@/game-engine';
import { TILE_COLORS, type TileNumber } from '@/types/game';

const tileNumbers = Array.from({ length: 13 }, (_, index) => (index + 1) as TileNumber);

describe('createTileSet', () => {
  it('creates exactly 106 tiles', () => {
    expect(createTileSet()).toHaveLength(106);
  });

  it('contains the four Okey colors', () => {
    const colors = new Set(createTileSet().filter((tile) => tile.kind === 'number').map((tile) => tile.color));

    expect(colors).toEqual(new Set(TILE_COLORS));
  });

  it('uses only numbers from 1 to 13', () => {
    const numbers = new Set(createTileSet().filter((tile) => tile.kind === 'number').map((tile) => tile.number));

    expect(numbers).toEqual(new Set(tileNumbers));
  });

  it('contains every normal color-number tile exactly twice', () => {
    const counts = new Map<string, number>();

    for (const tile of createTileSet()) {
      if (tile.kind === 'number') {
        const key = tile.color + '-' + tile.number;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    for (const color of TILE_COLORS) {
      for (const number of tileNumbers) {
        expect(counts.get(color + '-' + number)).toBe(2);
      }
    }
  });

  it('contains exactly two false jokers', () => {
    const falseJokers = createTileSet().filter((tile) => tile.kind === 'false-joker');

    expect(falseJokers).toHaveLength(2);
  });

  it('creates unique IDs for every physical tile', () => {
    const tiles = createTileSet();
    const ids = new Set(tiles.map((tile) => tile.id));

    expect(ids.size).toBe(tiles.length);
  });

  it('returns independent new tile set arrays on every call', () => {
    const firstTileSet = createTileSet();
    const secondTileSet = createTileSet();

    firstTileSet.pop();

    expect(firstTileSet).toHaveLength(105);
    expect(secondTileSet).toHaveLength(106);
    expect(firstTileSet).not.toBe(secondTileSet);
    expect(firstTileSet[0]).not.toBe(secondTileSet[0]);
  });
});
