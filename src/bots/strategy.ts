import type { BotDifficulty, GameState, Tile } from '@/types/game';
import { InvalidGameActionError } from '@/game-engine/errors';
import { discardTile, discardTileAndDeclareWin, drawTileFromPile, takePreviousDiscard } from '@/game-engine/state';
import { type RandomSource } from '@/game-engine/shuffle';
import { createBotGameView, type BotGameView } from './views';
import {
  createBotWinningHandCache,
  evaluateHandPotential,
  isWinningHandCached,
  type BotWinningHandCache,
  type HandEvaluation,
} from './evaluation';

export type BotDecisionReason = string;

export type BotEvaluation = HandEvaluation;

export type BotDrawSource = 'drawPile' | 'previousDiscard';

export type BotDrawDecision = Readonly<{
  source: BotDrawSource;
  reason: string;
  visibleTileId: string | null;
  bestDiscardTileId: string | null;
  takeDiscardOutcome: BotTakeDiscardOutcome | null;
}>;

export type BotTakeDiscardOutcome = Readonly<{
  scoreAfterBestDiscard: number;
  improvementAfterDiscard: number;
  bestDiscardTileId: string;
  wouldDiscardTakenTile: boolean;
  isWinningAfterDiscard: boolean;
}>;

export type BotDiscardCandidate = Readonly<{
  tileId: string;
  rank: number;
  remainingScore: number;
  retentionScore: number;
  reasons: readonly string[];
}>;

export type BotDiscardDecision = Readonly<{
  tileId: string;
  declaresWin: boolean;
  reason: string;
  candidates: readonly BotDiscardCandidate[];
}>;

export type BotTurnDecision = Readonly<{
  playerId: string;
  difficulty: BotDifficulty;
  draw: BotDrawDecision | null;
  discard: BotDiscardDecision | null;
  before: HandEvaluation;
  afterDraw: HandEvaluation | null;
}>;

export type ExecutedBotTurn = Readonly<{
  state: GameState;
  decision: BotTurnDecision;
}>;

export type BotStrategyOptions = Readonly<{
  random?: RandomSource;
}>;

export type BotStrategy = Readonly<{
  chooseDrawSource: (view: BotGameView, difficulty: BotDifficulty, random: RandomSource) => BotDrawDecision;
  rankDiscardCandidates: (
    view: BotGameView,
    difficulty: BotDifficulty,
    random: RandomSource,
  ) => readonly BotDiscardCandidate[];
  shouldDeclareWinAfterDiscard: (view: BotGameView, tileId: string) => boolean;
}>;

export function chooseDrawSource(
  view: BotGameView,
  difficulty: BotDifficulty = view.viewerDifficulty,
  random: RandomSource = Math.random,
  winningHandCache?: BotWinningHandCache,
): BotDrawDecision {
  const visibleDiscard = view.previousDiscard.topTile;

  if (!visibleDiscard || view.phase !== 'waitingForDraw') {
    return { source: 'drawPile', reason: 'no-visible-discard', visibleTileId: null, bestDiscardTileId: null, takeDiscardOutcome: null };
  }

  const outcome = evaluateTakeDiscardOutcome(view.self.hand, visibleDiscard, view.okeyTile, winningHandCache);
  const createDecision = (decision: Omit<BotDrawDecision, 'takeDiscardOutcome'>): BotDrawDecision => ({
    ...decision,
    takeDiscardOutcome: outcome,
  });

  if (outcome.wouldDiscardTakenTile) {
    return createDecision({
      source: 'drawPile',
      reason: 'visible-discard-would-be-discarded',
      visibleTileId: visibleDiscard.id,
      bestDiscardTileId: outcome.bestDiscardTileId,
    });
  }

  if (!outcome.isWinningAfterDiscard && outcome.improvementAfterDiscard <= 0) {
    return createDecision({
      source: 'drawPile',
      reason: 'visible-discard-no-net-improvement',
      visibleTileId: visibleDiscard.id,
      bestDiscardTileId: outcome.bestDiscardTileId,
    });
  }

  if (difficulty === 'easy') {
    if (outcome.isWinningAfterDiscard || outcome.improvementAfterDiscard >= 14 || random() < 0.25) {
      return createDecision({
        source: 'previousDiscard',
        reason: outcome.isWinningAfterDiscard || outcome.improvementAfterDiscard >= 14
          ? 'easy-obvious-visible-improvement'
          : 'easy-random-real-improvement',
        visibleTileId: visibleDiscard.id,
        bestDiscardTileId: outcome.bestDiscardTileId,
      });
    }

    return createDecision({
      source: 'drawPile',
      reason: 'easy-prefers-hidden-pile',
      visibleTileId: visibleDiscard.id,
      bestDiscardTileId: outcome.bestDiscardTileId,
    });
  }

  const threshold = difficulty === 'hard' ? 5 : 14;

  if (outcome.isWinningAfterDiscard || outcome.improvementAfterDiscard >= threshold) {
    return createDecision({
      source: 'previousDiscard',
      reason: outcome.isWinningAfterDiscard ? 'visible-discard-can-complete-win' : 'visible-discard-improves-hand',
      visibleTileId: visibleDiscard.id,
      bestDiscardTileId: outcome.bestDiscardTileId,
    });
  }

  return createDecision({
    source: 'drawPile',
    reason: 'visible-discard-not-worth-taking',
    visibleTileId: visibleDiscard.id,
    bestDiscardTileId: outcome.bestDiscardTileId,
  });
}

