import type { GameActionSummary, GameResult, GameState, Player, Tile } from '@/types/game';
import { calculateOkeyTile } from './okey';
import { getNextPlayerId, getPlayerById, getPreviousPlayerId } from './player-order';
import { type RandomSource, shuffleTiles } from './shuffle';
import { createTileSet } from './tiles';
import { dealTiles } from './deal';
import { InvalidGameActionError, InvalidGameSetupError, InvalidTileError } from './errors';
import { validateGameState } from './validation';
import { findWinningArrangement } from './winning';
import { assertVisibleWinningArrangement } from './visible-winning';
import { isOkeyTile } from './tile-identity';
import type { RackLayout } from '@/lib/rack-layout';

export type CreateInitialGameStateOptions = Readonly<{
  players?: readonly Player[];
  startingPlayerId?: string;
  random?: RandomSource;
}>;

const defaultPlayers: readonly Player[] = [
  { id: 'human', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
  { id: 'opponent-left', name: 'Mira', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'easy', hand: [] },
  { id: 'opponent-top', name: 'Emir', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
  { id: 'opponent-right', name: 'Leyla', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: 'hard', hand: [] },
];

export function createInitialGameState(options: CreateInitialGameStateOptions = {}): GameState {
  const players = normalizePlayers(options.players ?? defaultPlayers);
  const startingPlayerId = options.startingPlayerId ?? players[0].id;
  getPlayerById(players, startingPlayerId);

  const shuffledTiles = shuffleTiles(createTileSet(), options.random);
  const indicatorIndex = shuffledTiles.findIndex((tile) => tile.kind === 'number');

  if (indicatorIndex === -1) {
    throw new InvalidGameSetupError('A valid Okey tile set must include a number tile for the indicator.');
  }

  const indicatorTile = shuffledTiles[indicatorIndex];

  if (indicatorTile.kind !== 'number') {
    throw new InvalidTileError('The selected indicator tile must be a number tile.');
  }

  const tilesForDeal = [
    ...shuffledTiles.slice(0, indicatorIndex),
    ...shuffledTiles.slice(indicatorIndex + 1),
  ];
  const dealResult = dealTiles(tilesForDeal, players, startingPlayerId);
  const initialState: GameState = {
    phase: 'waitingForDiscard',
    status: 'active',
    players: dealResult.players,
    drawPile: dealResult.drawPile,
    discardPiles: createDiscardPiles(players),
    indicatorTile,
    okeyTile: calculateOkeyTile(indicatorTile),
    activePlayerId: startingPlayerId,
    startingPlayerId,
    turnNumber: 1,
    revision: 1,
    finishReason: null,
    result: null,
    lastAction: createActionSummary('initialDeal', startingPlayerId, null, 1, 'Das Spiel wurde ausgeteilt.'),
  };

  validateGameState(initialState);

  return initialState;
}

export function drawTileFromPile(state: GameState, playerId: string): GameState {
  assertCanAct(state, playerId, 'waitingForDraw');

  if (state.lastAction.turnNumber === state.turnNumber && state.lastAction.playerId === playerId) {
    if (state.lastAction.type === 'drawFromPile' || state.lastAction.type === 'takePreviousDiscard') {
      throw new InvalidGameActionError('A player cannot draw twice in the same turn.');
    }
  }

  if (state.drawPile.length === 0) {
    return finishGame(state, playerId, 'Der Ziehstapel ist leer. Das Spiel endet ohne Gewinner.');
  }

  const [drawnTile, ...remainingDrawPile] = state.drawPile;
  const nextState: GameState = {
    ...state,
    phase: 'waitingForDiscard',
    drawPile: remainingDrawPile,
    players: replacePlayerHand(state, playerId, [...getPlayerById(state.players, playerId).hand, drawnTile]),
    revision: state.revision + 1,
    lastAction: createActionSummary('drawFromPile', playerId, drawnTile.id, state.turnNumber, 'Ein Stein wurde vom Stapel gezogen.'),
  };

  validateGameState(nextState);

  return nextState;
}

export function takePreviousDiscard(state: GameState, playerId: string): GameState {
  assertCanAct(state, playerId, 'waitingForDraw');

  const previousPlayerId = getPreviousPlayerId(state.players, playerId);
  const previousDiscardPile = state.discardPiles[previousPlayerId] ?? [];
  const takenTile = previousDiscardPile.at(-1);

  if (!takenTile) {
    throw new InvalidGameActionError('The previous player has no discard tile to take.');
  }

  const nextState: GameState = {
    ...state,
    phase: 'waitingForDiscard',
    players: replacePlayerHand(state, playerId, [...getPlayerById(state.players, playerId).hand, takenTile]),
    discardPiles: {
      ...state.discardPiles,
      [previousPlayerId]: previousDiscardPile.slice(0, -1),
    },
    revision: state.revision + 1,
    lastAction: createActionSummary(
      'takePreviousDiscard',
      playerId,
      takenTile.id,
      state.turnNumber,
      'Der letzte Ablagestein wurde aufgenommen.',
    ),
  };

  validateGameState(nextState);

  return nextState;
}

export function discardTile(state: GameState, playerId: string, tileId: string): GameState {
  assertCanAct(state, playerId, 'waitingForDiscard');

  const player = getPlayerById(state.players, playerId);
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);

  if (tileIndex === -1) {
    throw new InvalidTileError('Player "' + playerId + '" does not hold tile "' + tileId + '".');
  }

  const discardedTile = player.hand[tileIndex];
  const nextPlayerId = getNextPlayerId(state.players, playerId);
  const nextHand = [...player.hand.slice(0, tileIndex), ...player.hand.slice(tileIndex + 1)];
  const nextState: GameState = {
    ...state,
    phase: 'waitingForDraw',
    activePlayerId: nextPlayerId,
    turnNumber: state.turnNumber + 1,
    players: replacePlayerHand(state, playerId, nextHand),
    discardPiles: {
      ...state.discardPiles,
      [playerId]: [...(state.discardPiles[playerId] ?? []), discardedTile],
    },
    revision: state.revision + 1,
    lastAction: createActionSummary('discardTile', playerId, tileId, state.turnNumber, 'Ein Stein wurde abgelegt.'),
  };

  validateGameState(nextState);

  return nextState;
}

export function discardTileAndDeclareWin(state: GameState, playerId: string, tileId: string): GameState {
  assertCanAct(state, playerId, 'waitingForDiscard');

  const player = getPlayerById(state.players, playerId);
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);

  if (tileIndex === -1) {
    throw new InvalidTileError('Player "' + playerId + '" does not hold tile "' + tileId + '".');
  }

  const finalDiscardTile = player.hand[tileIndex];
  const winningHand = [...player.hand.slice(0, tileIndex), ...player.hand.slice(tileIndex + 1)];
  const arrangement = findWinningArrangement(winningHand, state.okeyTile);

  if (!arrangement) {
    throw new InvalidGameActionError('The remaining 14 tiles do not form a valid winning hand.');
  }

  const nextHand = winningHand;
  const result: GameResult = {
    winnerId: playerId,
    winType: arrangement.type,
    arrangement,
    finalDiscardTile,
    finalDiscardWasOkey: isOkeyTile(finalDiscardTile, state.okeyTile),
  };
  const nextState: GameState = {
    ...state,
    phase: 'finished',
    status: 'finished',
    players: replacePlayerHand(state, playerId, nextHand),
    discardPiles: {
      ...state.discardPiles,
      [playerId]: [...(state.discardPiles[playerId] ?? []), finalDiscardTile],
    },
    finishReason: 'declaredWin',
    result,
    revision: state.revision + 1,
    lastAction: createActionSummary('declareWin', playerId, tileId, state.turnNumber, 'Ein Gewinn wurde gemeldet.'),
  };

  validateGameState(nextState);

  return nextState;
}

