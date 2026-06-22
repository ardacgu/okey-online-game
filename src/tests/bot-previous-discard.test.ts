import { describe, expect, it } from 'vitest';
import { chooseDrawSource, executeBotTurn } from '@/bots/strategy';
import { createBotGameView } from '@/bots/views';
import { createTileSet, getTakeablePreviousDiscard } from '@/game-engine';
import { createInitialGameState } from '@/game-engine/state';
import { createBotMovementSequence } from '@/lib/table-interaction';
import type { BotDifficulty, GameState, IndicatorTile, NormalTile, Player, Tile, TileColor, TileNumber } from '@/types/game';

type SeatId = 'bot-bottom' | 'bot-right' | 'bot-top' | 'bot-left';

const seatCases: readonly Readonly<{ activeBotId: SeatId; expectedPreviousId: SeatId; label: string }>[] = [
  { activeBotId: 'bot-bottom', expectedPreviousId: 'bot-left', label: 'Bot unten nimmt nur von links' },
  { activeBotId: 'bot-left', expectedPreviousId: 'bot-top', label: 'Bot links nimmt nur von seinem vorherigen Spieler' },
  { activeBotId: 'bot-top', expectedPreviousId: 'bot-right', label: 'Bot oben nimmt nur von seinem vorherigen Spieler' },
  { activeBotId: 'bot-right', expectedPreviousId: 'bot-bottom', label: 'Bot rechts nimmt nur von seinem vorherigen Spieler' },
];

const otherSeatIds: readonly SeatId[] = ['bot-bottom', 'bot-right', 'bot-top', 'bot-left'];

