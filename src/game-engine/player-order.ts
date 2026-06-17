import type { GameState, Player } from '@/types/game';
import { InvalidGameSetupError } from './errors';

const REQUIRED_PLAYER_COUNT = 4;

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