export function discardTileAndDeclareVisibleWin(state: GameState, playerId: string, tileId: string, visibleArrangement: RackLayout): GameState {
  assertCanAct(state, playerId, 'waitingForDiscard');

  const player = getPlayerById(state.players, playerId);
  const tileIndex = player.hand.findIndex((tile) => tile.id === tileId);

  if (tileIndex === -1) {
    throw new InvalidTileError('Player "' + playerId + '" does not hold tile "' + tileId + '".');
  }

  const finalDiscardTile = player.hand[tileIndex];
  const winningHand = [...player.hand.slice(0, tileIndex), ...player.hand.slice(tileIndex + 1)];
  const arrangement = assertVisibleWinningArrangement(winningHand, visibleArrangement, state.okeyTile);
  const result: GameResult = {
    winnerId: playerId,
    winType: 'standard',
    arrangement,
    finalDiscardTile,
    finalDiscardWasOkey: isOkeyTile(finalDiscardTile, state.okeyTile),
  };
  const nextState: GameState = {
    ...state,
    phase: 'finished',
    status: 'finished',
    players: replacePlayerHand(state, playerId, winningHand),
    discardPiles: {
      ...state.discardPiles,
      [playerId]: [...(state.discardPiles[playerId] ?? []), finalDiscardTile],
    },
    finishReason: 'declaredWin',
    result,
    revision: state.revision + 1,
    lastAction: createActionSummary('declareWin', playerId, tileId, state.turnNumber, 'Ein Gewinn wurde gemeldet.'),
  };

  validateGameState(nextState);

  return nextState;
}

