import { describe, expect, it } from 'vitest';
import { InvalidGameSetupError, createTileSet, dealTiles } from '@/game-engine';
import type { Player } from '@/types/game';

const players: readonly Player[] = [
  { id: 'player-1', name: 'Player 1', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
  { id: 'player-2', name: 'Player 2', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'easy', hand: [] },
  { id: 'player-3', name: 'Player 3', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
  { id: 'player-4', name: 'Player 4', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: 'hard', hand: [] },
];

describe('dealTiles', () => {
  it('deals tiles to exactly four players', () => {
    const result = dealTiles(createTileSet(), players, 'player-1');

    expect(result.players).toHaveLength(4);
  });

  it('gives the starting player 15 tiles', () => {
    const result = dealTiles(createTileSet(), players, 'player-3');

    expect(result.players.find((player) => player.id === 'player-3')?.hand).toHaveLength(15);
  });

  it('gives every other player 14 tiles', () => {
    const result = dealTiles(createTileSet(), players, 'player-3');

    for (const player of result.players.filter((candidate) => candidate.id !== 'player-3')) {
      expect(player.hand).toHaveLength(14);
    }
  });

  it('keeps the remaining tiles as draw pile', () => {
    const result = dealTiles(createTileSet(), players, 'player-1');

    expect(result.drawPile).toHaveLength(49);
  });

  it('does not mutate input tiles or players', () => {
    const tiles = createTileSet();
    const tileIds = tiles.map((tile) => tile.id);
    const originalPlayers = players.map((player) => ({ ...player }));

    dealTiles(tiles, players, 'player-1');

    expect(tiles.map((tile) => tile.id)).toEqual(tileIds);
    expect(players).toEqual(originalPlayers);
  });

  it('rejects too few tiles', () => {
    expect(() => dealTiles(createTileSet().slice(0, 56), players, 'player-1')).toThrow(InvalidGameSetupError);
  });

  it('rejects the wrong player count', () => {
    expect(() => dealTiles(createTileSet(), players.slice(0, 3), 'player-1')).toThrow(InvalidGameSetupError);
  });

  it('rejects an invalid starting player', () => {
    expect(() => dealTiles(createTileSet(), players, 'missing-player')).toThrow(InvalidGameSetupError);
  });
});
