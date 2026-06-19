import type { GameState } from '@/types/game';
import { parseOnlineTurnTimerState, type OnlineTurnTimerState } from '../domain/turn-timer';

export const GAME_STATE_SCHEMA_VERSION = 1;

export type GameStateSchemaVersion = typeof GAME_STATE_SCHEMA_VERSION;
export type PersistedGameStateVersion = number;

export type PersistedGameState = Readonly<{
  schemaVersion: GameStateSchemaVersion;
  version: PersistedGameStateVersion;
  state: GameState;
  turnTimer?: OnlineTurnTimerState | null;
}>;

export function createPersistedGameState(
  state: GameState,
  version: PersistedGameStateVersion,
  turnTimer: OnlineTurnTimerState | null = null,
): PersistedGameState {
  return {
    schemaVersion: GAME_STATE_SCHEMA_VERSION,
    version,
    state,
    turnTimer,
  };
}

export function parsePersistedGameState(value: unknown): PersistedGameState {
  if (!isRecord(value)) {
    throw new Error('Persisted game state must be an object.');
  }

  if (value.schemaVersion !== GAME_STATE_SCHEMA_VERSION) {
    throw new Error('Unsupported persisted game state schema version.');
  }

  if (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 0) {
    throw new Error('Persisted game state version is invalid.');
  }

  if (!isRecord(value.state)) {
    throw new Error('Persisted game state payload is invalid.');
  }

  return {
    schemaVersion: value.schemaVersion,
    version: value.version,
    state: value.state as GameState,
    turnTimer: parseOnlineTurnTimerState(value.turnTimer),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