function finishGame(state: GameState, playerId: string, message: string): GameState {
  const nextState: GameState = {
    ...state,
    phase: 'finished',
    status: 'finished',
    finishReason: 'drawPileEmpty',
    result: null,
    revision: state.revision + 1,
    lastAction: createActionSummary('finishGame', playerId, null, state.turnNumber, message),
  };

  validateGameState(nextState);

  return nextState;
}

function assertCanAct(state: GameState, playerId: string, phase: GameState['phase']): void {
  validateGameState(state);

  if (state.status === 'finished' || state.phase === 'finished') {
    throw new InvalidGameActionError('The game is already finished and does not accept new actions.');
  }

  if (state.activePlayerId !== playerId) {
    throw new InvalidGameActionError('Only the active player may act. Active player: "' + state.activePlayerId + '".');
  }

  if (state.phase !== phase) {
    throw new InvalidGameActionError('Action is only allowed during phase "' + phase + '". Current phase: "' + state.phase + '".');
  }
}

function normalizePlayers(players: readonly Player[]): readonly Player[] {
  if (players.length !== 4) {
    throw new InvalidGameSetupError('Okey requires exactly four players. Received: ' + players.length + '.');
  }

  return players.map((player, index) => {
    if (player.isBot) {
      return {
        ...player,
        playerType: 'bot',
        botDifficulty: player.botDifficulty ?? 'medium',
        seatIndex: player.seatIndex ?? index,
        hand: [],
      };
    }

    return {
      ...player,
      playerType: 'human',
      isBot: false,
      seatIndex: player.seatIndex ?? index,
      hand: [],
    };
  });
}

function createDiscardPiles(players: readonly Player[]): Record<string, readonly Tile[]> {
  return Object.fromEntries(players.map((player) => [player.id, []]));
}

function replacePlayerHand(state: GameState, playerId: string, hand: readonly Tile[]): readonly Player[] {
  return state.players.map((player) => (player.id === playerId ? { ...player, hand } : player));
}

function createActionSummary(
  type: GameActionSummary['type'],
  playerId: string | null,
  tileId: string | null,
  turnNumber: number,
  message: string,
): GameActionSummary {
  return { type, playerId, tileId, turnNumber, message };
}
