import { describe, expect, it } from 'vitest';
import {
  appendTileToRack,
  createRackLayout,
  getRackTiles,
  moveTileInRack,
  removeTileFromRack,
  validateRackLayout,
} from '@/lib/rack-layout';
import type { Tile } from '@/types/game';

function tile(id: string): Tile {
  return { id, kind: 'number', color: 'red', number: 1, copy: 1 };
}

const tiles = Array.from({ length: 6 }, (_, index) => tile('tile-' + index));

describe('rack layout', () => {
  it('splits tiles across two rows', () => {
    const layout = createRackLayout(tiles);

    expect(layout.rows[0]).toHaveLength(3);
    expect(layout.rows[1]).toHaveLength(3);
  });

  it('keeps a valid previous layout', () => {
    const previous = { rows: [['tile-2', 'tile-1'], ['tile-0', 'tile-3', 'tile-4', 'tile-5']] } as const;

    expect(createRackLayout(tiles, previous)).toBe(previous);
  });

  it('rejects a previous layout with missing tiles', () => {
    const previous = { rows: [['tile-2'], ['tile-0']] } as const;

    expect(createRackLayout(tiles, previous)).not.toEqual(previous);
  });

  it('moves a tile within a row', () => {
    const layout = createRackLayout(tiles);
    const moved = moveTileInRack(layout, 'tile-0', { row: 0, index: 2 });

    expect(moved.rows[0]).toEqual(['tile-1', 'tile-2', 'tile-0']);
  });

  it('moves a tile across rows', () => {
    const layout = createRackLayout(tiles);
    const moved = moveTileInRack(layout, 'tile-0', { row: 1, index: 1 });

    expect(moved.rows[0]).toEqual(['tile-1', 'tile-2']);
    expect(moved.rows[1]).toEqual(['tile-3', 'tile-0', 'tile-4', 'tile-5']);
  });

  it('appends a newly drawn tile', () => {
    const layout = createRackLayout(tiles);
    const next = appendTileToRack(layout, 'new-tile');

    expect(next.rows[1]).toContain('new-tile');
  });

  it('removes discarded tiles from both rows', () => {
    const layout = createRackLayout(tiles);
    const next = removeTileFromRack(layout, 'tile-1');

    expect(next.rows.flat()).not.toContain('tile-1');
  });

  it('validates layouts against physical tile ids', () => {
    const layout = createRackLayout(tiles);

    expect(validateRackLayout(layout, tiles.map((candidate) => candidate.id))).toBe(true);
    expect(validateRackLayout(layout, ['tile-0'])).toBe(false);
  });

  it('returns physical tiles in layout order', () => {
    const layout = { rows: [['tile-2', 'tile-1'], ['tile-0', 'tile-3', 'tile-4', 'tile-5']] } as const;
    const [firstRow] = getRackTiles(layout, tiles);

    expect(firstRow.map((candidate) => candidate.id)).toEqual(['tile-2', 'tile-1']);
  });
});
