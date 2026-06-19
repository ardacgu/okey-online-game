import type { RackGroup, Tile } from '@/types/game';

export type RackRow = 0 | 1;
export type RackSlot = string | null;

export const RACK_ROWS = 2;
export const RACK_SLOTS_PER_ROW = 14;

export type RackPosition = Readonly<{
  row: RackRow;
  index: number;
}>;

export type RackLayout = Readonly<{
  rows: readonly [readonly RackSlot[], readonly RackSlot[]];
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

  if (previousLayout) {
    return syncRackLayoutWithTiles(previousLayout, tileIds);
  }

  const splitIndex = Math.ceil(tileIds.length / 2);

  return {
    rows: [createRackRow(tileIds.slice(0, splitIndex)), createRackRow(tileIds.slice(splitIndex))],
    groupBoundaries: [[], []],
  };
}

export function syncRackLayoutWithTiles(layout: RackLayout, tileIds: readonly string[]): RackLayout {
  const validTileIds = new Set(tileIds);
  const seenTileIds = new Set<string>();
  const rows = normalizeRackRows(layout.rows).map((row) =>
    row.map((tileId) => {
      if (!tileId || !validTileIds.has(tileId) || seenTileIds.has(tileId)) {
        return null;
      }

      seenTileIds.add(tileId);
      return tileId;
    }),
  ) as [RackSlot[], RackSlot[]];

  tileIds
    .filter((tileId) => !seenTileIds.has(tileId))
    .forEach((tileId) => placeNewTile(rows, tileId));

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

export function validateRackLayout(layout: RackLayout, tileIds: readonly string[]): boolean {
  const expected = [...tileIds].sort();
  const actual = getRackTileIds(layout).sort();

  return expected.length === actual.length && expected.every((tileId, index) => tileId === actual[index]);
}

export function moveTileInRack(layout: RackLayout, tileId: string, target: DropTarget): RackLayout {
  const rows = normalizeRackRows(layout.rows);
  const sourceRow = rows.findIndex((row) => row.includes(tileId)) as RackRow | -1;

  if (sourceRow === -1) {
    return layout;
  }

  const sourceIndex = rows[sourceRow].indexOf(tileId);
  rows[sourceRow][sourceIndex] = null;
  placeTileAt(rows, tileId, target);

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

export function insertTileIntoRack(layout: RackLayout, tileId: string, target: DropTarget): RackLayout {
  if (getRackTileIds(layout).includes(tileId)) {
    return moveTileInRack(layout, tileId, target);
  }

  const rows = normalizeRackRows(layout.rows);
  placeTileAt(rows, tileId, target);

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

export function appendTileToRack(layout: RackLayout, tileId: string, row: RackRow = 1): RackLayout {
  if (getRackTileIds(layout).includes(tileId)) {
    return layout;
  }

  const rows = normalizeRackRows(layout.rows);
  placeNewTile(rows, tileId, row);

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

export function removeTileFromRack(layout: RackLayout, tileId: string): RackLayout {
  const rows = normalizeRackRows(layout.rows).map((row) =>
    row.map((candidate) => (candidate === tileId ? null : candidate)),
  ) as [RackSlot[], RackSlot[]];

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

export function sortRackLayoutByTiles(tiles: readonly Tile[]): RackLayout {
  return createRackLayout(tiles);
}

export function getRackTiles(layout: RackLayout, tiles: readonly Tile[]): readonly [readonly (Tile | null)[], readonly (Tile | null)[]] {
  const tileById = new Map(tiles.map((tile) => [tile.id, tile]));
  const rows = normalizeRackRows(layout.rows);

  return [
    rows[0].map((tileId) => (tileId ? tileById.get(tileId) ?? null : null)),
    rows[1].map((tileId) => (tileId ? tileById.get(tileId) ?? null : null)),
  ];
}

export function getRackTileIds(layout: RackLayout): string[] {
  return layout.rows.flat().filter((tileId): tileId is string => typeof tileId === 'string' && tileId.length > 0);
}

export function toggleRackGroupBoundary(layout: RackLayout, row: RackRow, boundaryIndex: number): RackLayout {
  const rows = normalizeRackRows(layout.rows);
  const current = normalizeGroupBoundaries(layout.groupBoundaries, rows);

  if (getOccupiedSlotIndexes(rows[row]).length < 2) {
    return layout;
  }

  const safeBoundary = Math.max(1, Math.min(boundaryIndex, RACK_SLOTS_PER_ROW - 1));
  const nextRowBoundaries = current[row].includes(safeBoundary)
    ? current[row].filter((candidate) => candidate !== safeBoundary)
    : [...current[row], safeBoundary].sort((left, right) => left - right);

  return {
    rows,
    groupBoundaries: row === 0 ? [nextRowBoundaries, current[1]] : [current[0], nextRowBoundaries],
  };
}

export function getRackGroups(layout: RackLayout): readonly RackGroup[] {
  const rows = normalizeRackRows(layout.rows);
  const boundaries = normalizeGroupBoundaries(layout.groupBoundaries, rows);

  return rows.flatMap((row, rowIndex) => {
    const groups: RackGroup[] = [];
    let currentGroup: string[] = [];

    row.forEach((slot, slotIndex) => {
      if (slot) {
        currentGroup.push(slot);
      }

      const shouldCloseGroup =
        currentGroup.length > 0 &&
        (!slot || slotIndex === row.length - 1 || !row[slotIndex + 1] || boundaries[rowIndex as RackRow].includes(slotIndex + 1));

      if (shouldCloseGroup) {
        groups.push({
          row: rowIndex as RackRow,
          index: groups.length,
          tileIds: currentGroup,
        });
        currentGroup = [];
      }
    });

    return groups;
  });
}

export function normalizeRackLayout(layout: RackLayout): RackLayout {
  const rows = normalizeRackRows(layout.rows);

  return {
    rows,
    groupBoundaries: normalizeGroupBoundaries(layout.groupBoundaries, rows),
  };
}

function placeTileAt(rows: [RackSlot[], RackSlot[]], tileId: string, target: DropTarget): void {
  const targetRow = rows[target.row];
  const targetIndex = clampSlotIndex(target.index);

  if (targetRow[targetIndex] === null) {
    targetRow[targetIndex] = tileId;
    return;
  }

  const emptyRightIndex = targetRow.findIndex((slot, index) => index > targetIndex && slot === null);

  if (emptyRightIndex !== -1) {
    for (let index = emptyRightIndex; index > targetIndex; index -= 1) {
      targetRow[index] = targetRow[index - 1];
    }

    targetRow[targetIndex] = tileId;
    return;
  }

  const emptyLeftIndex = findEmptySlotBefore(targetRow, targetIndex);

  if (emptyLeftIndex !== -1) {
    for (let index = emptyLeftIndex; index < targetIndex; index += 1) {
      targetRow[index] = targetRow[index + 1];
    }

    targetRow[targetIndex] = tileId;
    return;
  }

  placeNewTile(rows, tileId);
}

function placeNewTile(rows: [RackSlot[], RackSlot[]], tileId: string, preferredRow?: RackRow): void {
  if (preferredRow !== undefined) {
    const preferredRows: RackRow[] = [preferredRow, preferredRow === 0 ? 1 : 0];

    for (const row of preferredRows) {
      const freeIndex = rows[row].findIndex((slot) => slot === null);

      if (freeIndex !== -1) {
        rows[row][freeIndex] = tileId;
        return;
      }
    }

    return;
  }

  const positions = createRackPositions();
  const lastOccupied = findLastOccupiedPosition(rows);
  const startIndex = lastOccupied ? positions.findIndex((position) => position.row === lastOccupied.row && position.index === lastOccupied.index) + 1 : 0;
  const freeAfterLast = positions.slice(startIndex).find((position) => rows[position.row][position.index] === null);

  if (freeAfterLast) {
    rows[freeAfterLast.row][freeAfterLast.index] = tileId;
    return;
  }

  const firstFree = positions.find((position) => rows[position.row][position.index] === null);

  if (firstFree) {
    rows[firstFree.row][firstFree.index] = tileId;
  }
}

function normalizeGroupBoundaries(
  boundaries: RackLayout['groupBoundaries'] | undefined,
  rows: readonly [readonly RackSlot[], readonly RackSlot[]],
): readonly [readonly number[], readonly number[]] {
  return [0, 1].map((rowIndex) => {
    const row = rows[rowIndex as RackRow];
    const rowBoundaries = boundaries?.[rowIndex as RackRow] ?? [];

    return [...new Set(rowBoundaries)]
      .filter((boundary) => Number.isInteger(boundary) && boundary > 0 && boundary < row.length)
      .sort((left, right) => left - right);
  }) as unknown as [readonly number[], readonly number[]];
}

function normalizeRackRows(rows: RackLayout['rows']): [RackSlot[], RackSlot[]] {
  return [0, 1].map((rowIndex) => createRackRow(rows[rowIndex as RackRow])) as [RackSlot[], RackSlot[]];
}

function createRackRow(values: readonly RackSlot[]): RackSlot[] {
  return Array.from({ length: RACK_SLOTS_PER_ROW }, (_, index) => values[index] ?? null);
}

function clampSlotIndex(index: number): number {
  return Math.max(0, Math.min(Math.round(index), RACK_SLOTS_PER_ROW - 1));
}

function findEmptySlotBefore(row: readonly RackSlot[], beforeIndex: number): number {
  for (let index = beforeIndex - 1; index >= 0; index -= 1) {
    if (row[index] === null) {
      return index;
    }
  }

  return -1;
}

function findLastOccupiedPosition(rows: readonly [readonly RackSlot[], readonly RackSlot[]]): RackPosition | null {
  for (let row = RACK_ROWS - 1; row >= 0; row -= 1) {
    for (let index = RACK_SLOTS_PER_ROW - 1; index >= 0; index -= 1) {
      if (rows[row as RackRow][index]) {
        return { row: row as RackRow, index };
      }
    }
  }

  return null;
}

function createRackPositions(): RackPosition[] {
  return [0, 1].flatMap((row) =>
    Array.from({ length: RACK_SLOTS_PER_ROW }, (_, index) => ({
      row: row as RackRow,
      index,
    })),
  );
}

function getOccupiedSlotIndexes(row: readonly RackSlot[]): number[] {
  return row.flatMap((slot, index) => (slot ? [index] : []));
}
