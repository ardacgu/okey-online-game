import { createInitialGameState, validateGameState } from '@/game-engine';
import type { RandomSource } from '@/game-engine/shuffle';
import { createRackLayout, normalizeRackLayout, validateRackLayout, type RackLayout } from '@/lib/rack-layout';
import type { BotDifficulty, GameState, Player } from '@/types/game';

export const LOCAL_GAME_SESSION_STORAGE_KEY = 'okey-local-game-session-v1';

export type LocalSortMode = 'dealt' | 'color' | 'number';

export type LocalGameSession = Readonly<{
  game: GameState;
  rackLayout: RackLayout;
  sortMode: LocalSortMode;
  nextBotDifficulty: BotDifficulty;
  showWinDialog: boolean;
}>;

type SessionStorageLike = Pick<Storage, 'getItem' | 'removeItem' | 'setItem'>;

export function createRandomLocalGame(players: readonly Player[], random: RandomSource = Math.random): GameState {
  const startingPlayerId = chooseStartingPlayerId(players, random);

  return createInitialGameState({ players, startingPlayerId, random });
}

export function chooseStartingPlayerId(players: readonly Player[], random: RandomSource = Math.random): string {
  if (players.length === 0) {
    throw new Error('A local game needs at least one player.');
  }

  const randomValue = random();

  if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
    throw new Error('Local random source must return a finite value in the range [0, 1).');
  }

  return players[Math.floor(randomValue * players.length)].id;
}

export function saveLocalGameSession(storage: SessionStorageLike, session: LocalGameSession): void {
  try {
    storage.setItem(LOCAL_GAME_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Browser storage can be unavailable or full. The current game stays playable.
  }
}

export function loadLocalGameSession(storage: SessionStorageLike): LocalGameSession | null {
  try {
    const raw = storage.getItem(LOCAL_GAME_SESSION_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const session = parseLocalGameSession(JSON.parse(raw));

    if (!session) {
      storage.removeItem(LOCAL_GAME_SESSION_STORAGE_KEY);
    }

    return session;
  } catch {
    try {
      storage.removeItem(LOCAL_GAME_SESSION_STORAGE_KEY);
    } catch {
      // Nothing else to do when browser storage itself is unavailable.
    }

    return null;
  }
}

export function clearLocalGameSession(storage: SessionStorageLike): void {
  try {
    storage.removeItem(LOCAL_GAME_SESSION_STORAGE_KEY);
  } catch {
    // Clearing stale browser storage should never prevent starting a new game.
  }
}

function parseLocalGameSession(value: unknown): LocalGameSession | null {
  if (!isRecord(value) || !isRecord(value.game) || !isRackLayout(value.rackLayout)) {
    return null;
  }

  if (!isLocalSortMode(value.sortMode) || !isBotDifficulty(value.nextBotDifficulty) || typeof value.showWinDialog !== 'boolean') {
    return null;
  }

  const game = value.game as GameState;

  try {
    validateGameState(game);
  } catch {
    return null;
  }

  const humanPlayer = game.players.find((player) => !player.isBot);

  if (!humanPlayer) {
    return null;
  }

  const rackLayout = normalizeRackLayout(value.rackLayout);

  if (!validateRackLayout(rackLayout, humanPlayer.hand.map((tile) => tile.id))) {
    return null;
  }

  return {
    game,
    rackLayout,
    sortMode: value.sortMode,
    nextBotDifficulty: value.nextBotDifficulty,
    showWinDialog: value.showWinDialog,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isRackLayout(value: unknown): value is RackLayout {
  return isRecord(value) && Array.isArray(value.rows) && value.rows.length === 2;
}

function isLocalSortMode(value: unknown): value is LocalSortMode {
  return value === 'dealt' || value === 'color' || value === 'number';
}

function isBotDifficulty(value: unknown): value is BotDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

export function createInitialLocalRackLayout(game: GameState): RackLayout {
  const humanPlayer = game.players.find((player) => !player.isBot) ?? game.players[0];

  return createRackLayout(humanPlayer.hand);
}
