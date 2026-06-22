import { describe, expect, it } from 'vitest';
import {
  areTableDropTargetsEqual,
  createBotMovementSequence,
  hasPassedDragThreshold,
  resolveTableDrop,
  type DraggedTile,
  type TableDropTarget,
} from '@/lib/table-interaction';
import { createRackLayout, getRackTileIds, moveTileInRack, type RackLayout } from '@/lib/rack-layout';
import { createInitialGameState, createTileSet, discardTile, getPreviousPlayerId } from '@/game-engine';
import type { GameState, IndicatorTile, Tile, TileColor, TileNumber } from '@/types/game';

function createSeededRandom(seed = 7272) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function getHuman(state: GameState) {
  const human = state.players.find((player) => !player.isBot);

  if (!human) {
    throw new Error('Missing human player.');
  }

  return human;
}

function createHumanDrawState(): GameState {
  const state = createInitialGameState({ random: createSeededRandom() });
  const human = getHuman(state);
  const afterFirstDiscard = discardTile(state, human.id, human.hand[0].id);

  return {
    ...afterFirstDiscard,
    activePlayerId: human.id,
    phase: 'waitingForDraw',
  };
}

function createHumanTakeDiscardState(): GameState {
  const drawState = createHumanDrawState();
  const previousPlayerId = getPreviousPlayerId(drawState.players, 'human');
  const [visibleDiscard, ...drawPile] = drawState.drawPile;

  return {
    ...drawState,
    drawPile,
    discardPiles: {
      ...drawState.discardPiles,
      [previousPlayerId]: [visibleDiscard],
    },
  };
}

function sourceDraw(): DraggedTile {
  return { sourceType: 'drawPile', tileId: null, tile: null, originRackPosition: null, isFaceDown: true };
}

function sourceDiscard(tile: Tile): DraggedTile {
  return { sourceType: 'previousDiscard', tileId: tile.id, tile, originRackPosition: null, isFaceDown: false };
}

function sourceRack(tile: Tile): DraggedTile {
  return { sourceType: 'rackTile', tileId: tile.id, tile, originRackPosition: { row: 0, index: 0 }, isFaceDown: false };
}

function moveFirstRackTileToGap(layout: RackLayout): RackLayout {
  const tileId = layout.rows[0].find((candidate): candidate is string => Boolean(candidate));

  if (!tileId) {
    throw new Error('Missing rack tile.');
  }

  return moveTileInRack(layout, tileId, { row: 1, index: 8 });
}

const rackTarget: TableDropTarget = { type: 'rack', position: { row: 1, index: 2 } };