export function evaluateTakeDiscardOutcome(
  hand: readonly Tile[],
  visibleDiscard: Tile,
  okeyTile: GameState['okeyTile'],
  winningHandCache?: BotWinningHandCache,
): BotTakeDiscardOutcome {
  const current = evaluateHandPotential(hand, okeyTile, { winningHandCache });
  const afterTake = [...hand, visibleDiscard];
  const candidates = afterTake.map((tile) => {
    const remaining = afterTake.filter((candidate) => candidate.id !== tile.id);
    const evaluation = evaluateHandPotential(remaining, okeyTile, { winningHandCache });

    return { tileId: tile.id, evaluation };
  });
  const bestScore = Math.max(...candidates.map((candidate) => candidate.evaluation.score));
  const bestCandidate = candidates
    .filter((candidate) => candidate.evaluation.score === bestScore)
    .sort((left, right) => left.tileId.localeCompare(right.tileId))[0];
  const takenCandidate = candidates.find((candidate) => candidate.tileId === visibleDiscard.id);

  return {
    scoreAfterBestDiscard: bestCandidate.evaluation.score,
    improvementAfterDiscard: bestCandidate.evaluation.score - current.score,
    bestDiscardTileId: bestCandidate.tileId,
    wouldDiscardTakenTile: takenCandidate?.evaluation.score === bestScore,
    isWinningAfterDiscard: bestCandidate.evaluation.isWinning,
  };
}

export function rankDiscardCandidates(
  view: BotGameView,
  difficulty: BotDifficulty = view.viewerDifficulty,
  random: RandomSource = Math.random,
  winningHandCache?: BotWinningHandCache,
): readonly BotDiscardCandidate[] {
  const hand = view.self.hand;
  const tileEvaluations = evaluateHandPotential(hand, view.okeyTile, { winningHandCache }).tiles;

  return hand
    .map((tile) => {
      const remaining = hand.filter((candidate) => candidate.id !== tile.id);
      const remainingEvaluation = evaluateHandPotential(remaining, view.okeyTile, { winningHandCache });
      const tileEvaluation = tileEvaluations.find((candidate) => candidate.tileId === tile.id);
      const retentionScore = tileEvaluation?.retentionScore ?? 0;
      const noise = difficulty === 'easy' ? random() * 60 : difficulty === 'medium' ? random() * 8 : 0;

      return {
        tileId: tile.id,
        rank: remainingEvaluation.score - retentionScore * 0.75 + noise,
        remainingScore: remainingEvaluation.score,
        retentionScore,
        reasons: tileEvaluation?.reasons ?? [],
      };
    })
    .sort((left, right) => right.rank - left.rank || left.tileId.localeCompare(right.tileId));
}

export function shouldDeclareWinAfterDiscard(
  view: BotGameView,
  tileId: string,
  winningHandCache?: BotWinningHandCache,
): boolean {
  const remaining = view.self.hand.filter((tile) => tile.id !== tileId);

  if (remaining.length !== 14) {
    return false;
  }

  try {
    const isWinning = isWinningHandCached(remaining, view.okeyTile, winningHandCache);
    return isWinning;
  } catch {
    return false;
  }
}

