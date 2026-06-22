import { describe, expect, it } from 'vitest';
import {
  InvalidGameActionError,
  createInitialGameState,
  discardTile,
  drawTileFromPile,
  getNextPlayerId,
  getPreviousPlayerId,
  getRelativeTablePositions,
  takePreviousDiscard,
  validateGameState,
} from '@/game-engine';

function createSeededRandom(seed = 12345) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function createStateAfterFirstDiscard() {
  const state = createInitialGameState({ random: createSeededRandom() });
  const startingPlayer = state.players.find((player) => player.id === state.startingPlayerId);

  if (!startingPlayer) {
    throw new Error('Missing starting player in test state.');
  }

  return discardTile(state, startingPlayer.id, startingPlayer.hand[0].id);
}

describe('createInitialGameState', () => {
  it('creates a valid initial game state', () => {
    const state = createInitialGameState({ random: createSeededRandom() });

    expect(() => validateGameState(state)).not.toThrow();
    expect(state.players).toHaveLength(4);
    expect(state.status).toBe('active');
    expect(state.indicatorTile.kind).toBe('number');
    expect(state.finishReason).toBeNull();
  });

  it('starts with the starting player in the discard phase', () => {
    const state = createInitialGameState({ random: createSeededRandom() });

    expect(state.activePlayerId).toBe(state.startingPlayerId);
    expect(state.phase).toBe('waitingForDiscard');
  });

  it('deals correct initial hand sizes', () => {
    const state = createInitialGameState({ random: createSeededRandom() });

    for (const player of state.players) {
      expect(player.hand).toHaveLength(player.id === state.startingPlayerId ? 15 : 14);
    }
  });
});

describe('player order', () => {
  it('returns the next player cyclically', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const lastPlayer = state.players.at(-1);

    expect(lastPlayer).toBeDefined();
    expect(getNextPlayerId(state.players, lastPlayer?.id ?? '')).toBe(state.players[0].id);
  });

  it('returns the previous player cyclically', () => {
    const state = createInitialGameState({ random: createSeededRandom() });

    expect(getPreviousPlayerId(state.players, state.players[0].id)).toBe(state.players[3].id);
  });

  it('maps the human previous player to the left table position', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const positions = getRelativeTablePositions(state.players, 'human');

    expect(getPreviousPlayerId(state.players, 'human')).toBe('opponent-left');
    expect(positions.left.id).toBe('opponent-left');
    expect(positions.right.id).toBe('opponent-right');
    expect(positions.top.id).toBe('opponent-top');
  });
});

describe('drawTileFromPile', () => {
  it('draws a tile for the active player', () => {
    const state = createStateAfterFirstDiscard();
    const activePlayer = state.players.find((player) => player.id === state.activePlayerId);
    const nextState = drawTileFromPile(state, state.activePlayerId);
    const nextActivePlayer = nextState.players.find((player) => player.id === state.activePlayerId);

    expect(nextState.phase).toBe('waitingForDiscard');
    expect(nextState.drawPile).toHaveLength(state.drawPile.length - 1);
    expect(nextActivePlayer?.hand).toHaveLength((activePlayer?.hand.length ?? 0) + 1);
  });

  it('rejects drawing by the wrong player', () => {
    const state = createStateAfterFirstDiscard();
    const wrongPlayer = state.players.find((player) => player.id !== state.activePlayerId);

    expect(() => drawTileFromPile(state, wrongPlayer?.id ?? '')).toThrow(InvalidGameActionError);
  });

  it('rejects double drawing in the same turn', () => {
    const state = createStateAfterFirstDiscard();
    const corruptedState = {
      ...state,
      lastAction: {
        type: 'drawFromPile' as const,
        playerId: state.activePlayerId,
        tileId: state.drawPile[0].id,
        turnNumber: state.turnNumber,
        message: 'Already drew.',
      },
    };

    expect(() => drawTileFromPile(corruptedState, state.activePlayerId)).toThrow(InvalidGameActionError);
  });

  it('does not mutate the input state', () => {
    const state = createStateAfterFirstDiscard();
    const drawPileIds = state.drawPile.map((tile) => tile.id);
    const playerHands = state.players.map((player) => player.hand.map((tile) => tile.id));

    drawTileFromPile(state, state.activePlayerId);

    expect(state.drawPile.map((tile) => tile.id)).toEqual(drawPileIds);
    expect(state.players.map((player) => player.hand.map((tile) => tile.id))).toEqual(playerHands);
  });

  it('finishes the game when the draw pile is empty', () => {
    const state = createStateAfterFirstDiscard();
    const emptyDrawPileState = {
      ...state,
      drawPile: [],
      discardPiles: {
        ...state.discardPiles,
        [state.activePlayerId]: [...(state.discardPiles[state.activePlayerId] ?? []), ...state.drawPile],
      },
    };
    const nextState = drawTileFromPile(emptyDrawPileState, state.activePlayerId);

    expect(nextState.status).toBe('finished');
    expect(nextState.phase).toBe('finished');
    expect(nextState.finishReason).toBe('drawPileEmpty');
  });
});

