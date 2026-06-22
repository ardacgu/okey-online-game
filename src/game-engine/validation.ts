import { TILE_COLORS, type GamePhase, type GameState, type GameStatus, type Tile } from '@/types/game';
import { InvalidGameStateError } from './errors';
import { calculateOkeyTile } from './okey';
import { createTileSet } from './tiles';

const validPhases = new Set<GamePhase>(['waitingForDraw', 'waitingForDiscard', 'finished']);
const validStatuses = new Set<GameStatus>(['active', 'finished']);
const expectedTileIds = new Set(createTileSet().map((tile) => tile.id));
const expectedTileCount = expectedTileIds.size;

export function validateGameState(state: GameState): void {
  assertExactlyFourPlayers(state);
  assertUniquePlayerIds(state);
  assertPlayerExists(state, state.activePlayerId, 'Active player');
  assertPlayerExists(state, state.startingPlayerId, 'Starting player');
  assertValidPhaseAndStatus(state);
  assertValidTurnAndRevision(state);
  assertDiscardPilesBelongToPlayers(state);
  assertValidIndicatorAndOkey(state);
  assertCompleteTileInventory(state);
  assertTraceableHandSizes(state);
}

function assertExactlyFourPlayers(state: GameState): void {
  if (state.players.length !== 4) {
    throw new InvalidGameStateError('A valid Okey state must contain exactly four players.');
  }
}

function assertUniquePlayerIds(state: GameState): void {
  const ids = state.players.map((player) => player.id);
  if (new Set(ids).size !== ids.length) {
    throw new InvalidGameStateError('Player IDs must be unique.');
  }
}

function assertPlayerExists(state: GameState, playerId: string, label: string): void {
  if (!state.players.some((player) => player.id === playerId)) {
    throw new InvalidGameStateError(label + ' "' + playerId + '" does not exist.');
  }
}

function assertValidPhaseAndStatus(state: GameState): void {
  if (!validPhases.has(state.phase)) {
    throw new InvalidGameStateError('Invalid game phase: "' + state.phase + '".');
  }

  if (!validStatuses.has(state.status)) {
    throw new InvalidGameStateError('Invalid game status: "' + state.status + '".');
  }

  if (state.status === 'finished' && state.phase !== 'finished') {
    throw new InvalidGameStateError('A finished game must use the finished phase.');
  }

  if (state.phase === 'finished' && state.status !== 'finished') {
    throw new InvalidGameStateError('The finished phase requires finished status.');
  }

  if (state.status === 'active' && state.result !== null) {
    throw new InvalidGameStateError('An active game cannot already contain a result.');
  }

  if (state.finishReason === 'declaredWin' && state.result === null) {
    throw new InvalidGameStateError('A declared win must include a game result.');
  }
}

function assertValidTurnAndRevision(state: GameState): void {
  if (!Number.isInteger(state.turnNumber) || state.turnNumber < 1) {
    throw new InvalidGameStateError('Turn number must be a positive integer.');
  }

  if (!Number.isInteger(state.revision) || state.revision < 1) {
    throw new InvalidGameStateError('Revision must be a positive integer.');
  }
}

function assertDiscardPilesBelongToPlayers(state: GameState): void {
  const playerIds = new Set(state.players.map((player) => player.id));

  for (const playerId of Object.keys(state.discardPiles)) {
    if (!playerIds.has(playerId)) {
      throw new InvalidGameStateError('Discard pile belongs to unknown player "' + playerId + '".');
    }
  }
}

function assertValidIndicatorAndOkey(state: GameState): void {
  if (state.indicatorTile.kind !== 'number') {
    throw new InvalidGameStateError('Indicator tile must be a number tile.');
  }

  if (!TILE_COLORS.includes(state.indicatorTile.color)) {
    throw new InvalidGameStateError('Indicator tile uses an invalid color.');
  }

  if (state.indicatorTile.number < 1 || state.indicatorTile.number > 13) {
    throw new InvalidGameStateError('Indicator tile number must be between 1 and 13.');
  }

  const expectedOkey = calculateOkeyTile(state.indicatorTile);
  if (expectedOkey.color !== state.okeyTile.color || expectedOkey.number !== state.okeyTile.number) {
    throw new InvalidGameStateError('Okey tile does not match the indicator tile.');
  }
}

function assertCompleteTileInventory(state: GameState): void {
  const locations = new Map<string, string>();
  const addTile = (tile: Tile, location: string) => {
    if (!expectedTileIds.has(tile.id)) {
      throw new InvalidGameStateError('Unknown tile "' + tile.id + '" at ' + location + '.');
    }

    const existingLocation = locations.get(tile.id);

    if (existingLocation) {
      throw new InvalidGameStateError(
        'Duplicate tile "' + tile.id + '" appears in multiple locations: ' + existingLocation + ' and ' + location + '.',
      );
    }

    locations.set(tile.id, location);
  };

  addTile(state.indicatorTile, 'indicator');
  state.drawPile.forEach((tile, index) => addTile(tile, 'drawPile[' + index + ']'));

  for (const player of state.players) {
    player.hand.forEach((tile, index) => addTile(tile, 'hand[' + player.id + '][' + index + ']'));
    (state.discardPiles[player.id] ?? []).forEach((tile, index) =>
      addTile(tile, 'discardPile[' + player.id + '][' + index + ']'),
    );
  }

  for (const tileId of expectedTileIds) {
    if (!locations.has(tileId)) {
      throw new InvalidGameStateError('Missing tile "' + tileId + '" from the game state inventory.');
    }
  }

  if (locations.size !== expectedTileCount) {
    throw new InvalidGameStateError(
      'Invalid tile inventory count: expected ' + expectedTileCount + ', received ' + locations.size + '.',
    );
  }
}

function assertTraceableHandSizes(state: GameState): void {
  for (const player of state.players) {
    if (player.hand.length < 0 || player.hand.length > 16) {
      throw new InvalidGameStateError('Player "' + player.id + '" has an implausible hand size.');
    }
  }

  const activePlayer = state.players.find((player) => player.id === state.activePlayerId);

  if (!activePlayer) {
    return;
  }

  if (state.status === 'active' && state.phase === 'waitingForDiscard' && activePlayer.hand.length < 1) {
    throw new InvalidGameStateError('The active player must have a tile to discard.');
  }
}