describe('table interaction logic', () => {
  it('distinguishes a tap from a drag by threshold', () => {
    expect(hasPassedDragThreshold({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(false);
    expect(hasPassedDragThreshold({ x: 10, y: 10 }, { x: 20, y: 10 })).toBe(true);
  });

  it('reports equal rack drop targets only when the target slot is unchanged', () => {
    expect(areTableDropTargetsEqual({ type: 'rack', position: { row: 1, index: 8 } }, { type: 'rack', position: { row: 1, index: 8 } })).toBe(true);
    expect(areTableDropTargetsEqual({ type: 'rack', position: { row: 1, index: 8 } }, { type: 'rack', position: { row: 1, index: 9 } })).toBe(false);
    expect(areTableDropTargetsEqual({ type: 'discard' }, { type: 'discard' })).toBe(true);
    expect(areTableDropTargetsEqual({ type: 'discard' }, { type: 'declareWin' })).toBe(false);
  });

  it('accepts draw pile drags only to rack targets', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const layout = createRackLayout(human.hand);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: layout, source: sourceDraw(), target: rackTarget });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('drawToRack');
  });

  it('uses drawTileFromPile for successful draw drops', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: createRackLayout(human.hand), source: sourceDraw(), target: rackTarget });
    const nextHuman = result.game.players.find((player) => player.id === human.id);

    expect(result.applied).toBe(true);
    expect(result.game.drawPile).toHaveLength(state.drawPile.length - 1);
    expect(nextHuman?.hand).toHaveLength(human.hand.length + 1);
  });

  it('does not mutate state when a draw drag is dropped outside the rack', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: createRackLayout(human.hand), source: sourceDraw(), target: { type: 'discard' } });

    expect(result.applied).toBe(false);
    expect(result.game).toBe(state);
  });

  it('keeps the drawn tile hidden in the movement model until arrival', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: createRackLayout(human.hand), source: sourceDraw(), target: rackTarget });

    expect(result.movement?.tile).toBeNull();
    expect(result.movement?.isFaceDown).toBe(true);
    expect(result.movement?.revealsAtEnd).toBe(true);
  });

  it('accepts previous-discard drags only to rack targets', () => {
    const state = createHumanTakeDiscardState();
    const human = getHuman(state);
    const previousPlayerId = getPreviousPlayerId(state.players, human.id);
    const tile = state.discardPiles[previousPlayerId].at(-1);
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceDiscard(tile as Tile),
      target: rackTarget,
    });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('takeDiscardToRack');
  });

  it('uses takePreviousDiscard for successful discard-to-rack drops', () => {
    const state = createHumanTakeDiscardState();
    const human = getHuman(state);
    const previousPlayerId = getPreviousPlayerId(state.players, human.id);
    const tile = state.discardPiles[previousPlayerId].at(-1) as Tile;
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceDiscard(tile),
      target: rackTarget,
    });

    expect(result.game.discardPiles[previousPlayerId]).toHaveLength(0);
    expect(result.game.players.find((player) => player.id === human.id)?.hand.at(-1)?.id).toBe(tile.id);
  });

  it('rejects a discard drag when the tile is not the previous player top discard', () => {
    const state = createHumanTakeDiscardState();
    const human = getHuman(state);
    const otherPlayer = state.players.find((player) => player.id !== human.id && player.id !== getPreviousPlayerId(state.players, human.id));
    const [otherTile, ...drawPile] = state.drawPile;

    if (!otherPlayer || !otherTile) {
      throw new Error('Missing test discard setup.');
    }

    const stateWithOtherDiscard = {
      ...state,
      drawPile,
      discardPiles: {
        ...state.discardPiles,
        [otherPlayer.id]: [otherTile],
      },
    };
    const result = resolveTableDrop({
      state: stateWithOtherDiscard,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceDiscard(otherTile),
      target: rackTarget,
    });

    expect(result.applied).toBe(false);
    expect(result.game).toBe(stateWithOtherDiscard);
  });

  it('rejects previous-discard drops outside the rack', () => {
    const state = createHumanTakeDiscardState();
    const human = getHuman(state);
    const previousPlayerId = getPreviousPlayerId(state.players, human.id);
    const tile = state.discardPiles[previousPlayerId].at(-1) as Tile;
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceDiscard(tile),
      target: { type: 'discard' },
    });

    expect(result.applied).toBe(false);
    expect(result.game).toBe(state);
  });

  it('uses discardTile for rack drops to the discard target', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const tile = human.hand[0];
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: { type: 'discard' },
    });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('discardFromRack');
    expect(result.game.discardPiles[human.id].at(-1)?.id).toBe(tile.id);
    if (!result.applied) {
      throw new Error('Expected discard drop to be applied.');
    }
    expect(result.movement.targetType).toBe('discard');
  });

  it('removes a normally discarded tile from the visual rack layout', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const tile = human.hand[0];
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: { type: 'discard' },
    });

    expect(result.rackLayout.rows.flat()).not.toContain(tile.id);
  });

  it('uses discardTileAndDeclareWin for valid win drops', () => {
    const state = createStateWithHand(createStandardWinTestHand());
    const human = getHuman(state);
    const tile = human.hand.at(-1) as Tile;
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createGroupedWinningRackLayout(human.hand),
      source: sourceRack(tile),
      target: { type: 'declareWin' },
    });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('declareWinFromRack');
    expect(result.game.result?.winnerId).toBe(human.id);
    expect(result.showWinDialog).toBe(true);
  });

  it('rejects invalid win drops without changing state', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const tile = human.hand[0];
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: { type: 'declareWin' },
    });

    expect(result.applied).toBe(false);
    expect(result.game).toBe(state);
  });

  it('reorders rack tiles without changing GameState', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const tile = human.hand[0];
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: rackTarget,
    });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('reorderRack');
    expect(result.game).toBe(state);
    expect(result.rackLayout.rows[1][2]).toBe(tile.id);
  });

  it('reorders rack tiles while a bot is active without changing activePlayerId', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const bot = state.players.find((player) => player.id !== human.id);
    const tile = human.hand[0];

    if (!bot) {
      throw new Error('Missing bot player.');
    }

    const botTurnState: GameState = {
      ...state,
      activePlayerId: bot.id,
      phase: 'waitingForDraw',
    };
    const result = resolveTableDrop({
      state: botTurnState,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: rackTarget,
    });

    expect(result.applied).toBe(true);
    expect(result.action).toBe('reorderRack');
    expect(result.game).toBe(botTurnState);
    expect(result.game.activePlayerId).toBe(bot.id);
    expect(result.rackLayout.rows[1][2]).toBe(tile.id);
  });

  it('keeps manual rack gaps when drawing a tile', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const layout = createRackLayout(human.hand);
    const moved = moveFirstRackTileToGap(layout);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: moved, source: sourceDraw(), target: rackTarget });

    expect(result.applied).toBe(true);
    expect(result.rackLayout.rows[0][0]).toBeNull();
    expect(result.rackLayout.rows[1][8]).toBe(human.hand[0].id);
  });

  it('does not duplicate tiles when adding a drawn tile to the rack', () => {
    const state = createHumanDrawState();
    const human = getHuman(state);
    const result = resolveTableDrop({ state, humanPlayerId: human.id, rackLayout: createRackLayout(human.hand), source: sourceDraw(), target: rackTarget });
    const ids = getRackTileIds(result.rackLayout);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('models pointer cancel as an unchanged rejected state', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const human = getHuman(state);
    const tile = human.hand[0];
    const result = resolveTableDrop({
      state,
      humanPlayerId: human.id,
      rackLayout: createRackLayout(human.hand),
      source: sourceRack(tile),
      target: { type: 'none' },
    });

    expect(result.applied).toBe(false);
    expect(result.game).toBe(state);
  });

  it('creates bot draw animations without hidden tile values', () => {
    const sequence = createBotMovementSequence({ drawSource: 'drawPile', takenTile: null, discardTile: null, declaresWin: false });

    expect(sequence[0].tile).toBeNull();
    expect(sequence[0].isFaceDown).toBe(true);
  });

  it('keeps bot discard animations face down until the public discard appears', () => {
    const sequence = createBotMovementSequence({ drawSource: null, takenTile: null, discardTile: t('blue', 3), declaresWin: false });

    expect(sequence[0].tile).toBeNull();
    expect(sequence[0].isFaceDown).toBe(true);
    expect(sequence[0].revealsAtEnd).toBe(true);
  });

  it('allows bot open-discard take animations to show the public tile', () => {
    const tile = t('yellow', 7);
    const sequence = createBotMovementSequence({ drawSource: 'previousDiscard', takenTile: tile, discardTile: null, declaresWin: false });

    expect(sequence[0].tile?.id).toBe(tile.id);
    expect(sequence[0].isFaceDown).toBe(false);
  });

  it('shortens animation parameters for reduced motion', () => {
    const normal = createBotMovementSequence({ drawSource: 'drawPile', takenTile: null, discardTile: null, declaresWin: false });
    const reduced = createBotMovementSequence({ drawSource: 'drawPile', takenTile: null, discardTile: null, declaresWin: false, reducedMotion: true });

    expect(reduced[0].durationMs).toBeLessThan(normal[0].durationMs);
  });
});

