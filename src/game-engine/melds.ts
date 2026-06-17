import {
  TILE_COLORS,
  type GroupMeld,
  type JokerAssignment,
  type Meld,
  type OkeyTile,
  type RunMeld,
  type Tile,
  type TileColor,
  type TileNumber,
} from '@/types/game';
import { getEffectiveTileIdentity, isOkeyTile, resolveTileAs } from './tile-identity';

const TILE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const;

export function isValidGroup(tiles: readonly Tile[], okeyTile: OkeyTile): boolean {
  return findGroupAssignments(tiles, okeyTile) !== null;
}

export function findGroupAssignments(tiles: readonly Tile[], okeyTile: OkeyTile): GroupMeld | null {
  if (tiles.length < 3 || tiles.length > 4 || hasDuplicateTileIds(tiles)) {
    return null;
  }

  const fixedTiles = tiles
    .map((tile) => ({ tile, identity: getEffectiveTileIdentity(tile, okeyTile) }))
    .filter((entry) => entry.identity.kind === 'natural');
  const okeyTiles = tiles.filter((tile) => isOkeyTile(tile, okeyTile));

  for (const number of TILE_NUMBERS) {
    if (fixedTiles.some((entry) => entry.identity.kind === 'natural' && entry.identity.number !== number)) {
      continue;
    }

    const usedColors = new Set<TileColor>();
    let hasDuplicateColor = false;

    for (const entry of fixedTiles) {
      if (entry.identity.kind !== 'natural') {
        continue;
      }

      if (usedColors.has(entry.identity.color)) {
        hasDuplicateColor = true;
        break;
      }

      usedColors.add(entry.identity.color);
    }

    if (hasDuplicateColor) {
      continue;
    }

    const missingColors = TILE_COLORS.filter((color) => !usedColors.has(color));

    if (missingColors.length < okeyTiles.length) {
      continue;
    }

    const assignedOkeys = okeyTiles.map((tile, index) => ({
      tile,
      color: missingColors[index],
      number,
    }));
    const resolvedTiles = tiles.map((tile) => {
      const okeyAssignment = assignedOkeys.find((assignment) => assignment.tile.id === tile.id);

      if (okeyAssignment) {
        return resolveTileAs(tile, okeyAssignment.color, okeyAssignment.number, okeyTile);
      }

      const identity = getEffectiveTileIdentity(tile, okeyTile);

      if (identity.kind !== 'natural') {
        throw new Error('Unresolved Okey tile in group assignment.');
      }

      return resolveTileAs(tile, identity.color, identity.number, okeyTile);
    });

    return {
      type: 'group',
      tiles: [...tiles],
      resolvedTiles,
      jokerAssignments: createJokerAssignments(resolvedTiles),
      number,
    };
  }

  return null;
}

export function isValidRun(tiles: readonly Tile[], okeyTile: OkeyTile): boolean {
  return findRunAssignments(tiles, okeyTile) !== null;
}

export function findRunAssignments(tiles: readonly Tile[], okeyTile: OkeyTile): RunMeld | null {
  if (tiles.length < 3 || tiles.length > 13 || hasDuplicateTileIds(tiles)) {
    return null;
  }

  for (const color of TILE_COLORS) {
    for (const numbers of createRunNumberCandidates(tiles.length)) {
      const assignment = tryResolveRun(tiles, okeyTile, color, numbers);

      if (assignment) {
        return assignment;
      }
    }
  }

  return null;
}

export function findMeldAssignments(tiles: readonly Tile[], okeyTile: OkeyTile): readonly Meld[] {
  return [findGroupAssignments(tiles, okeyTile), findRunAssignments(tiles, okeyTile)].filter((meld): meld is Meld =>
    Boolean(meld),
  );
}

export function createRunNumberCandidates(length: number): readonly (readonly TileNumber[])[] {
  const candidates: TileNumber[][] = [];

  for (let start = 1; start + length - 1 <= 13; start += 1) {
    candidates.push(Array.from({ length }, (_, index) => (start + index) as TileNumber));
  }

  if (length >= 3) {
    const wrappedStart = 15 - length;

    if (wrappedStart >= 1 && wrappedStart <= 12) {
      candidates.push([
        ...Array.from({ length: length - 1 }, (_, index) => (wrappedStart + index) as TileNumber),
        1,
      ]);
    }
  }

  return candidates;
}

function tryResolveRun(
  tiles: readonly Tile[],
  okeyTile: OkeyTile,
  color: TileColor,
  numbers: readonly TileNumber[],
): RunMeld | null {
  const usedPositions = new Set<number>();
  const resolved: Array<{ tile: Tile; color: TileColor; number: TileNumber }> = [];
  const okeyTiles: Tile[] = [];

  for (const tile of tiles) {
    const identity = getEffectiveTileIdentity(tile, okeyTile);

    if (identity.kind === 'okey') {
      okeyTiles.push(tile);
      continue;
    }

    if (identity.color !== color) {
      return null;
    }

    const position = numbers.findIndex((number, index) => number === identity.number && !usedPositions.has(index));

    if (position === -1) {
      return null;
    }

    usedPositions.add(position);
    resolved.push({ tile, color, number: identity.number });
  }

  const missingPositions = numbers
    .map((number, index) => ({ number, index }))
    .filter(({ index }) => !usedPositions.has(index));

  if (missingPositions.length !== okeyTiles.length) {
    return null;
  }

  for (const [index, tile] of okeyTiles.entries()) {
    resolved.push({ tile, color, number: missingPositions[index].number });
  }

  const resolvedTiles = tiles.map((tile) => {
    const assignment = resolved.find((entry) => entry.tile.id === tile.id);

    if (!assignment) {
      throw new Error('Unresolved tile in run assignment.');
    }

    return resolveTileAs(tile, assignment.color, assignment.number, okeyTile);
  });

  return {
    type: 'run',
    tiles: [...tiles],
    resolvedTiles,
    jokerAssignments: createJokerAssignments(resolvedTiles),
    color,
    numbers,
  };
}

export function createJokerAssignments(resolvedTiles: readonly { tile: Tile; color: TileColor; number: TileNumber; isOkeyAssignment: boolean }[]): readonly JokerAssignment[] {
  return resolvedTiles
    .filter((tile) => tile.isOkeyAssignment)
    .map((tile) => ({
      tileId: tile.tile.id,
      represents: {
        color: tile.color,
        number: tile.number,
      },
    }));
}

function hasDuplicateTileIds(tiles: readonly Tile[]): boolean {
  return new Set(tiles.map((tile) => tile.id)).size !== tiles.length;
}
