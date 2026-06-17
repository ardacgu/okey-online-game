import type { BotDifficulty, GameState, Tile } from '@/types/game';
import { InvalidGameActionError } from '@/game-engine/errors';
import { discardTile, discardTileAndDeclareWin, drawTileFromPile, takePreviousDiscard } from '@/game-engine/state';
import { findWinningArrangement } from '@/game-engine/winning';
import { type RandomSource } from '@/game-engine/shuffle';
import { createBotGameView, type BotGameView } from './views';
import { evaluateHandPotential, type HandEvaluation } from './evaluation';

export type BotDecisionReason = string;

export type BotEvaluation = HandEvaluation;

export type BotDrawSource = 'drawPile' | 'previousDiscard';

export type BotDrawDecision = Readonly<{
  source: BotDrawSource;
  reason: string;
  visibleTileId: string | null;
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

export function chooseDrawSource(view: BotGameView, difficulty: BotDifficulty = view.viewerDifficulty, random: RandomSource = Math.random): BotDrawDecision {
  const visibleDiscard = view.previousDiscard.topTile;

  if (!visibleDiscard || view.phase !== 'waitingForDraw') {
    return { source: 'drawPile', reason: 'no-visible-discard', visibleTileId: null };
  }

  const current = evaluateHandPotential(view.self.hand, view.okeyTile);
  const withDiscard = evaluateHandPotential([...view.self.hand, visibleDiscard], view.okeyTile);
  const improvement = withDiscard.score - current.score;

  if (difficulty === 'easy') {
    return random() < 0.25
      ? { source: 'previousDiscard', reason: 'easy-random-visible-tile', visibleTileId: visibleDiscard.id }
      : { source: 'drawPile', reason: 'easy-prefers-hidden-pile', visibleTileId: visibleDiscard.id };
  }

  const threshold = difficulty === 'hard' ? 5 : 14;

  if (withDiscard.isWinning || improvement >= threshold) {
    return {
      source: 'previousDiscard',
      reason: withDiscard.isWinning ? 'visible-discard-can-complete-win' : 'visible-discard-improves-hand',
      visibleTileId: visibleDiscard.id,
    };
  }

  return { source: 'drawPile', reason: 'visible-discard-not-worth-taking', visibleTileId: visibleDiscard.id };
}

export function rankDiscardCandidates(
  view: BotGameView,
  difficulty: BotDifficulty = view.viewerDifficulty,
  random: RandomSource = Math.random,
): readonly BotDiscardCandidate[] {
  const hand = view.self.hand;
  const tileEvaluations = evaluateHandPotential(hand, view.okeyTile).tiles;

  return hand
    .map((tile) => {
      const remaining = hand.filter((candidate) => candidate.id !== tile.id);
      const remainingEvaluation = evaluateHandPotential(remaining, view.okeyTile);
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

export function shouldDeclareWinAfterDiscard(view: BotGameView, tileId: string): boolean {
  const remaining = view.self.hand.filter((tile) => tile.id !== tileId);

  if (remaining.length !== 14) {
    return false;
  }

  try {
    return findWinningArrangement(remaining, view.okeyTile) !== null;
  } catch {
    return false;
  }
}

export function executeBotTurn(state: GameState, botPlayerId: string = state.activePlayerId, options: BotStrategyOptions = {}): ExecutedBotTurn {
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
  const before = evaluateHandPotential(beforeView.self.hand, beforeView.okeyTile);
  let nextState = state;
  let draw: BotDrawDecision | null = null;
  let afterDraw: HandEvaluation | null = null;

  if (nextState.phase === 'waitingForDraw') {
    draw = chooseDrawSource(beforeView, activePlayer.botDifficulty, random);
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
  afterDraw = evaluateHandPotential(discardView.self.hand, discardView.okeyTile);
  const winningDiscard = discardView.self.hand.find((tile) => shouldDeclareWinAfterDiscard(discardView, tile.id));
  const candidates = rankDiscardCandidates(discardView, activePlayer.botDifficulty, random);
  const tileId = winningDiscard?.id ?? candidates[0]?.tileId;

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
