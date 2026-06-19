import { describe, expect, it } from 'vitest';
import {
  RACK_SLOTS_PER_ROW,
  appendTileToRack,
  createRackLayout,
  getRackTileIds,
  getRackTiles,
  moveTileInRack,
  removeTileFromRack,
  syncRackLayoutWithTiles,
  validateRackLayout,
  type RackLayout,
} from '@/lib/rack-layout';
import type { Tile } from '@/types/game';

function tile(id: string): Tile {
  return { id, kind: 'number', color: 'red', number: 1, copy: 1 };
}

const tiles = Array.from({ length: 6 }, (_, index) => tile('tile-' + index));

describe('rack layout', () => {
  it('creates two rows with fourteen logical slots each', () => {
    const layout = createRackLayout(tiles);

    expect(layout.rows[0]).toHaveLength(RACK_SLOTS_PER_ROW);
    expect(layout.rows[1]).toHaveLength(RACK_SLOTS_PER_ROW);
    expect(layout.rows.flat()).toHaveLength(28);
    expect(getRackTileIds(layout)).toHaveLength(tiles.length);
  });

  it('keeps existing tile ids in their slots while preserving gaps', () => {
    const previous = layoutFromRows(['tile-2', null, 'tile-1'], [null, 'tile-0', 'tile-3', 'tile-4', 'tile-5']);
    const synced = createRackLayout(tiles, previous);

    expect(synced.rows[0][0]).toBe('tile-2');
    expect(synced.rows[0][1]).toBeNull();
    expect(synced.rows[0][2]).toBe('tile-1');
    expect(synced.rows[1][0]).toBeNull();
    expect(synced.rows[1][1]).toBe('tile-0');
  });

  it('adds missing tile ids without collapsing existing gaps', () => {
    const previous = layoutFromRows(['tile-2', null, 'tile-1'], [null, 'tile-0']);
    const synced = createRackLayout(tiles, previous);

    expect(synced.rows[0][0]).toBe('tile-2');
    expect(synced.rows[0][1]).toBeNull();
    expect(synced.rows[0][2]).toBe('tile-1');
    expect(getRackTileIds(synced).sort()).toEqual(tiles.map((candidate) => candidate.id).sort());
  });

  it('moves a tile into an empty slot within a row', () => {
    const layout = createRackLayout(tiles);
    const moved = moveTileInRack(layout, 'tile-0', { row: 0, index: 8 });

    expect(moved.rows[0][0]).toBeNull();
    expect(moved.rows[0][8]).toBe('tile-0');
    expect(getRackTileIds(moved)).toHaveLength(tiles.length);
  });

  it('moves a tile across rows into an empty slot', () => {
    const layout = createRackLayout(tiles);
    const moved = moveTileInRack(layout, 'tile-0', { row: 1, index: 8 });

    expect(moved.rows[0][0]).toBeNull();
    expect(moved.rows[1][8]).toBe('tile-0');
    expect(getRackTileIds(moved)).toHaveLength(tiles.length);
  });

  it('preserves manual gaps when syncing a newly drawn tile', () => {
    const layout = moveTileInRack(createRackLayout(tiles), 'tile-0', { row: 1, index: 10 });
    const next = syncRackLayoutWithTiles(layout, [...tiles.map((candidate) => candidate.id), 'new-tile']);

    expect(next.rows[0][0]).toBeNull();
    expect(next.rows[1][10]).toBe('tile-0');
    expect(getRackTileIds(next)).toContain('new-tile');
  });

  it('appends a newly drawn tile into a free slot', () => {
    const layout = createRackLayout(tiles);
    const next = appendTileToRack(layout, 'new-tile');

    expect(getRackTileIds(next)).toContain('new-tile');
    expect(getRackTileIds(next)).toHaveLength(tiles.length + 1);
  });

  it('removes discarded tiles without collapsing the remaining slots', () => {
    const layout = createRackLayout(tiles);
    const next = removeTileFromRack(layout, 'tile-1');

    expect(next.rows.flat()).not.toContain('tile-1');
    expect(next.rows[0][1]).toBeNull();
    expect(next.rows[0][2]).toBe('tile-2');
  });

  it('removes tile ids missing from the hand during sync', () => {
    const layout = layoutFromRows(['tile-0', null, 'removed-tile', 'tile-1'], ['tile-2']);
    const next = syncRackLayoutWithTiles(layout, ['tile-0', 'tile-1', 'tile-2']);

    expect(next.rows[0][2]).toBeNull();
    expect(getRackTileIds(next)).toEqual(['tile-0', 'tile-1', 'tile-2']);
  });

  it('validates layouts against physical tile ids while ignoring empty slots', () => {
    const layout = moveTileInRack(createRackLayout(tiles), 'tile-0', { row: 1, index: 8 });

    expect(validateRackLayout(layout, tiles.map((candidate) => candidate.id))).toBe(true);
    expect(validateRackLayout(layout, ['tile-0'])).toBe(false);
  });

  it('returns physical tiles and nulls in slot order', () => {
    const layout = layoutFromRows(['tile-2', null, 'tile-1'], ['tile-0', 'tile-3', 'tile-4', 'tile-5']);
    const [firstRow] = getRackTiles(layout, tiles);

    expect(firstRow.map((candidate) => candidate?.id ?? null).slice(0, 3)).toEqual(['tile-2', null, 'tile-1']);
  });

  it('keeps empty slots out of physical tile ids', () => {
    const layout = layoutFromRows(['tile-2', null, 'tile-1'], ['tile-0']);

    expect(getRackTileIds(layout)).toEqual(['tile-2', 'tile-1', 'tile-0']);
  });
});

function layoutFromRows(firstRow: readonly (string | null)[], secondRow: readonly (string | null)[]): RackLayout {
  return {
    rows: [
      Array.from({ length: RACK_SLOTS_PER_ROW }, (_, index) => firstRow[index] ?? null),
      Array.from({ length: RACK_SLOTS_PER_ROW }, (_, index) => secondRow[index] ?? null),
    ],
    groupBoundaries: [[], []],
  };
}
