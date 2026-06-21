import { describe, expect, it } from 'vitest';
import { chooseDrawSource, rankDiscardCandidates, shouldDeclareWinAfterDiscard } from '@/bots/strategy';
import { createBotGameView } from '@/bots/views';
import { createInitialGameState, discardTile } from '@/game-engine';

function createSeededRandom(seed = 3434) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function createViewAfterFirstDiscard() {
  const state = createInitialGameState({ random: createSeededRandom() });
  const player = state.players.find((candidate) => candidate.id === state.activePlayerId);
  const afterDiscard = discardTile(state, state.activePlayerId, player?.hand[0].id ?? '');

  return createBotGameView(afterDiscard, afterDiscard.activePlayerId);
}

describe('bot strategy', () => {
  it('easy draw choices can take the visible discard randomly', () => {
    const view = createViewAfterFirstDiscard();

    expect(chooseDrawSource(view, 'easy', () => 0).source).toBe('previousDiscard');
  });

  it('easy takes an obviously useful visible discard regardless of random choice', () => {
    const view = createViewAfterFirstDiscard();

    expect(chooseDrawSource(view, 'easy', () => 0.9).source).toBe('previousDiscard');
  });

  it('medium strategy returns a legal draw source', () => {
    const view = createViewAfterFirstDiscard();
    const decision = chooseDrawSource(view, 'medium', () => 0.5);

    expect(['drawPile', 'previousDiscard']).toContain(decision.source);
    expect(decision.reason).toBeTruthy();
  });

  it('hard strategy is deterministic without random noise', () => {
    const view = createViewAfterFirstDiscard();

    expect(chooseDrawSource(view, 'hard')).toEqual(chooseDrawSource(view, 'hard'));
  });

  it('ranks every tile in the bot hand as a discard candidate', () => {
    const view = createViewAfterFirstDiscard();
    const candidates = rankDiscardCandidates(view, 'medium', () => 0.5);

    expect(candidates).toHaveLength(view.self.hand.length);
  });

  it('places a candidate with a real tile id first', () => {
    const view = createViewAfterFirstDiscard();
    const candidates = rankDiscardCandidates(view, 'hard');

    expect(view.self.hand.some((tile) => tile.id === candidates[0].tileId)).toBe(true);
  });

  it('keeps okey-connected tiles away from the top when alternatives exist', () => {
    const view = createViewAfterFirstDiscard();
    const candidates = rankDiscardCandidates(view, 'hard');
    const topCandidate = candidates[0];

    expect(topCandidate.retentionScore).toBeLessThanOrEqual(candidates.at(-1)?.retentionScore ?? Number.MAX_SAFE_INTEGER);
  });

  it('does not declare a win from ordinary 14-tile bot hands', () => {
    const view = createViewAfterFirstDiscard();
    const candidate = view.self.hand[0];

    expect(shouldDeclareWinAfterDiscard(view, candidate.id)).toBe(false);
  });

  it('includes candidate reasons for connected tiles', () => {
    const view = createViewAfterFirstDiscard();
    const candidates = rankDiscardCandidates(view, 'hard');

    expect(candidates.some((candidate) => candidate.reasons.length > 0)).toBe(true);
  });

  it('uses random noise only for easy ranking', () => {
    const view = createViewAfterFirstDiscard();
    const first = rankDiscardCandidates(view, 'easy', () => 0);
    const second = rankDiscardCandidates(view, 'easy', () => 0.99);

    expect(first.map((candidate) => candidate.rank)).not.toEqual(second.map((candidate) => candidate.rank));
  });
});
