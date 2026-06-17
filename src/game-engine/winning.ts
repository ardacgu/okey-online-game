import {
  TILE_COLORS,
  type Meld,
  type OkeyTile,
  type Tile,
  type TileColor,
  type WinningArrangement,
} from '@/types/game';
import { InvalidGameSetupError } from './errors';
import { findGroupAssignments, findRunAssignments } from './melds';
import { getEffectiveTileIdentity } from './tile-identity';

const REQUIRED_WINNING_TILE_COUNT = 14;

export function isWinningHand(hand: readonly Tile[], okeyTile: OkeyTile): boolean {
  return findWinningArrangement(hand, okeyTile) !== null;
}

export function findWinningArrangement(hand: readonly Tile[], okeyTile: OkeyTile): WinningArrangement | null {
  assertValidWinningHandInput(hand);

  return findStandardArrangement(hand, okeyTile);
}

function findStandardArrangement(hand: readonly Tile[], okeyTile: OkeyTile): WinningArrangement | null {
  const memo = new Set<string>();
  const sortedHand = sortTilesForSearch(hand, okeyTile);
  const melds = searchMelds(sortedHand, okeyTile, memo);

  if (!melds) {
    return null;
  }

  return {
    type: 'standard',
    melds,
    pairs: [],
    tiles: [...hand],
    jokerAssignments: melds.flatMap((meld) => meld.jokerAssignments),
  };
}

// Backtracking chooses the first remaining physical tile, generates only groups/runs
// that contain that tile, and memoizes failed remaining-ID sets. This avoids the
// factorial explosion of checking every permutation of a 14-tile hand.
function searchMelds(remainingTiles: readonly Tile[], okeyTile: OkeyTile, memo: Set<string>): readonly Meld[] | null {
  if (remainingTiles.length === 0) {
    return [];
  }

  const memoKey = remainingTiles.map((tile) => tile.id).sort().join('|');

  if (memo.has(memoKey)) {
    return null;
  }

  const anchor = remainingTiles[0];
  const candidateMelds = createCandidateMelds(anchor, remainingTiles, okeyTile);

  for (const meld of candidateMelds) {
    const usedIds = new Set(meld.tiles.map((tile) => tile.id));
    const nextRemainingTiles = remainingTiles.filter((tile) => !usedIds.has(tile.id));
    const nextMelds = searchMelds(nextRemainingTiles, okeyTile, memo);

    if (nextMelds) {
      return [meld, ...nextMelds];
    }
  }

  memo.add(memoKey);
  return null;
}

function createCandidateMelds(anchor: Tile, remainingTiles: readonly Tile[], okeyTile: OkeyTile): readonly Meld[] {
  const candidates: Meld[] = [];
  const otherTiles = remainingTiles.filter((tile) => tile.id !== anchor.id);

  for (const size of [3, 4]) {
    for (const combination of choose(otherTiles, size - 1)) {
      const tiles = [anchor, ...combination];
      const group = findGroupAssignments(tiles, okeyTile);

      if (group) {
        candidates.push(group);
      }
    }
  }

  for (let size = 3; size <= Math.min(13, remainingTiles.length); size += 1) {
    for (const combination of choose(otherTiles, size - 1)) {
      const tiles = [anchor, ...combination];
      const run = findRunAssignments(tiles, okeyTile);

      if (run) {
        candidates.push(run);
      }
    }
  }

  return candidates.sort((left, right) => left.tiles.length - right.tiles.length || left.type.localeCompare(right.type));
}

function choose<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) {
    return [[]];
  }

  if (items.length < size) {
    return [];
  }

  const [first, ...rest] = items;
  return [...choose(rest, size - 1).map((combination) => [first, ...combination]), ...choose(rest, size)];
}

function assertValidWinningHandInput(hand: readonly Tile[]): void {
  if (hand.length !== REQUIRED_WINNING_TILE_COUNT) {
    throw new InvalidGameSetupError('A winning hand must contain exactly 14 tiles. Received: ' + hand.length + '.');
  }

  if (new Set(hand.map((tile) => tile.id)).size !== hand.length) {
    throw new InvalidGameSetupError('A winning hand cannot contain duplicate physical tile IDs.');
  }
}

function sortTilesForSearch(hand: readonly Tile[], okeyTile: OkeyTile): readonly Tile[] {
  return [...hand].sort((left, right) => {
    const leftIdentity = getEffectiveTileIdentity(left, okeyTile);
    const rightIdentity = getEffectiveTileIdentity(right, okeyTile);
    const leftRank = leftIdentity.kind === 'okey' ? 1000 : getColorRank(leftIdentity.color) * 20 + leftIdentity.number;
    const rightRank = rightIdentity.kind === 'okey' ? 1000 : getColorRank(rightIdentity.color) * 20 + rightIdentity.number;
    return leftRank - rightRank || left.id.localeCompare(right.id);
  });
}

function getColorRank(color: TileColor): number {
  return TILE_COLORS.indexOf(color);
}