describe('bot previous-discard decisions', () => {
  for (const { activeBotId, expectedPreviousId, label } of seatCases) {
    it(label, () => {
      const state = createControlledBotState({
        activeBotId,
        difficulty: 'hard',
        previousDiscard: helpfulDiscard(),
        otherDiscard: temptingOtherDiscard(),
      });
      const previous = getTakeablePreviousDiscard(state, activeBotId);
      const original = snapshotState(state);
      const result = executeBotTurn(state, activeBotId);

      expect(previous.previousPlayerId).toBe(expectedPreviousId);
      expect(result.decision.draw?.source).toBe('previousDiscard');
      expect(result.decision.draw?.visibleTileId).toBe(helpfulDiscard().id);
      expect(result.state.discardPiles[expectedPreviousId]).toHaveLength(0);
      expect(countTileLocations(result.state, helpfulDiscard().id)).toBe(1);
      expect(result.state.discardPiles[activeBotId]).toHaveLength(1);

      for (const otherId of otherSeatIds.filter((playerId) => playerId !== expectedPreviousId && playerId !== activeBotId)) {
        expect(result.state.discardPiles[otherId]).toHaveLength(1);
        expect(result.state.discardPiles[otherId].at(-1)).toMatchObject({
          color: temptingOtherDiscard().color,
          number: temptingOtherDiscard().number,
        });
      }

      expect(snapshotState(state)).toBe(original);
      expectAllTileIdsUnique(result.state);
    });
  }

  it('medium and hard bots take a clearly helpful previous discard', () => {
    for (const difficulty of ['medium', 'hard'] as const) {
      const state = createControlledBotState({
        activeBotId: 'bot-top',
        difficulty,
        previousDiscard: helpfulDiscard(),
        otherDiscard: uselessDiscard(),
      });
      const view = createBotGameView(state, 'bot-top');

      expect(chooseDrawSource(view, difficulty, () => 0.9)).toMatchObject({
        source: 'previousDiscard',
        visibleTileId: helpfulDiscard().id,
      });
      expect(executeBotTurn(state, 'bot-top').decision.draw?.source).toBe('previousDiscard');
    }
  });

  it('medium and hard bots reject a clearly useless previous discard even when another pile is helpful', () => {
    for (const difficulty of ['medium', 'hard'] as const) {
      const state = createControlledBotState({
        activeBotId: 'bot-top',
        difficulty,
        previousDiscard: uselessDiscard(),
        otherDiscard: helpfulDiscard(),
      });
      const view = createBotGameView(state, 'bot-top');
      const result = executeBotTurn(state, 'bot-top');

      expect(chooseDrawSource(view, difficulty, () => 0)).toMatchObject({
        source: 'drawPile',
        visibleTileId: uselessDiscard().id,
      });
      expect(result.decision.draw?.source).toBe('drawPile');
      expect(result.state.discardPiles[getTakeablePreviousDiscard(state, 'bot-top').previousPlayerId].at(-1)?.id).toBe(uselessDiscard().id);
      expect(getPlayerHand(result.state, 'bot-top').some((tile) => tile.id.startsWith(helpfulDiscard().id))).toBe(false);
    }
  });

  it('uses the draw pile when the previous player has no discard, ignoring other open piles', () => {
    const state = createControlledBotState({
      activeBotId: 'bot-right',
      difficulty: 'hard',
      previousDiscard: null,
      otherDiscard: helpfulDiscard(),
    });
    const result = executeBotTurn(state, 'bot-right');

    expect(createBotGameView(state, 'bot-right').previousDiscard.topTile).toBeNull();
    expect(result.decision.draw?.source).toBe('drawPile');
    expect(result.state.drawPile).toHaveLength(state.drawPile.length - 1);
    expect(getPlayerHand(result.state, 'bot-right').some((tile) => tile.id.startsWith(helpfulDiscard().id))).toBe(false);
  });

  it('lets easy take an obviously helpful previous discard at every random value', () => {
    const state = createControlledBotState({
      activeBotId: 'bot-left',
      difficulty: 'easy',
      previousDiscard: helpfulDiscard(),
      otherDiscard: uselessDiscard(),
    });
    const view = createBotGameView(state, 'bot-left');

    expect(chooseDrawSource(view, 'easy', () => 0).source).toBe('previousDiscard');
    expect(chooseDrawSource(view, 'easy', () => 0.99).source).toBe('previousDiscard');
    expect(executeBotTurn(state, 'bot-left', { random: () => 0 }).decision.draw?.source).toBe('previousDiscard');
    expect(executeBotTurn(state, 'bot-left', { random: () => 0.99 }).decision.draw?.source).toBe('previousDiscard');
  });

  it('uses chooseDrawSource-compatible decisions before executing regular engine actions', () => {
    const state = createControlledBotState({
      activeBotId: 'bot-top',
      difficulty: 'hard',
      previousDiscard: helpfulDiscard(),
      otherDiscard: uselessDiscard(),
    });
    const view = createBotGameView(state, 'bot-top');
    const expectedDecision = chooseDrawSource(view, 'hard', () => 0.4);
    const result = executeBotTurn(state, 'bot-top', { random: () => 0.4 });

    expect(result.decision.draw).toEqual(expectedDecision);
    expect(state.discardPiles['bot-right']).toHaveLength(1);
    expect(result.state.discardPiles['bot-right']).toHaveLength(0);
    expect(result.state.drawPile).toHaveLength(state.drawPile.length);
  });

  it('never both takes an open discard and draws face down in the same bot turn', () => {
    const takeState = createControlledBotState({
      activeBotId: 'bot-top',
      difficulty: 'hard',
      previousDiscard: helpfulDiscard(),
      otherDiscard: uselessDiscard(),
    });
    const drawState = createControlledBotState({
      activeBotId: 'bot-top',
      difficulty: 'hard',
      previousDiscard: uselessDiscard(),
      otherDiscard: helpfulDiscard(),
    });
    const afterTake = executeBotTurn(takeState, 'bot-top');
    const afterDraw = executeBotTurn(drawState, 'bot-top');

    expect(afterTake.decision.draw?.source).toBe('previousDiscard');
    expect(afterTake.state.drawPile).toHaveLength(takeState.drawPile.length);
    expect(afterDraw.decision.draw?.source).toBe('drawPile');
    expect(afterDraw.state.discardPiles[getTakeablePreviousDiscard(drawState, 'bot-top').previousPlayerId]).toHaveLength(1);
    expect(afterDraw.state.drawPile).toHaveLength(drawState.drawPile.length - 1);
  });

  it('always follows draw or take with exactly one discard', () => {
    const state = createControlledBotState({
      activeBotId: 'bot-top',
      difficulty: 'hard',
      previousDiscard: helpfulDiscard(),
      otherDiscard: uselessDiscard(),
    });
    const result = executeBotTurn(state, 'bot-top');

    expect(result.decision.discard?.tileId).toBeTruthy();
    expect(result.state.discardPiles['bot-top']).toHaveLength(1);
    expect(getPlayerHand(result.state, 'bot-top')).toHaveLength(activeHand().length);
    expect(result.state.activePlayerId).not.toBe('bot-top');
  });

  it('keeps BotGameView free of hidden opponent hands and draw-pile order', () => {
    const state = createControlledBotState({
      activeBotId: 'bot-left',
      difficulty: 'hard',
      previousDiscard: helpfulDiscard(),
      otherDiscard: uselessDiscard(),
    });
    const view = createBotGameView(state, 'bot-left');
    const serialized = JSON.stringify(view);

    for (const player of view.players.filter((candidate) => candidate.id !== 'bot-left')) {
      expect('hand' in player).toBe(false);
    }

    expect(view.drawPileCount).toBe(state.drawPile.length);
    expect(serialized).not.toContain(state.drawPile[0].id);
    expect(serialized).not.toContain(getPlayerHand(state, 'bot-top')[0].id);
  });

  it('models bot animations without leaking hidden values', () => {
    const takeSequence = createBotMovementSequence({
      drawSource: 'previousDiscard',
      takenTile: helpfulDiscard(),
      discardTile: activeHand()[0],
      declaresWin: false,
    });
    const drawSequence = createBotMovementSequence({
      drawSource: 'drawPile',
      takenTile: null,
      discardTile: activeHand()[0],
      declaresWin: false,
    });

    expect(takeSequence[0]).toMatchObject({ sourceType: 'previousDiscard', targetType: 'botSeat', tile: helpfulDiscard(), isFaceDown: false });
    expect(takeSequence[1]).toMatchObject({ sourceType: 'botHand', targetType: 'discard', tile: null, isFaceDown: true, revealsAtEnd: true });
    expect(drawSequence[0]).toMatchObject({ sourceType: 'drawPile', targetType: 'botSeat', tile: null, isFaceDown: true });
    expect(drawSequence[1]).toMatchObject({ sourceType: 'botHand', targetType: 'discard', tile: null, isFaceDown: true, revealsAtEnd: true });
  });
});

