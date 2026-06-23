import type { Meld, OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';
import { createRunNumberCandidates, findGroupAssignments, findRunAssignments } from '@/game-engine/melds';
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

export type BotWinningHandCache = {
  results: Map<string, boolean>;
  hits: number;
  misses: number;
};

export type HandEvaluationContext = Readonly<{
  weights?: EvaluationWeights;
  visibleDiscards?: readonly Tile[];
  winningHandCache?: BotWinningHandCache;
}>;

type EvaluationCandidateKind = 'complete-meld' | 'group-potential' | 'near-run' | 'gapped-run';

type EvaluationCandidate = Readonly<{
  kind: EvaluationCandidateKind;
  tileIds: readonly string[];
  score: number;
  meld?: PotentialMeld;
}>;

type SelectedStructures = Readonly<{
  candidates: readonly EvaluationCandidate[];
  score: number;
}>;

type TileStructureSignal = Readonly<{
  retentionScore: number;
  reasons: readonly string[];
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

export function createBotWinningHandCache(): BotWinningHandCache {
  return { results: new Map(), hits: 0, misses: 0 };
}

export function getBotWinningHandCacheKey(hand: readonly Tile[], okeyTile: OkeyTile): string {
  return okeyTile.color + ':' + okeyTile.number + ':' + hand.map((tile) => tile.id).sort().join('|');
}

export function isWinningHandCached(hand: readonly Tile[], okeyTile: OkeyTile, cache?: BotWinningHandCache): boolean {
  if (!cache) {
    return findWinningArrangement(hand, okeyTile) !== null;
  }

  const key = getBotWinningHandCacheKey(hand, okeyTile);
  const cached = cache.results.get(key);

  if (cached !== undefined) {
    cache.hits += 1;
    return cached;
  }

  const isWinning = findWinningArrangement(hand, okeyTile) !== null;
  cache.results.set(key, isWinning);
  cache.misses += 1;

  return isWinning;
}

export function evaluateHandPotential(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  context: HandEvaluationContext = {},
): HandEvaluation {
  const weights = context.weights ?? DEFAULT_EVALUATION_WEIGHTS;
  const okeyCount = hand.filter((tile) => isOkeyTile(tile, okeyTile)).length;
  const falseJokerCount = hand.filter(isFalseJoker).length;
  const structures = selectBestNonOverlappingStructures(hand, okeyTile, weights);
  const completeMelds = structures.candidates.flatMap((candidate) => (candidate.meld ? [candidate.meld] : []));
  const pairKeys = structures.candidates.filter((candidate) => candidate.kind === 'group-potential').length;
  const nearRunKeys = structures.candidates.filter(
    (candidate) => candidate.kind === 'near-run' || candidate.kind === 'gapped-run',
  ).length;
  const nearGroupKeys = pairKeys;
  const isWinning = isWinningShape(hand, okeyTile, context.winningHandCache);
  const tileSignals = collectTileStructureSignals(structures.candidates, weights);
  const tiles = hand.map((tile) =>
    evaluateTile(tile, {
      okeyTile,
      structureSignal: tileSignals.get(tile.id),
      weights,
    }),
  );
  const singletonPenalty = tiles.filter((tile) => tile.retentionScore <= 1).length * weights.singletonPenalty;
  const score =
    (isWinning ? weights.winning : 0) +
    okeyCount * weights.okey +
    falseJokerCount * weights.falseJoker +
    structures.score -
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

function selectBestNonOverlappingStructures(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  weights: EvaluationWeights,
): SelectedStructures {
  const candidates = createEvaluationCandidates(hand, okeyTile, weights);
  const tileIndexById = new Map(hand.map((tile, index) => [tile.id, index]));
  const indexedCandidates = candidates.map((candidate, index) => ({
    ...candidate,
    index,
    mask: candidate.tileIds.reduce((mask, tileId) => mask | (1 << (tileIndexById.get(tileId) ?? 0)), 0),
  }));
  const candidatesByTile = hand.map(() => [] as typeof indexedCandidates);

  for (const candidate of indexedCandidates) {
    for (const tileId of candidate.tileIds) {
      const tileIndex = tileIndexById.get(tileId);

      if (tileIndex !== undefined) {
        candidatesByTile[tileIndex].push(candidate);
      }
    }
  }

  const memo = new Map<number, SelectedStructures>();
  const solve = (availableMask: number): SelectedStructures => {
    const cached = memo.get(availableMask);

    if (cached) {
      return cached;
    }

    const tileIndex = firstAvailableTileIndex(availableMask, hand.length);

    if (tileIndex === -1) {
      return { candidates: [], score: 0 };
    }

    let best = solve(availableMask & ~(1 << tileIndex));

    for (const candidate of candidatesByTile[tileIndex]) {
      if ((candidate.mask & availableMask) !== candidate.mask) {
        continue;
      }

      const remainder = solve(availableMask & ~candidate.mask);
      const option: SelectedStructures = {
        candidates: [candidate, ...remainder.candidates],
        score: candidate.score + remainder.score,
      };

      if (isBetterStructureSelection(option, best)) {
        best = option;
      }
    }

    memo.set(availableMask, best);
    return best;
  };

  return solve((1 << hand.length) - 1);
}

function createEvaluationCandidates(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  weights: EvaluationWeights,
): readonly EvaluationCandidate[] {
  return [...createCompleteMeldCandidates(hand, okeyTile, weights), ...createPartialMeldCandidates(hand, okeyTile, weights)];
}

function createCompleteMeldCandidates(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  weights: EvaluationWeights,
): readonly EvaluationCandidate[] {
  const candidates: EvaluationCandidate[] = [];
  const seen = new Set<string>();
  const addMeldCandidate = (meld: Meld) => {
    const potentialMeld: PotentialMeld = {
      type: meld.type,
      tileIds: meld.tiles.map((tile) => tile.id),
      size: meld.tiles.length,
      score: meld.tiles.length * weights.completeMeldTile + meld.jokerAssignments.length * 4,
    };
    const key = potentialMeld.type + ':' + [...potentialMeld.tileIds].sort().join('|');

    if (!seen.has(key)) {
      seen.add(key);
      candidates.push({ kind: 'complete-meld', tileIds: potentialMeld.tileIds, score: potentialMeld.score, meld: potentialMeld });
    }
  };

  for (let size = 3; size <= Math.min(4, hand.length); size += 1) {
    for (const tiles of choose(hand, size)) {
      const group = findGroupAssignments(tiles, okeyTile);

      if (group) {
        addMeldCandidate(group);
      }
    }
  }

  for (const run of createRunMeldCandidates(hand, okeyTile)) {
    addMeldCandidate(run);
  }

  return candidates;
}

function createRunMeldCandidates(hand: readonly Tile[], okeyTile: OkeyTile): readonly Meld[] {
  const naturalTiles = hand
    .map((tile) => ({ tile, identity: getEffectiveTileIdentity(tile, okeyTile) }))
    .filter((entry): entry is { tile: Tile; identity: { kind: 'natural'; color: TileColor; number: TileNumber } } => entry.identity.kind === 'natural');
  const okeyTiles = hand.filter((tile) => isOkeyTile(tile, okeyTile));
  const runs: Meld[] = [];

  for (const color of ['red', 'blue', 'black', 'yellow'] as const) {
    for (let length = 3; length <= Math.min(13, hand.length); length += 1) {
      for (const numbers of createRunNumberCandidates(length)) {
        const matchingTiles = numbers.map((number) =>
          naturalTiles.filter((entry) => entry.identity.color === color && entry.identity.number === number).map((entry) => entry.tile),
        );
        const missingCount = matchingTiles.filter((tiles) => tiles.length === 0).length;

        if (missingCount > okeyTiles.length) {
          continue;
        }

        for (const naturalRunTiles of chooseOneTilePerNumber(matchingTiles)) {
          for (const selectedOkeys of choose(okeyTiles, missingCount)) {
            const run = findRunAssignments([...naturalRunTiles, ...selectedOkeys], okeyTile);

            if (run) {
              runs.push(run);
            }
          }
        }
      }
    }
  }

  return runs;
}

function chooseOneTilePerNumber(tileOptions: readonly (readonly Tile[])[]): readonly Tile[][] {
  if (tileOptions.length === 0) {
    return [[]];
  }

  const [first, ...rest] = tileOptions;
  const remaining = chooseOneTilePerNumber(rest);

  if (first.length === 0) {
    return remaining;
  }

  return first.flatMap((tile) => remaining.map((tiles) => [tile, ...tiles]));
}

function createPartialMeldCandidates(
  hand: readonly Tile[],
  okeyTile: OkeyTile,
  weights: EvaluationWeights,
): readonly EvaluationCandidate[] {
  const candidates: EvaluationCandidate[] = [];
  const naturalTiles = hand
    .map((tile) => ({ tile, identity: getEffectiveTileIdentity(tile, okeyTile) }))
    .filter((entry): entry is { tile: Tile; identity: { kind: 'natural'; color: TileColor; number: TileNumber } } => entry.identity.kind === 'natural');
  const gappedRunScore = Math.max(1, Math.floor(weights.nearRun / 2));

  for (let leftIndex = 0; leftIndex < naturalTiles.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < naturalTiles.length; rightIndex += 1) {
      const left = naturalTiles[leftIndex];
      const right = naturalTiles[rightIndex];
      const tileIds = [left.tile.id, right.tile.id];

      if (left.identity.number === right.identity.number && left.identity.color !== right.identity.color) {
        candidates.push({
          kind: 'group-potential',
          tileIds,
          score: weights.pair + weights.nearGroup,
        });
        continue;
      }

      if (left.identity.color !== right.identity.color) {
        continue;
      }

      const proximity = getRunProximity(left.identity.number, right.identity.number);

      if (proximity === 'adjacent') {
        candidates.push({ kind: 'near-run', tileIds, score: weights.nearRun });
      } else if (proximity === 'gapped') {
        candidates.push({ kind: 'gapped-run', tileIds, score: gappedRunScore });
      }
    }
  }

  return candidates;
}

function getRunProximity(left: TileNumber, right: TileNumber): 'adjacent' | 'gapped' | null {
  const distance = Math.abs(left - right);

  if (distance === 1 || (left === 1 && right === 13) || (left === 13 && right === 1)) {
    return 'adjacent';
  }

  if (distance === 2 || (left === 1 && right === 12) || (left === 12 && right === 1)) {
    return 'gapped';
  }

  return null;
}

function firstAvailableTileIndex(mask: number, tileCount: number): number {
  for (let index = 0; index < tileCount; index += 1) {
    if ((mask & (1 << index)) !== 0) {
      return index;
    }
  }

  return -1;
}

function isBetterStructureSelection(left: SelectedStructures, right: SelectedStructures): boolean {
  if (left.score !== right.score) {
    return left.score > right.score;
  }

  const leftCompleteMeldCount = left.candidates.filter((candidate) => candidate.kind === 'complete-meld').length;
  const rightCompleteMeldCount = right.candidates.filter((candidate) => candidate.kind === 'complete-meld').length;

  if (leftCompleteMeldCount !== rightCompleteMeldCount) {
    return leftCompleteMeldCount > rightCompleteMeldCount;
  }

  return createStructureSelectionKey(left) < createStructureSelectionKey(right);
}

function createStructureSelectionKey(selection: SelectedStructures): string {
  return selection.candidates
    .map((candidate) => candidate.kind + ':' + [...candidate.tileIds].sort().join('|'))
    .sort()
    .join(';');
}

function collectTileStructureSignals(
  candidates: readonly EvaluationCandidate[],
  weights: EvaluationWeights,
): ReadonlyMap<string, TileStructureSignal> {
  const signals = new Map<string, { retentionScore: number; reasons: string[] }>();
  const gappedRunScore = Math.max(1, Math.floor(weights.nearRun / 2));

  for (const candidate of candidates) {
    const signal = getCandidateTileSignal(candidate.kind, weights, gappedRunScore);

    for (const tileId of candidate.tileIds) {
      const current = signals.get(tileId) ?? { retentionScore: 0, reasons: [] };
      signals.set(tileId, {
        retentionScore: current.retentionScore + signal.retentionScore,
        reasons: [...current.reasons, ...signal.reasons],
      });
    }
  }

  return signals;
}

function getCandidateTileSignal(
  kind: EvaluationCandidateKind,
  weights: EvaluationWeights,
  gappedRunScore: number,
): TileStructureSignal {
  switch (kind) {
    case 'complete-meld':
      return { retentionScore: weights.completeMeldTile, reasons: ['complete-meld'] };
    case 'group-potential':
      return { retentionScore: weights.pair + weights.nearGroup, reasons: ['pair', 'near-meld'] };
    case 'near-run':
      return { retentionScore: weights.nearRun, reasons: ['near-meld'] };
    case 'gapped-run':
      return { retentionScore: gappedRunScore, reasons: ['gapped-near-meld'] };
  }
}

function evaluateTile(
  tile: Tile,
  context: Readonly<{
    okeyTile: OkeyTile;
    structureSignal: TileStructureSignal | undefined;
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

  if (context.structureSignal) {
    retentionScore += context.structureSignal.retentionScore;
    reasons.push(...context.structureSignal.reasons);
  }

  return {
    tileId: tile.id,
    retentionScore,
    discardPriority: 100 - retentionScore,
    reasons,
  };
}

function isWinningShape(hand: readonly Tile[], okeyTile: OkeyTile, cache?: BotWinningHandCache): boolean {
  if (hand.length !== 14) {
    return false;
  }

  try {
    return isWinningHandCached(hand, okeyTile, cache);
  } catch {
    return false;
  }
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
