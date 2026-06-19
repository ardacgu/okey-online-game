import type { Meld, OkeyTile, Tile, WinningArrangement, WinningRackValidation, VisibleMeldValidation, InvalidMeldReason } from '@/types/game';
import { getRackGroups, getRackTileIds, type RackLayout } from '@/lib/rack-layout';
import { InvalidGameActionError, InvalidGameSetupError } from './errors';
import { findMeldAssignments } from './melds';

const REQUIRED_VISIBLE_WIN_TILE_COUNT = 14;

export class InvalidVisibleWinningArrangementError extends InvalidGameActionError {
  constructor(
    message: string,
    public readonly validation: WinningRackValidation,
  ) {
    super(message);
    this.name = 'InvalidVisibleWinningArrangementError';
  }
}

export function validateVisibleWinningArrangement(
  hand: readonly Tile[],
  rackLayout: RackLayout,
  okeyTile: OkeyTile,
): WinningRackValidation {
  const handById = new Map(hand.map((tile) => [tile.id, tile]));
  const tileIds = getRackTileIds(rackLayout);
  const duplicateIds = findDuplicateIds(tileIds);

  if (hand.length !== REQUIRED_VISIBLE_WIN_TILE_COUNT || tileIds.length !== REQUIRED_VISIBLE_WIN_TILE_COUNT) {
    return createInvalidWholeLayout(rackLayout, 'wrongTileCount');
  }

  if (duplicateIds.size > 0) {
    return createInvalidWholeLayout(rackLayout, 'duplicateTile');
  }

  if (tileIds.some((tileId) => !handById.has(tileId))) {
    return createInvalidWholeLayout(rackLayout, 'missingTile');
  }

  if (hand.some((tile) => !tileIds.includes(tile.id))) {
    return createInvalidWholeLayout(rackLayout, 'missingTile');
  }

  const groups = getRackGroups(rackLayout).map((group): VisibleMeldValidation => {
    if (group.tileIds.length < 3) {
      return { isValid: false, group, meld: null, reason: 'tooFewTiles' };
    }

    if (group.tileIds.length > 13) {
      return { isValid: false, group, meld: null, reason: 'tooManyTiles' };
    }

    const tiles = group.tileIds.map((tileId) => handById.get(tileId)).filter((tile): tile is Tile => Boolean(tile));
    const meld = chooseVisibleMeld(tiles, okeyTile);

    if (!meld) {
      return { isValid: false, group, meld: null, reason: 'notRunOrGroup' };
    }

    return { isValid: true, group, meld, reason: null };
  });
  const invalidGroups = groups.filter((group) => !group.isValid);

  if (invalidGroups.length > 0) {
    return {
      isValid: false,
      groups,
      invalidGroups,
      arrangement: null,
    };
  }

  const melds = groups.map((group) => {
    if (!group.isValid) {
      throw new InvalidGameSetupError('Visible winning arrangement unexpectedly contained an invalid group.');
    }

    return group.meld;
  });
  const arrangement: WinningArrangement = {
    type: 'standard',
    melds,
    pairs: [],
    tiles: [...hand],
    jokerAssignments: melds.flatMap((meld) => meld.jokerAssignments),
  };

  return {
    isValid: true,
    groups,
    invalidGroups: [],
    arrangement,
  };
}

export function assertVisibleWinningArrangement(
  hand: readonly Tile[],
  rackLayout: RackLayout,
  okeyTile: OkeyTile,
): WinningArrangement {
  const validation = validateVisibleWinningArrangement(hand, rackLayout, okeyTile);

  if (!validation.isValid || !validation.arrangement) {
    throw new InvalidVisibleWinningArrangementError('Deine Hand enthält ungültige Gruppen. Ordne deine Steine neu und versuche es erneut.', validation);
  }

  return validation.arrangement;
}

function chooseVisibleMeld(tiles: readonly Tile[], okeyTile: OkeyTile): Meld | null {
  const [first] = findMeldAssignments(tiles, okeyTile);

  return first ?? null;
}

function createInvalidWholeLayout(rackLayout: RackLayout, reason: InvalidMeldReason): WinningRackValidation {
  const groups = getRackGroups(rackLayout).map(
    (group): VisibleMeldValidation => ({
      isValid: false,
      group,
      meld: null,
      reason,
    }),
  );

  return {
    isValid: false,
    groups,
    invalidGroups: groups,
    arrangement: null,
  };
}

function findDuplicateIds(tileIds: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const tileId of tileIds) {
    if (seen.has(tileId)) {
      duplicates.add(tileId);
    }

    seen.add(tileId);
  }

  return duplicates;
}
