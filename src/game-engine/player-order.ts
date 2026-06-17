import type { GameState, Player, Tile } from '@/types/game';
import { InvalidGameSetupError } from './errors';

const REQUIRED_PLAYER_COUNT = 4;

export type RelativeTablePositions = Readonly<{
  bottom: Player;
  left: Player;
  top: Player;
  right: Player;
}>;

export type TakeablePreviousDiscard = Readonly<{
  previousPlayerId: string;
  discardPile: readonly Tile[];
  topTile: Tile | null;
  canTake: boolean;
}>;

export function getNextPlayerId(players: readonly Player[], playerId: string): string {
  const index = getPlayerIndex(players, playerId);
  return players[(index + 1) % REQUIRED_PLAYER_COUNT].id;
}

export function getPreviousPlayerId(players: readonly Player[], playerId: string): string {
  const index = getPlayerIndex(players, playerId);
  return players[(index + REQUIRED_PLAYER_COUNT - 1) % REQUIRED_PLAYER_COUNT].id;
}

export function getActivePlayer(state: GameState): Player {
  return getPlayerById(state.players, state.activePlayerId);
}

export function getPlayerById(players: readonly Player[], playerId: string): Player {
  const player = players.find((candidate) => candidate.id === playerId);

  if (!player) {
    throw new InvalidGameSetupError('Player "' + playerId + '" is not part of this game.');
  }

  return player;
}

export function getRelativeTablePositions(players: readonly Player[], viewerPlayerId: string): RelativeTablePositions {
  const bottom = getPlayerById(players, viewerPlayerId);
  const right = getPlayerById(players, getNextPlayerId(players, viewerPlayerId));
  const top = getPlayerById(players, getNextPlayerId(players, right.id));
  const left = getPlayerById(players, getPreviousPlayerId(players, viewerPlayerId));

  return { bottom, left, top, right };
}

export function getTakeablePreviousDiscard(state: GameState, playerId: string): TakeablePreviousDiscard {
  const previousPlayerId = getPreviousPlayerId(state.players, playerId);
  const discardPile = state.discardPiles[previousPlayerId] ?? [];
  const topTile = discardPile.at(-1) ?? null;

  return {
    previousPlayerId,
    discardPile,
    topTile,
    canTake: state.status === 'active' && state.phase === 'waitingForDraw' && state.activePlayerId === playerId && Boolean(topTile),
  };
}

function getPlayerIndex(players: readonly Player[], playerId: string): number {
  if (players.length !== REQUIRED_PLAYER_COUNT) {
    throw new InvalidGameSetupError('Okey requires exactly four players. Received: ' + players.length + '.');
  }

  const index = players.findIndex((player) => player.id === playerId);

  if (index === -1) {
    throw new InvalidGameSetupError('Player "' + playerId + '" is not part of this game.');
  }

  return index;
}