describe('takePreviousDiscard', () => {
  it('takes the previous player discard', () => {
    const state = createStateAfterFirstDiscard();
    const activePlayer = state.players.find((player) => player.id === state.activePlayerId);
    const previousPlayerId = getPreviousPlayerId(state.players, state.activePlayerId);
    const previousDiscard = state.discardPiles[previousPlayerId].at(-1);
    const nextState = takePreviousDiscard(state, state.activePlayerId);
    const nextActivePlayer = nextState.players.find((player) => player.id === state.activePlayerId);

    expect(nextState.phase).toBe('waitingForDiscard');
    expect(nextActivePlayer?.hand).toHaveLength((activePlayer?.hand.length ?? 0) + 1);
    expect(nextActivePlayer?.hand.at(-1)?.id).toBe(previousDiscard?.id);
    expect(nextState.discardPiles[previousPlayerId]).toHaveLength(0);
  });

  it('lets the bottom human take exactly the top discard from the left player', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const previousPlayerId = getPreviousPlayerId(state.players, 'human');
    const [leftTopDiscard, buriedLeftDiscard, ...drawPile] = state.drawPile;
    const humanTileMovedToDiscard = state.players.find((player) => player.id === 'human')?.hand.at(-1);

    if (!leftTopDiscard || !buriedLeftDiscard || !humanTileMovedToDiscard) {
      throw new Error('Missing tiles for controlled discard test state.');
    }

    const controlledState = {
      ...state,
      activePlayerId: 'human',
      phase: 'waitingForDraw' as const,
      drawPile,
      discardPiles: {
        ...state.discardPiles,
        human: [humanTileMovedToDiscard],
        [previousPlayerId]: [buriedLeftDiscard, leftTopDiscard],
      },
      players: state.players.map((player) => (player.id === 'human' ? { ...player, hand: player.hand.slice(0, 14) } : player)),
    };

    expect(previousPlayerId).toBe('opponent-left');

    const nextState = takePreviousDiscard(controlledState, 'human');
    const nextHuman = nextState.players.find((player) => player.id === 'human');

    expect(nextHuman?.hand).toHaveLength(15);
    expect(nextHuman?.hand.filter((tile) => tile.id === leftTopDiscard.id)).toHaveLength(1);
    expect(nextState.discardPiles[previousPlayerId].map((tile) => tile.id)).toEqual([buriedLeftDiscard.id]);
    expect(nextState.phase).toBe('waitingForDiscard');
    expect(() => drawTileFromPile(nextState, 'human')).toThrow(InvalidGameActionError);
  });

  it('rejects an empty previous discard pile', () => {
    const state = createStateAfterFirstDiscard();
    const previousPlayerId = getPreviousPlayerId(state.players, state.activePlayerId);
    const stateWithoutPreviousDiscard = {
      ...state,
      drawPile: [...state.discardPiles[previousPlayerId], ...state.drawPile],
      discardPiles: {
        ...state.discardPiles,
        [previousPlayerId]: [],
      },
    };

    expect(() => takePreviousDiscard(stateWithoutPreviousDiscard, state.activePlayerId)).toThrow(InvalidGameActionError);
  });
});

