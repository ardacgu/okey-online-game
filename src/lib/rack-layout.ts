import type { RackGroup, Tile } from '@/types/game';

export type RackRow = 0 | 1;

export type RackPosition = Readonly<{
  row: RackRow;
  index: number;
}>;

export type RackLayout = Readonly<{
  rows: readonly [readonly string[], readonly string[]];
  groupBoundaries?: readonly [readonly number[], readonly number[]];
}>;

export type DragSource = Readonly<{
  tileId: string;
  position: RackPosition;
}>;

export type DropTarget = Readonly<{
  row: RackRow;
  index: number;
}>;

export function createRackLayout(tiles: readonly Tile[], previousLayout?: RackLayout): RackLayout {
  const tileIds = tiles.map((tile) => tile.id);

  if (previousLayout && validateRackLayout(previousLayout, tileIds)) {
    return previousLayout;
  }

  const splitIndex = Math.ceil(tileIds.length / 2);

  return {
    rows: [tileIds.slice(0, splitIndex), tileIds.slice(splitIndex)],
    groupBoundaries: [[], []],
  };
}

export function validateRackLayout(layout: RackLayout, tileIds: readonly string[]): boolean {
  const expected = [...tileIds].sort();
  const actual = layout.rows.flat().sort();

  return expected.length === actual.length && expected.every((tileId, index) => tileId === actual[index]);
}

export function moveTileInRack(layout: RackLayout, tileId: string, target: DropTarget): RackLayout {
  const rows = layout.rows.map((row) => [...row]) as [string[], string[]];
  const sourceRow = rows.findIndex((row) => row.includes(tileId)) as RackRow | -1;

  if (sourceRow === -1) {
    return layout;
  }

  const sourceIndex = rows[sourceRow].indexOf(tileId);
  rows[sourceRow].splice(sourceIndex, 1);
  const targetRow = rows[target.row];
  const safeIndex = Math.max(0, Math.min(target.index, targetRow.length));
  targetRow.splice(safeIndex, 0, tileId);

  return { rows, groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows) };
}

export function insertTileIntoRack(layout: RackLayout, tileId: string, target: DropTarget): RackLayout {
  return moveTileInRack(
    layout.rows.flat().includes(tileId) ? layout : appendTileToRack(layout, tileId, target.row),
    tileId,
    target,
  );
}

export function appendTileToRack(layout: RackLayout, tileId: string, row: RackRow = 1): RackLayout {
  if (layout.rows.flat().includes(tileId)) {
    return layout;
  }

  const rows = layout.rows.map((items) => [...items]) as [string[], string[]];
  rows[row].push(tileId);

  return { rows };
}

export function removeTileFromRack(layout: RackLayout, tileId: string): RackLayout {
  return {
    rows: [
      layout.rows[0].filter((candidate) => candidate !== tileId),
      layout.rows[1].filter((candidate) => candidate !== tileId),
    ],
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, [
      layout.rows[0].filter((candidate) => candidate !== tileId),
      layout.rows[1].filter((candidate) => candidate !== tileId),
    ]),
  };
}

export function sortRackLayoutByTiles(tiles: readonly Tile[]): RackLayout {
  return createRackLayout(tiles);
}

export function getRackTiles(layout: RackLayout, tiles: readonly Tile[]): readonly [readonly Tile[], readonly Tile[]] {
  const tileById = new Map(tiles.map((tile) => [tile.id, tile]));

  return [
    layout.rows[0].map((tileId) => tileById.get(tileId)).filter((tile): tile is Tile => Boolean(tile)),
    layout.rows[1].map((tileId) => tileById.get(tileId)).filter((tile): tile is Tile => Boolean(tile)),
  ];
}

export function toggleRackGroupBoundary(layout: RackLayout, row: RackRow, boundaryIndex: number): RackLayout {
  const rows = layout.rows.map((items) => [...items]) as [string[], string[]];
  const current = normalizeGroupBoundaries(layout.groupBoundaries, rows);
  const safeBoundary = Math.max(1, Math.min(boundaryIndex, rows[row].length - 1));

  if (rows[row].length < 2) {
    return layout;
  }

  const nextRowBoundaries = current[row].includes(safeBoundary)
    ? current[row].filter((candidate) => candidate !== safeBoundary)
    : [...current[row], safeBoundary].sort((left, right) => left - right);

  return {
    rows,
    groupBoundaries: row === 0 ? [nextRowBoundaries, current[1]] : [current[0], nextRowBoundaries],
  };
}

export function getRackGroups(layout: RackLayout): readonly RackGroup[] {
  const boundaries = normalizeGroupBoundaries(layout.groupBoundaries, layout.rows);

  return layout.rows.flatMap((row, rowIndex) => {
    const groups: RackGroup[] = [];
    const cuts = [...boundaries[rowIndex as RackRow], row.length];
    let start = 0;

    cuts.forEach((cut, groupIndex) => {
      const tileIds = row.slice(start, cut);

      if (tileIds.length > 0) {
        groups.push({
          row: rowIndex as RackRow,
          index: groupIndex,
          tileIds,
        });
      }

      start = cut;
    });

    return groups;
  });
}

export function normalizeRackLayout(layout: RackLayout): RackLayout {
  const rows = layout.rows.map((items) => [...items]) as [string[], string[]];

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

function normalizeGroupBoundaries(
  boundaries: RackLayout['groupBoundaries'] | undefined,
  rows: readonly [readonly string[], readonly string[]],
): readonly [readonly number[], readonly number[]] {
  return [0, 1].map((rowIndex) => {
    const row = rows[rowIndex as RackRow];
    const rowBoundaries = boundaries?.[rowIndex as RackRow] ?? [];

    return [...new Set(rowBoundaries)]
      .filter((boundary) => Number.isInteger(boundary) && boundary > 0 && boundary < row.length)
      .sort((left, right) => left - right);
  }) as unknown as [readonly number[], readonly number[]];
}
