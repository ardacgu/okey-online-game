import { describe, expect, it } from 'vitest';
import { evaluateHandPotential } from '@/bots/evaluation';
import type { OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';

const okeyTile: OkeyTile = { color: 'red', number: 6 };

function t(color: TileColor, number: TileNumber, copy = 1, id = 'tile-' + color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function joker(copy = 1): Tile {
  return { id: 'joker-' + copy, kind: 'false-joker', copy: copy as 1 | 2 };
}

describe('evaluateHandPotential', () => {
  it('scores a complete run as a useful meld', () => {
    const evaluation = evaluateHandPotential([t('blue', 2), t('blue', 3), t('blue', 4)], okeyTile);

    expect(evaluation.completeMelds.some((meld) => meld.type === 'run')).toBe(true);
    expect(evaluation.score).toBeGreaterThan(0);
  });

  it('scores a complete group as a useful meld', () => {
    const evaluation = evaluateHandPotential([t('red', 8), t('blue', 8), t('black', 8)], okeyTile);

    expect(evaluation.completeMelds.some((meld) => meld.type === 'group')).toBe(true);
  });

  it('selects only one complete meld when candidate melds overlap', () => {
    const overlapping = evaluateHandPotential([t('blue', 5), t('blue', 6), t('blue', 7), t('blue', 8)], okeyTile);
    const separate = evaluateHandPotential(
      [t('red', 1), t('red', 2), t('red', 3), t('blue', 8), t('blue', 9), t('blue', 10)],
      okeyTile,
    );

    expect(overlapping.completeMelds).toHaveLength(1);
    expect(overlapping.completeMelds[0].size).toBe(4);
    expect(separate.completeMelds).toHaveLength(2);
    expect(separate.score).toBeGreaterThan(overlapping.score);
  });

  it('keeps a complete run stronger than a partial run', () => {
    const partial = evaluateHandPotential([t('blue', 5), t('blue', 6)], okeyTile);
    const complete = evaluateHandPotential([t('blue', 5), t('blue', 6), t('blue', 7)], okeyTile);

    expect(partial.nearRunCount).toBe(1);
    expect(complete.completeMelds.some((meld) => meld.type === 'run')).toBe(true);
    expect(complete.score).toBeGreaterThan(partial.score);
  });

  it('values a longer complete run more than a shorter complete run', () => {
    const shortRun = evaluateHandPotential([t('blue', 5), t('blue', 6), t('blue', 7)], okeyTile);
    const longRun = evaluateHandPotential([t('blue', 5), t('blue', 6), t('blue', 7), t('blue', 8), t('blue', 9)], okeyTile);

    expect(longRun.completeMelds.some((meld) => meld.type === 'run' && meld.size === 5)).toBe(true);
    expect(longRun.score).toBeGreaterThan(shortRun.score);
  });

  it('keeps a complete group stronger than a two-color group potential', () => {
    const partial = evaluateHandPotential([t('red', 7), t('blue', 7)], okeyTile);
    const complete = evaluateHandPotential([t('red', 7), t('blue', 7), t('black', 7)], okeyTile);

    expect(partial.pairCount).toBe(1);
    expect(partial.nearGroupCount).toBe(1);
    expect(complete.completeMelds.some((meld) => meld.type === 'group')).toBe(true);
    expect(complete.score).toBeGreaterThan(partial.score);
  });

  it('does not let an exact duplicate extend a complete group', () => {
    const evaluation = evaluateHandPotential([t('red', 7, 1), t('blue', 7), t('black', 7), t('red', 7, 2)], okeyTile);

    expect(evaluation.completeMelds).toHaveLength(1);
    expect(evaluation.completeMelds[0].size).toBe(3);
    expect(evaluation.tiles.find((tile) => tile.tileId === 'tile-red-7-2')?.reasons).not.toContain('complete-meld');
  });

  it('gives true okey tiles a high retention score', () => {
    const okey = t('red', 6);
    const evaluation = evaluateHandPotential([okey, t('blue', 2), t('yellow', 11)], okeyTile);
    const tile = evaluation.tiles.find((candidate) => candidate.tileId === okey.id);

    expect(tile?.retentionScore).toBeGreaterThan(30);
    expect(tile?.reasons).toContain('okey');
  });

  it('treats false jokers as natural okey identities', () => {
    const evaluation = evaluateHandPotential([joker(), t('blue', 2), t('yellow', 11)], okeyTile);

    expect(evaluation.falseJokerCount).toBe(1);
    expect(evaluation.score).toBeGreaterThan(0);
  });

  it('recognizes near runs', () => {
    const evaluation = evaluateHandPotential([t('black', 4), t('black', 5), t('yellow', 12)], okeyTile);

    expect(evaluation.nearRunCount).toBeGreaterThan(0);
  });

  it('recognizes near groups', () => {
    const evaluation = evaluateHandPotential([t('black', 4), t('yellow', 4), t('red', 12)], okeyTile);

    expect(evaluation.nearGroupCount).toBeGreaterThan(0);
  });

  it('counts same-number different-color group potential', () => {
    const evaluation = evaluateHandPotential([t('black', 4, 1), t('blue', 4, 1), t('red', 12)], okeyTile);

    expect(evaluation.pairCount).toBe(1);
  });

  it('does not count exact duplicates as group potential', () => {
    const evaluation = evaluateHandPotential([t('black', 4, 1), t('black', 4, 2), t('red', 12)], okeyTile);

    expect(evaluation.pairCount).toBe(0);
  });

  it('marks a standard winning hand', () => {
    const evaluation = evaluateHandPotential(
      [
        t('red', 1),
        t('blue', 1),
        t('black', 1),
        t('red', 2),
        t('red', 3),
        t('red', 4),
        t('blue', 5),
        t('blue', 6),
        t('blue', 7),
        t('blue', 8),
        t('red', 9),
        t('blue', 9, 2),
        t('black', 9),
        t('yellow', 9),
      ],
      okeyTile,
    );

    expect(evaluation.isWinning).toBe(true);
    expect(evaluation.score).toBeGreaterThan(900);
  });

  it('is deterministic for the same hand', () => {
    const hand = [t('blue', 1), t('blue', 2), t('blue', 3), t('yellow', 13)];

    expect(evaluateHandPotential(hand, okeyTile)).toEqual(evaluateHandPotential(hand, okeyTile));
  });

  it('assigns singleton tiles a higher discard priority', () => {
    const evaluation = evaluateHandPotential([t('blue', 1), t('blue', 2), t('blue', 3), t('yellow', 13)], okeyTile);
    const singleton = evaluation.tiles.find((tile) => tile.tileId === 'tile-yellow-13-1');
    const connected = evaluation.tiles.find((tile) => tile.tileId === 'tile-blue-2-1');

    expect(singleton?.discardPriority).toBeGreaterThan(connected?.discardPriority ?? 0);
  });
});
