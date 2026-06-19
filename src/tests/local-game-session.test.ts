import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRackLayout, moveTileInRack } from '@/lib/rack-layout';
import {
  LOCAL_GAME_SESSION_STORAGE_KEY,
  chooseStartingPlayerId,
  clearLocalGameSession,
  createRandomLocalGame,
  loadLocalGameSession,
  saveLocalGameSession,
} from '@/lib/local-game-session';
import type { Player } from '@/types/game';

const players: readonly Player[] = [
  { id: 'human', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
  { id: 'right', name: 'Leyla', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
  { id: 'top', name: 'Emir', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
  { id: 'left', name: 'Mira', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
];

describe('local game setup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses Math.random in the production setup path instead of a fixed seed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const game = createRandomLocalGame(players);

    expect(game.startingPlayerId).toBe('left');
  });

  it('uses the injected random source for a valid starting player', () => {
    expect(chooseStartingPlayerId(players, () => 0)).toBe('human');
    expect(chooseStartingPlayerId(players, () => 0.99)).toBe('left');

    const game = createRandomLocalGame(players, createSeededRandom(101));

    expect(players.map((player) => player.id)).toContain(game.startingPlayerId);
    expect(game.activePlayerId).toBe(game.startingPlayerId);
  });

  it('deals different local hands for different random sequences', () => {
    const firstGame = createRandomLocalGame(players, createSeededRandom(11));
    const secondGame = createRandomLocalGame(players, createSeededRandom(29));
    const firstHand = firstGame.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id);
    const secondHand = secondGame.players.find((player) => player.id === 'human')?.hand.map((tile) => tile.id);

    expect(firstHand).not.toEqual(secondHand);
  });
});

describe('local game session storage', () => {
  it('restores a validated game and its manually arranged 28-slot rack', () => {
    const storage = new MemoryStorage();
    const game = createRandomLocalGame(players, createSeededRandom(41));
    const human = game.players.find((player) => !player.isBot)!;
    const firstTile = human.hand[0];
    const rackLayout = moveTileInRack(createRackLayout(human.hand), firstTile.id, { row: 1, index: 13 });

    saveLocalGameSession(storage, {
      game,
      rackLayout,
      sortMode: 'dealt',
      nextBotDifficulty: 'hard',
      showWinDialog: false,
    });

    expect(loadLocalGameSession(storage)).toEqual({
      game,
      rackLayout,
      sortMode: 'dealt',
      nextBotDifficulty: 'hard',
      showWinDialog: false,
    });
  });

  it('discards corrupt or incompatible saved sessions', () => {
    const storage = new MemoryStorage();
    storage.setItem(LOCAL_GAME_SESSION_STORAGE_KEY, '{broken');

    expect(loadLocalGameSession(storage)).toBeNull();
    expect(storage.getItem(LOCAL_GAME_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('clears the previous session before a new local game is saved', () => {
    const storage = new MemoryStorage();
    storage.setItem(LOCAL_GAME_SESSION_STORAGE_KEY, 'old-session');

    clearLocalGameSession(storage);

    expect(storage.getItem(LOCAL_GAME_SESSION_STORAGE_KEY)).toBeNull();
  });
});

function createSeededRandom(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}