function createControlledBotState(
  options: Readonly<{
    activeBotId: SeatId;
    difficulty: BotDifficulty;
    previousDiscard: NormalTile | null;
    otherDiscard: NormalTile;
  }>,
): GameState {
  const base = createInitialGameState({
    players: createBotPlayers(options.difficulty),
    startingPlayerId: 'bot-bottom',
    random: () => 0.5,
  });
  const previousPlayerId = previousSeatId(options.activeBotId);
  const availableTiles = createTileSet();
  const takeMatchingTile = (candidate: NormalTile): NormalTile => {
    const tileIndex = availableTiles.findIndex(
      (tile) => tile.kind === 'number' && tile.color === candidate.color && tile.number === candidate.number,
    );
    const tile = availableTiles.splice(tileIndex, 1)[0];

    if (!tile || tile.kind !== 'number') {
      throw new Error('Missing canonical tile for controlled bot test state.');
    }

    return tile;
  };
  const indicatorTile = takeMatchingTile(normalTile('red', 5)) as IndicatorTile;
  const activeHandTiles = activeHand().map(takeMatchingTile);
  const previousDiscard = options.previousDiscard ? takeMatchingTile(options.previousDiscard) : null;
  const discardPiles = Object.fromEntries(
    createBotPlayers(options.difficulty).map((player) => {
      if (player.id === previousPlayerId) {
        return [player.id, previousDiscard ? [previousDiscard] : []];
      }

      if (player.id !== options.activeBotId) {
        return [player.id, [takeMatchingTile(options.otherDiscard)]];
      }

      return [player.id, []];
    }),
  );
  const players = createBotPlayers(options.difficulty).map((player) => ({
    ...player,
    hand: player.id === options.activeBotId ? activeHandTiles : availableTiles.splice(0, 14),
  }));

  return {
    ...base,
    phase: 'waitingForDraw',
    status: 'active',
    activePlayerId: options.activeBotId,
    startingPlayerId: 'bot-bottom',
    indicatorTile,
    okeyTile: { color: 'red', number: 6 },
    drawPile: availableTiles,
    players,
    discardPiles,
    finishReason: null,
    result: null,
    lastAction: {
      type: 'discardTile',
      playerId: previousPlayerId,
      tileId: previousDiscard?.id ?? null,
      turnNumber: 7,
      message: 'Controlled bot test state.',
    },
    turnNumber: 7,
    revision: 11,
  };
}