describe('discardTile', () => {
  it('discards exactly the selected tile', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const player = state.players.find((candidate) => candidate.id === state.activePlayerId);
    const tile = player?.hand[2];
    const nextState = discardTile(state, state.activePlayerId, tile?.id ?? '');

    expect(nextState.discardPiles[state.activePlayerId].at(-1)?.id).toBe(tile?.id);
    expect(nextState.players.find((candidate) => candidate.id === state.activePlayerId)?.hand).toHaveLength(14);
  });

  it('rejects a missing tile', () => {
    const state = createInitialGameState({ random: createSeededRandom() });

    expect(() => discardTile(state, state.activePlayerId, 'missing-tile')).toThrow();
  });

  it('rejects discarding in the wrong phase', () => {
    const state = createStateAfterFirstDiscard();
    const player = state.players.find((candidate) => candidate.id === state.activePlayerId);

    expect(() => discardTile(state, state.activePlayerId, player?.hand[0].id ?? '')).toThrow(InvalidGameActionError);
  });

  it('changes the active player and increments turn number', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const player = state.players.find((candidate) => candidate.id === state.activePlayerId);
    const expectedNextPlayerId = getNextPlayerId(state.players, state.activePlayerId);
    const nextState = discardTile(state, state.activePlayerId, player?.hand[0].id ?? '');

    expect(nextState.activePlayerId).toBe(expectedNextPlayerId);
    expect(nextState.turnNumber).toBe(state.turnNumber + 1);
    expect(nextState.lastAction).toMatchObject({
      type: 'discardTile',
      playerId: state.activePlayerId,
      tileId: player?.hand[0].id,
    });
  });

  it('rejects actions after the game is finished', () => {
    const state = createStateAfterFirstDiscard();
    const finishedState = drawTileFromPile(
      {
        ...state,
        drawPile: [],
        discardPiles: {
          ...state.discardPiles,
          [state.activePlayerId]: [...(state.discardPiles[state.activePlayerId] ?? []), ...state.drawPile],
        },
      },
      state.activePlayerId,
    );

    expect(() => drawTileFromPile(finishedState, finishedState.activePlayerId)).toThrow(InvalidGameActionError);
  });
});

describe('validateGameState', () => {
  it('counts the separately stored indicator as part of the complete tile inventory', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const playableTileIds = [
      ...state.players.flatMap((player) => player.hand.map((tile) => tile.id)),
      ...state.drawPile.map((tile) => tile.id),
      ...Object.values(state.discardPiles).flatMap((pile) => pile.map((tile) => tile.id)),
    ];

    expect(playableTileIds).toHaveLength(105);
    expect(playableTileIds).not.toContain(state.indicatorTile.id);
    expect(() => validateGameState(state)).not.toThrow();
  });

  it('keeps tile IDs unique after multiple actions', () => {
    const state = createStateAfterFirstDiscard();
    const afterDraw = drawTileFromPile(state, state.activePlayerId);
    const activePlayer = afterDraw.players.find((player) => player.id === afterDraw.activePlayerId);
    const afterDiscard = discardTile(afterDraw, afterDraw.activePlayerId, activePlayer?.hand[0].id ?? '');

    expect(() => validateGameState(afterDiscard)).not.toThrow();
  });

  it('detects duplicate tile IDs', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const player = state.players[0];
    const duplicateTile = player.hand[0];
    const corruptedState = {
      ...state,
      players: state.players.map((candidate) =>
        candidate.id === player.id ? { ...candidate, hand: [...candidate.hand, duplicateTile] } : candidate,
      ),
    };

    expect(() => validateGameState(corruptedState)).toThrow(/duplicate tile/i);
  });

  it('detects a tile in multiple locations', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const corruptedState = {
      ...state,
      drawPile: [state.players[0].hand[0], ...state.drawPile],
    };

    expect(() => validateGameState(corruptedState)).toThrow(/duplicate tile/i);
  });

  it('detects a missing tile ID', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const corruptedState = {
      ...state,
      drawPile: state.drawPile.slice(1),
    };

    expect(() => validateGameState(corruptedState)).toThrow(/missing tile/i);
  });

  it('detects an unknown tile ID', () => {
    const state = createInitialGameState({ random: createSeededRandom() });
    const unknownTile = {
      id: 'unknown-tile',
      kind: 'number' as const,
      color: 'red' as const,
      number: 1 as const,
      copy: 1 as const,
    };
    const corruptedState = {
      ...state,
      drawPile: [...state.drawPile, unknownTile],
    };

    expect(() => validateGameState(corruptedState)).toThrow(/unknown tile/i);
  });
});