export function executeBotTurn(state: GameState, botPlayerId: string = state.activePlayerId, options: BotStrategyOptions = {}): ExecutedBotTurn {
  const winningHandCache = createBotWinningHandCache();
  const random = options.random ?? Math.random;
  const activePlayer = state.players.find((player) => player.id === botPlayerId);

  if (!activePlayer) {
    throw new InvalidGameActionError('Cannot execute a bot turn without player "' + botPlayerId + '".');
  }

  if (!activePlayer.isBot) {
    throw new InvalidGameActionError('Bot turns are only allowed for bot players.');
  }

  if (state.activePlayerId !== botPlayerId) {
    throw new InvalidGameActionError('Only the active bot may execute a bot turn.');
  }

  if (state.status === 'finished' || state.phase === 'finished') {
    throw new InvalidGameActionError('Cannot execute a bot turn after the game is finished.');
  }

  const beforeView = createBotGameView(state, botPlayerId);
  const before = evaluateHandPotential(beforeView.self.hand, beforeView.okeyTile, { winningHandCache });
  let nextState = state;
  let draw: BotDrawDecision | null = null;
  let afterDraw: HandEvaluation | null = null;

  if (nextState.phase === 'waitingForDraw') {
    draw = chooseDrawSource(beforeView, activePlayer.botDifficulty, random, winningHandCache);
    nextState = draw.source === 'previousDiscard' ? takePreviousDiscard(nextState, botPlayerId) : drawTileFromPile(nextState, botPlayerId);
  }

  if (nextState.status === 'finished' || nextState.phase === 'finished') {
    return {
      state: nextState,
      decision: {
        playerId: botPlayerId,
        difficulty: activePlayer.botDifficulty,
        draw,
        discard: null,
        before,
        afterDraw: null,
      },
    };
  }

  const discardView = createBotGameView(nextState, botPlayerId);
  afterDraw = evaluateHandPotential(discardView.self.hand, discardView.okeyTile, { winningHandCache });
  const takenDiscardId = draw?.source === 'previousDiscard' ? draw.visibleTileId : null;
  const candidates = rankDiscardCandidates(discardView, activePlayer.botDifficulty, random, winningHandCache);
  const winningDiscard = discardView.self.hand.find((tile) =>
    tile.id !== takenDiscardId && shouldDeclareWinAfterDiscard(discardView, tile.id, winningHandCache),
  );
  const simulatedDiscard = draw?.source === 'previousDiscard'
    ? candidates.find((candidate) => candidate.tileId === draw.bestDiscardTileId)
    : null;
  const legalCandidates = takenDiscardId ? candidates.filter((candidate) => candidate.tileId !== takenDiscardId) : candidates;
  const tileId = winningDiscard?.id ?? simulatedDiscard?.tileId ?? legalCandidates[0]?.tileId;

  if (!tileId) {
    throw new InvalidGameActionError('Bot player has no tile to discard.');
  }

  const declaresWin = Boolean(winningDiscard);
  const discardedTile = discardView.self.hand.find((tile) => tile.id === tileId) as Tile | undefined;
  const reason = declaresWin ? 'declares-valid-winning-hand' : createDiscardReason(candidates[0]);
  nextState = declaresWin ? discardTileAndDeclareWin(nextState, botPlayerId, tileId) : discardTile(nextState, botPlayerId, tileId);

  return {
    state: {
      ...nextState,
      lastAction: {
        ...nextState.lastAction,
        type: 'botTurn',
        message: activePlayer.name + ' spielt ' + activePlayer.botDifficulty + ' und legt ' + (discardedTile?.id ?? 'einen Stein') + ' ab.',
      },
    },
    decision: {
      playerId: botPlayerId,
      difficulty: activePlayer.botDifficulty,
      draw,
      discard: {
        tileId,
        declaresWin,
        reason,
        candidates,
      },
      before,
      afterDraw,
    },
  };
}

function createDiscardReason(candidate: BotDiscardCandidate | undefined): string {
  if (!candidate) {
    return 'first-legal-discard';
  }

  if (candidate.retentionScore <= 0) {
    return 'lowest-hand-connection';
  }

  return 'best-remaining-hand-score';
}
