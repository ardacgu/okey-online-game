import type { Meld, OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';
import { TILE_COLORS } from '@/types/game';
import { findGroupAssignments, findRunAssignments } from '@/game-engine/melds';
import { findWinningArrangement } from '@/game-engine/winning';
import { getEffectiveTileIdentity, isFalseJoker, isOkeyTile } from '@/game-engine/tile-identity';

export type PotentialMeld = Readonly<{
  type: Meld['type'];
  tileIds: readonly string[];
  size: number;
  score: number;
}>;

export type TileEvaluation = Readonly<{
  tileId: string;
  retentionScore: number;
  discardPriority: number;
  reasons: readonly string[];
}>;

export type HandEvaluation = Readonly<{
  score: number;
  isWinning: boolean;
  okeyCount: number;
  falseJokerCount: number;
  completeMelds: readonly PotentialMeld[];
  pairCount: number;
  nearRunCount: number;
  nearGroupCount: number;
  tiles: readonly TileEvaluation[];
}>;

export type EvaluationWeights = Readonly<{
  winning: number;
  okey: number;
  falseJoker: number;
  completeMeldTile: number;
  pair: number;
  nearRun: number;
  nearGroup: number;
  singletonPenalty: number;
}>;

export type HandEvaluationContext = Readonly<{
  weights?: EvaluationWeights;
  visibleDiscards?: readonly Tile[];
}>;

export const DEFAULT_EVALUATION_WEIGHTS: EvaluationWeights = {
  winning: 1000,
  okey: 40,
  falseJoker: 14,
  completeMeldTile: 18,
  pair: 8,
  nearRun: 7,
  nearGroup: 6,
  singletonPenalty: 5,
};

export function evaluateHandPotential(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  context: HandEvaluationContext = {},
): HandEvaluation {
  const weights = context.weights ?? DEFAULT_EVALUATION_WEIGHTS;
  const okeyCount = hand.filter((tile) => isOkeyTile(tile, okeyTile)).length;
  const falseJokerCount = hand.filter(isFalseJoker).length;
  const completeMelds = findCompleteMelds(hand, okeyTile);
  const pairKeys = countGroupPotentialPairs(hand, okeyTile);
  const nearRunKeys = countNearRuns(hand, okeyTile);
  const nearGroupKeys = countNearGroups(hand, okeyTile);
  const isWinning = isWinningShape(hand, okeyTile);
  const completeMeldTileIds = new Set(completeMelds.flatMap((meld) => meld.tileIds));
  const pairTileIds = collectGroupPotentialTileIds(hand, okeyTile);
  const nearTileIds = collectNearTileIds(hand, okeyTile);
  const tiles = hand.map((tile) =>
    evaluateTile(tile, {
      okeyTile,
      completeMeldTileIds,
      pairTileIds,
      nearTileIds,
      weights,
    }),
  );
  const singletonPenalty = tiles.filter((tile) => tile.retentionScore <= 1).length * weights.singletonPenalty;
  const score =
    (isWinning ? weights.winning : 0) +
    okeyCount * weights.okey +
    falseJokerCount * weights.falseJoker +
    completeMelds.reduce((sum, meld) => sum + meld.score, 0) +
    pairKeys * weights.pair +
    nearRunKeys * weights.nearRun +
    nearGroupKeys * weights.nearGroup -
    singletonPenalty;

  return {
    score,
    isWinning,
    okeyCount,
    falseJokerCount,
    completeMelds,
    pairCount: pairKeys,
    nearRunCount: nearRunKeys,
    nearGroupCount: nearGroupKeys,
    tiles,
  };
}

function findCompleteMelds(hand: readonly Tile[], okeyTile: OkeyTile): readonly PotentialMeld[] {
  const melds: PotentialMeld[] = [];

  for (let size = 3; size <= Math.min(4, hand.length); size += 1) {
    for (const tiles of choose(hand, size)) {
      const group = findGroupAssignments(tiles, okeyTile);
      const run = findRunAssignments(tiles, okeyTile);

      for (const meld of [group, run].filter((candidate): candidate is Meld => Boolean(candidate))) {
        melds.push({
          type: meld.type,
          tileIds: meld.tiles.map((tile) => tile.id),
          size: meld.tiles.length,
          score: meld.tiles.length * DEFAULT_EVALUATION_WEIGHTS.completeMeldTile + meld.jokerAssignments.length * 4,
        });
      }
    }
  }

  return melds
    .sort((left, right) => right.score - left.score || left.tileIds.join('|').localeCompare(right.tileIds.join('|')))
    .slice(0, 12);
}

function evaluateTile(
  tile: Tile,
  context: Readonly<{
    okeyTile: OkeyTile;
    completeMeldTileIds: ReadonlySet<string>;
    pairTileIds: ReadonlySet<string>;
    nearTileIds: ReadonlySet<string>;
    weights: EvaluationWeights;
  }>,
): TileEvaluation {
  const reasons: string[] = [];
  let retentionScore = 0;

  if (isOkeyTile(tile, context.okeyTile)) {
    retentionScore += context.weights.okey;
    reasons.push('okey');
  }

  if (isFalseJoker(tile)) {
    retentionScore += context.weights.falseJoker;
    reasons.push('false-joker');
  }

  if (context.completeMeldTileIds.has(tile.id)) {
    retentionScore += context.weights.completeMeldTile;
    reasons.push('complete-meld');
  }

  if (context.pairTileIds.has(tile.id)) {
    retentionScore += context.weights.pair;
    reasons.push('pair');
  }

  if (context.nearTileIds.has(tile.id)) {
    retentionScore += context.weights.nearRun;
    reasons.push('near-meld');
  }

  return {
    tileId: tile.id,
    retentionScore,
    discardPriority: 100 - retentionScore,
    reasons,
  };
}

function isWinningShape(hand: readonly Tile[], okeyTile: OkeyTile): boolean {
  if (hand.length !== 14) {
    return false;
  }

  try {
    return findWinningArrangement(hand, okeyTile) !== null;
  } catch {
    return false;
  }
}

function countGroupPotentialPairs(hand: readonly Tile[], okeyTile: OkeyTile): number {
  return countGroupPotentialTilesByNumber(hand, okeyTile).length;
}

function countNearGroups(hand: readonly Tile[], okeyTile: OkeyTile): number {
  const byNumber = new Map<TileNumber, Set<TileColor>>();

  for (const identity of naturalIdentities(hand, okeyTile)) {
    byNumber.set(identity.number, new Set([...(byNumber.get(identity.number) ?? []), identity.color]));
  }

  return [...byNumber.values()].filter((colors) => colors.size >= 2).length;
}

function countNearRuns(hand: readonly Tile[], okeyTile: OkeyTile): number {
  let count = 0;

  for (const color of TILE_COLORS) {
    const numbers = new Set(naturalIdentities(hand, okeyTile).filter((identity) => identity.color === color).map((identity) => identity.number));

    for (const number of numbers) {
      if (numbers.has(((number + 1) as TileNumber)) || numbers.has(((number + 2) as TileNumber))) {
        count += 1;
      }
    }
  }

  return count;
}

function collectGroupPotentialTileIds(hand: readonly Tile[], okeyTile: OkeyTile): ReadonlySet<string> {
  return new Set(countGroupPotentialTilesByNumber(hand, okeyTile).flat().map((tile) => tile.id));
}

function collectNearTileIds(hand: readonly Tile[], okeyTile: OkeyTile): ReadonlySet<string> {
  const tileIds = new Set<string>();
  const naturals = hand
    .map((tile) => ({ tile, identity: getEffectiveTileIdentity(tile, okeyTile) }))
    .filter((entry): entry is { tile: Tile; identity: { kind: 'natural'; color: TileColor; number: TileNumber } } => entry.identity.kind === 'natural');

  for (const left of naturals) {
    for (const right of naturals) {
      if (left.tile.id === right.tile.id) {
        continue;
      }

      const sameNumberDifferentColor = left.identity.number === right.identity.number && left.identity.color !== right.identity.color;
      const distance = Math.abs(left.identity.number - right.identity.number);
      const sameColorNearNumber = left.identity.color === right.identity.color && distance >= 1 && distance <= 2;

      if (sameNumberDifferentColor || sameColorNearNumber) {
        tileIds.add(left.tile.id);
        tileIds.add(right.tile.id);
      }
    }
  }

  return tileIds;
}

function countGroupPotentialTilesByNumber(hand: readonly Tile[], okeyTile: OkeyTile): readonly Tile[][] {
  const groups = new Map<TileNumber, Map<TileColor, Tile[]>>();

  for (const tile of hand) {
    const identity = getEffectiveTileIdentity(tile, okeyTile);

    if (identity.kind !== 'natural') {
      continue;
    }

    const colors = groups.get(identity.number) ?? new Map<TileColor, Tile[]>();
    colors.set(identity.color, [...(colors.get(identity.color) ?? []), tile]);
    groups.set(identity.number, colors);
  }

  return [...groups.values()]
    .filter((colors) => colors.size >= 2)
    .map((colors) => [...colors.values()].map((tiles) => tiles[0]));
}

function naturalIdentities(hand: readonly Tile[], okeyTile: OkeyTile): Array<{ color: TileColor; number: TileNumber }> {
  return hand
    .map((tile) => getEffectiveTileIdentity(tile, okeyTile))
    .filter((identity): identity is { kind: 'natural'; color: TileColor; number: TileNumber } => identity.kind === 'natural');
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
