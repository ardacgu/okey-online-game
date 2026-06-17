import { describe, expect, it } from 'vitest';
import { InvalidTileError, calculateOkeyTile } from '@/game-engine';
import type { Tile } from '@/types/game';

describe('calculateOkeyTile', () => {
  it('calculates the next tile with the same color', () => {
    expect(
      calculateOkeyTile({ id: 'red-5-1', kind: 'number', color: 'red', number: 5, copy: 1 }),
    ).toEqual({ color: 'red', number: 6 });
  });

  it('wraps from 13 back to 1', () => {
    expect(
      calculateOkeyTile({ id: 'black-13-1', kind: 'number', color: 'black', number: 13, copy: 1 }),
    ).toEqual({ color: 'black', number: 1 });
  });

  it('rejects the false joker as indicator tile', () => {
    expect(() => calculateOkeyTile({ id: 'false-joker-1', kind: 'false-joker', copy: 1 })).toThrow(InvalidTileError);
  });

  it('rejects invalid indicator tile numbers with a domain error', () => {
    const invalidTile = { id: 'red-99-1', kind: 'number', color: 'red', number: 99, copy: 1 } as unknown as Tile;

    expect(() => calculateOkeyTile(invalidTile)).toThrow(InvalidTileError);
  });
});
