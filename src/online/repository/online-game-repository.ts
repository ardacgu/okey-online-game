import type { GameState } from '@/types/game';
import type { CommandId, OnlineGameEvent, OnlineGameSession, OnlineRoom, OnlineCommandResult } from '../domain/types';

export type CommandRecord = Readonly<{
  commandId: CommandId;
  result: OnlineCommandResult;
}>;

export type PersistCommandInput = Readonly<{
  commandId: CommandId;
  actorPlayerId: string;
  commandType: string;
  expectedVersion: number;
  previousVersion: number;
  nextRoom: OnlineRoom;
  nextGame: OnlineGameSession;
  events: readonly OnlineGameEvent[];
  result: OnlineCommandResult;
}>;

export type PreparedBotTurnKey = Readonly<{
  gameId: string;
  expectedVersion: number;
  turnKey: string;
  activePlayerId: string;
}>;

export type PreparedBotTurnRecord = PreparedBotTurnKey & Readonly<{
  state: GameState;
  createdAt?: number;
}>;

export type OnlineCleanupDeleteInput = Readonly<{
  gameIds: readonly string[];
  roomIds: readonly string[];
}>;

export type OnlineCleanupDeleteResult = Readonly<{
  deletedGameIds: readonly string[];
  deletedRoomIds: readonly string[];
  deletedTechnicalRowCount?: number;
}>;

export type OnlineGameRepository = Readonly<{
  createRoom: (room: OnlineRoom) => Promise<void>;
  findRoomByCode: (roomCode: string) => Promise<OnlineRoom | null>;
  loadRoom: (roomId: string) => Promise<OnlineRoom | null>;
  saveRoom: (room: OnlineRoom) => Promise<void>;
  loadGame: (gameId: string) => Promise<OnlineGameSession | null>;
  saveGame: (game: OnlineGameSession, expectedVersion: number | null) => Promise<void>;
  appendEvents: (events: readonly OnlineGameEvent[]) => Promise<void>;
  getEvents: (roomId: string) => Promise<readonly OnlineGameEvent[]>;
  getCommandResult: (commandId: CommandId) => Promise<OnlineCommandResult | null>;
  saveCommandResult: (commandId: CommandId, result: OnlineCommandResult) => Promise<void>;
  persistCommand: (input: PersistCommandInput) => Promise<OnlineCommandResult>;
  getPreparedBotTurn: (key: PreparedBotTurnKey) => Promise<PreparedBotTurnRecord | null>;
  savePreparedBotTurn: (record: PreparedBotTurnRecord) => Promise<PreparedBotTurnRecord>;
  listRoomsForCleanup: () => Promise<readonly OnlineRoom[]>;
  listGamesForCleanup: () => Promise<readonly OnlineGameSession[]>;
  deleteCleanupData: (input: OnlineCleanupDeleteInput) => Promise<OnlineCleanupDeleteResult>;
  clear: () => Promise<void>;
}>;