function createBotPlayers(difficulty: BotDifficulty): readonly Player[] {
  return [
    { id: 'bot-bottom', name: 'Bottom Bot', seatIndex: 0, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'bot-right', name: 'Right Bot', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'bot-top', name: 'Top Bot', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'bot-left', name: 'Left Bot', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
  ];
}

function previousSeatId(playerId: SeatId): SeatId {
  const order: readonly SeatId[] = ['bot-bottom', 'bot-right', 'bot-top', 'bot-left'];
  const index = order.indexOf(playerId);

  return order[(index + order.length - 1) % order.length];
}

function activeHand(): readonly NormalTile[] {
  return [
    normalTile('red', 1),
    normalTile('red', 2),
    normalTile('blue', 5),
    normalTile('black', 7),
    normalTile('yellow', 9),
    normalTile('blue', 11),
    normalTile('black', 3),
    normalTile('yellow', 4),
    normalTile('blue', 8),
    normalTile('black', 10),
    normalTile('blue', 12),
    normalTile('black', 1),
    normalTile('yellow', 6),
  ];
}

function helpfulDiscard(): NormalTile {
  return normalTile('red', 3);
}

function uselessDiscard(): NormalTile {
  return normalTile('black', 13);
}

function temptingOtherDiscard(): NormalTile {
  return normalTile('red', 4);
}

function getPlayerHand(state: GameState, playerId: string): readonly Tile[] {
  return state.players.find((player) => player.id === playerId)?.hand ?? [];
}

function snapshotState(state: GameState): string {
  return JSON.stringify(state);
}

function expectAllTileIdsUnique(state: GameState): void {
  const tileIds = [
    state.indicatorTile.id,
    ...state.drawPile.map((tile) => tile.id),
    ...state.players.flatMap((player) => player.hand.map((tile) => tile.id)),
    ...Object.values(state.discardPiles).flatMap((pile) => pile.map((tile) => tile.id)),
  ];

  expect(new Set(tileIds).size).toBe(tileIds.length);
}

function countTileLocations(state: GameState, tileId: string): number {
  return [
    state.indicatorTile,
    ...state.drawPile,
    ...state.players.flatMap((player) => player.hand),
    ...Object.values(state.discardPiles).flat(),
  ].filter((tile) => tile.id === tileId).length;
}

function normalTile(color: TileColor, number: TileNumber, copy: 1 | 2 = 1): NormalTile {
  return { id: color + '-' + number + '-' + copy, kind: 'number', color, number, copy };
}
