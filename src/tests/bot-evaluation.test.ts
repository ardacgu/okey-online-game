import { describe, expect, it } from 'vitest';
import {
  createBotWinningHandCache,
  getBotWinningHandCacheKey,
  isWinningHandCached,
  evaluateHandPotential,
} from '@/bots/evaluation';
import { chooseDrawSource, evaluateTakeDiscardOutcome } from '@/bots/strategy';
import type { BotGameView } from '@/bots/views';
import type { NormalTile, TileColor, TileNumber } from '@/types/game';

const okeyTile = { color: 'yellow' as const, number: 1 as const };

describe('bot hand evaluation', () => {
  it('uses a turn-local cache for repeated identical winning checks', () => {
    const cache = createBotWinningHandCache();
    const hand = winningHand();
    const directResult = isWinningHandCached(hand, okeyTile);
    const firstCachedResult = isWinningHandCached(hand, okeyTile, cache);
    const secondCachedResult = isWinningHandCached([...hand].reverse(), okeyTile, cache);

    expect(firstCachedResult).toBe(directResult);
    expect(secondCachedResult).toBe(directResult);
    expect(cache.misses).toBe(1);
    expect(cache.hits).toBe(1);
  });

  it('keys winning checks by physical tile IDs and Okey context', () => {
    const hand = winningHand();
    const sameValuesDifferentPhysicalTile = [...hand.slice(0, -1), tile('yellow', 4, 'yellow-4-other')];
    const otherOkeyTile = { color: 'yellow' as const, number: 2 as const };

    expect(getBotWinningHandCacheKey(hand, okeyTile)).not.toBe(getBotWinningHandCacheKey(sameValuesDifferentPhysicalTile, okeyTile));
    expect(getBotWinningHandCacheKey(hand, okeyTile)).not.toBe(getBotWinningHandCacheKey(hand, otherOkeyTile));
  });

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

    expect(before.nearRunCount).toBeGreaterThan(0);
    expect(after.completeMelds.some((meld) => meld.type === 'run')).toBe(true);
    expect(after.score).toBeGreaterThan(before.score);
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], blueThirteen), 'medium').source).toBe('previousDiscard');
  });

  it('takes a visible tile that completes a real meld', () => {
    const redFive = tile('red', 5, 'red-5');
    const redSix = tile('red', 6, 'red-6');
    const redSeven = tile('red', 7, 'red-7');
    const unrelated = tile('blue', 1, 'blue-1');

    expect(chooseDrawSource(view([redFive, redSix, unrelated], redSeven), 'medium').source).toBe('previousDiscard');
  });

  it('does not treat overlapping run candidates as a medium-strength improvement', () => {
    const redFive = tile('red', 5, 'red-5');
    const redSix = tile('red', 6, 'red-6');
    const duplicateRedSix = tile('red', 6, 'red-6-copy');
    const redSeven = tile('red', 7, 'red-7');
    const redEight = tile('red', 8, 'red-8');
    const unrelated = tile('blue', 1, 'blue-1');
    const outcome = evaluateTakeDiscardOutcome([redFive, redSix, redSeven, redEight, unrelated], duplicateRedSix, okeyTile);

    expect(outcome.improvementAfterDiscard).toBeLessThan(14);
    expect(chooseDrawSource(view([redFive, redSix, redSeven, redEight, unrelated], duplicateRedSix), 'medium').source).toBe('drawPile');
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
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const redEleven = tile('red', 11, 'red-11');
    const unrelated = tile('red', 1, 'unrelated');
    const outcome = evaluateTakeDiscardOutcome([blueEleven, blueTwelve, unrelated], redEleven, okeyTile);

    expect(outcome.improvementAfterDiscard).toBeGreaterThanOrEqual(5);
    expect(outcome.improvementAfterDiscard).toBeLessThan(14);
    expect(outcome.bestDiscardTileId).not.toBe(redEleven.id);
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], redEleven), 'medium').source).toBe('drawPile');
    expect(chooseDrawSource(view([blueEleven, blueTwelve, unrelated], redEleven), 'hard').source).toBe('previousDiscard');
  });

  it('lets easy use randomness only after a smaller real improvement survives the simulation', () => {
    const blueEleven = tile('blue', 11, 'blue-11');
    const blueTwelve = tile('blue', 12, 'blue-12');
    const redEleven = tile('red', 11, 'red-11');
    const unrelated = tile('red', 1, 'unrelated');
    const botView = view([blueEleven, blueTwelve, unrelated], redEleven);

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

function winningHand(): readonly NormalTile[] {
  return [
    tile('red', 1, 'red-1'), tile('blue', 1, 'blue-1'), tile('black', 1, 'black-1'),
    tile('red', 2, 'red-2'), tile('blue', 2, 'blue-2'), tile('black', 2, 'black-2'),
    tile('red', 3, 'red-3'), tile('blue', 3, 'blue-3'), tile('black', 3, 'black-3'), tile('yellow', 3, 'yellow-3'),
    tile('red', 4, 'red-4'), tile('blue', 4, 'blue-4'), tile('black', 4, 'black-4'), tile('yellow', 4, 'yellow-4'),
  ];
}
