import { describe, expect, it } from 'vitest';
import { evaluateHandPotential } from '@/bots/evaluation';
import { chooseDrawSource, evaluateTakeDiscardOutcome } from '@/bots/strategy';
import type { BotGameView } from '@/bots/views';
import type { NormalTile, TileColor, TileNumber } from '@/types/game';

const okeyTile = { color: 'yellow' as const, number: 1 as const };

describe('bot hand evaluation', () => {
  it('does not value an exact duplicate as a group pair or a near run', () => {
    const blueThirteen = tile('blue', 13, 'blue-13-a');
    const duplicateBlueThirteen = tile('blue', 13, 'blue-13-b');
    const before = evaluateHandPotential([blueThirteen], okeyTile);
    const after = evaluateHandPotential([blueThirteen, duplicateBlueThirteen], okeyTile);

    expect(after.pairCount).toBe(0);
    expect(after.tiles.every((candidate) => !candidate.reasons.includes('pair') && !candidate.reasons.includes('near-meld'))).toBe(true);
    expect(after.score - before.score).toBeLessThanOrEqual(0);
    expect(chooseDrawSource(view([blueThirteen], duplicateBlueThirteen), 'medium').source).toBe('drawPile');
    expect(chooseDrawSource(view([blueThirteen], duplicateBlueThirteen), 'hard').source).toBe('drawPile');
  });

  it('keeps equal numbers in different colors as positive group potential', () => {
    const blueThirteen = tile('blue', 13, 'blue-13');
    const redThirteen = tile('red', 13, 'red-13');
    const before = evaluateHandPotential([blueThirteen], okeyTile);
    const after = evaluateHandPotential([blueThirteen, redThirteen], okeyTile);

    expect(after.pairCount).toBe(1);
    expect(after.score).toBeGreaterThan(before.score);
    expect(chooseDrawSource(view([blueThirteen], redThirteen), 'medium').source).toBe('drawPile');
  });

  it('keeps a real same-color run extension valuable', () => {
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const blueThirteen = tile('blue', 13, 'blue-13');
    const unrelated = tile('red', 1, 'unrelated');
    const before = evaluateHandPotential([blueEleven, blueTwelve, unrelated], okeyTile);
    const after = evaluateHandPotential([blueEleven, blueTwelve, unrelated, blueThirteen], okeyTile);

    expect(after.nearRunCount).toBeGreaterThan(before.nearRunCount);
    expect(after.score).toBeGreaterThan(before.score);
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], blueThirteen), 'medium').source).toBe('previousDiscard');
  });

  it('rejects a visible tile when the simulated best discard is the tile just taken', () => {
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const uselessVisible = tile('yellow', 13, 'yellow-13');
    const outcome = evaluateTakeDiscardOutcome([blueEleven, blueTwelve], uselessVisible, okeyTile);
    const decision = chooseDrawSource(view([blueEleven, blueTwelve], uselessVisible), 'medium');

    expect(outcome.wouldDiscardTakenTile).toBe(true);
    expect(decision).toMatchObject({ source: 'drawPile', reason: 'visible-discard-would-be-discarded' });
  });

  it('does not let easy take a useless visible tile just because random would allow it', () => {
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const uselessVisible = tile('yellow', 13, 'yellow-13');

    expect(chooseDrawSource(view([blueEleven, blueTwelve], uselessVisible), 'easy', () => 0)).toMatchObject({
      source: 'drawPile',
      reason: 'visible-discard-would-be-discarded',
    });
  });

  it('lets hard take a smaller real improvement that medium rejects', () => {
    const blueNine = tile('blue', 9, 'blue-9');
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const unrelated = tile('red', 1, 'unrelated');
    const outcome = evaluateTakeDiscardOutcome([blueEleven, blueTwelve, unrelated], blueNine, okeyTile);

    expect(outcome.improvementAfterDiscard).toBeGreaterThanOrEqual(5);
    expect(outcome.improvementAfterDiscard).toBeLessThan(14);
    expect(outcome.bestDiscardTileId).toBe(unrelated.id);
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], blueNine), 'medium').source).toBe('drawPile');
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], blueNine), 'hard').source).toBe('previousDiscard');
  });

  it('lets easy use randomness only after a smaller real improvement survives the simulation', () => {
    const blueNine = tile('blue', 9, 'blue-9');
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const unrelated = tile('red', 1, 'unrelated');
    const botView = view([blueEleven, blueTwelve, unrelated], blueNine);

    expect(chooseDrawSource(botView, 'easy', () => 0).source).toBe('previousDiscard');
    expect(chooseDrawSource(botView, 'easy', () => 0.99).source).toBe('drawPile');
  });
});

function view(hand: readonly NormalTile[], visibleDiscard: NormalTile): BotGameView {
  return {
    phase: 'waitingForDraw',
    status: 'active',
    activePlayerId: 'bot',
    startingPlayerId: 'bot',
    turnNumber: 1,
    revision: 1,
    indicatorTile: tile('yellow', 13, 'indicator'),
    okeyTile,
    drawPileCount: 50,
    players: [{ id: 'bot', name: 'Bot', seatIndex: 0, playerType: 'bot', isBot: true, botDifficulty: 'medium', handCount: hand.length, hand }],
    discardPiles: [{ playerId: 'previous', count: 1, topTile: visibleDiscard }],
    lastAction: { type: 'discardTile', playerId: 'previous', tileId: visibleDiscard.id, turnNumber: 1, message: '' },
    viewerPlayerId: 'bot',
    viewerDifficulty: 'medium',
    self: { id: 'bot', name: 'Bot', seatIndex: 0, playerType: 'bot', isBot: true, botDifficulty: 'medium', handCount: hand.length, hand },
    previousDiscard: { playerId: 'previous', count: 1, topTile: visibleDiscard },
  };
}

function tile(color: TileColor, number: TileNumber, id: string): NormalTile {
  return { id, kind: 'number', color, number, copy: 1 };
}