function createStateWithHand(hand: readonly Tile[]): GameState {
  const game = createInitialGameState({ random: createSeededRandom() });
  const tiles = createTileSet();
  const indicatorTile = findCanonicalTile(tiles, t('red', 5)) as IndicatorTile;
  const normalizedHand = hand.map((candidate) => findCanonicalTile(tiles, candidate));
  const assignedTileIds = new Set([indicatorTile.id, ...normalizedHand.map((candidate) => candidate.id)]);

  return {
    ...game,
    phase: 'waitingForDiscard',
    activePlayerId: 'human',
    indicatorTile,
    okeyTile: { color: 'red', number: 6 },
    players: game.players.map((player) => (player.id === 'human' ? { ...player, hand: normalizedHand } : { ...player, hand: [] })),
    drawPile: tiles.filter((candidate) => !assignedTileIds.has(candidate.id)),
    discardPiles: Object.fromEntries(game.players.map((player) => [player.id, []])),
  };
}

function findCanonicalTile(tiles: readonly Tile[], candidate: Tile): Tile {
  const matchingTile = tiles.find(
    (tile) =>
      tile.kind === candidate.kind &&
      tile.copy === candidate.copy &&
      (tile.kind !== 'number' || (candidate.kind === 'number' && tile.color === candidate.color && tile.number === candidate.number)),
  );

  if (!matchingTile) {
    throw new Error('Missing canonical tile for test fixture.');
  }

  return matchingTile;
}

function createStandardWinTestHand(): readonly Tile[] {
  return [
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
    t('yellow', 13, 1, 'test-discard-standard'),
  ];
}

function createGroupedWinningRackLayout(hand: readonly Tile[]) {
  return {
    rows: [hand.slice(0, 10).map((tile) => tile.id), hand.slice(10).map((tile) => tile.id)] as [string[], string[]],
    groupBoundaries: [[3, 6], [4]] as [number[], number[]],
  };
}

function t(color: TileColor, number: TileNumber, copy = 1, id = 'test-' + color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}
