import type { DealResult, Player, Tile } from '@/types/game';
import { InvalidGameSetupError } from './errors';

const REQUIRED_PLAYER_COUNT = 4;
const STARTING_PLAYER_HAND_SIZE = 15;
const OTHER_PLAYER_HAND_SIZE = 14;
const REQUIRED_TILE_COUNT = STARTING_PLAYER_HAND_SIZE + OTHER_PLAYER_HAND_SIZE * (REQUIRED_PLAYER_COUNT - 1);

export function dealTiles(tiles: readonly Tile[], players: readonly Player[], startingPlayerId: string): DealResult {
  if (players.length !== REQUIRED_PLAYER_COUNT) {
    throw new InvalidGameSetupError('Okey requires exactly four players. Received: ' + players.length + '.');
  }

  const startingPlayerIndex = players.findIndex((player) => player.id === startingPlayerId);

  if (startingPlayerIndex === -1) {
    throw new InvalidGameSetupError('Starting player "' + startingPlayerId + '" is not part of this game.');
  }

  if (tiles.length < REQUIRED_TILE_COUNT) {
    throw new InvalidGameSetupError(
      'At least ' + REQUIRED_TILE_COUNT + ' tiles are required to deal a round. Received: ' + tiles.length + '.',
    );
  }

  let cursor = 0;
  const dealtPlayers = players.map((player, index) => {
    const handSize = index === startingPlayerIndex ? STARTING_PLAYER_HAND_SIZE : OTHER_PLAYER_HAND_SIZE;
    const hand = tiles.slice(cursor, cursor + handSize);
    cursor += handSize;

    return {
      ...player,
      hand,
    };
  });

  return {
    players: dealtPlayers,
    drawPile: tiles.slice(cursor),
  };
}
