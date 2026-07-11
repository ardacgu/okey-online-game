import { OnlineGameError } from '../domain/errors';
import type { OnlineGameEvent, OnlineGameSession, OnlineRoom, OnlineCommandResult } from '../domain/types';
import type {
  OnlineCleanupDeleteInput,
  OnlineCleanupDeleteResult,
  OnlineGameRepository,
  PersistCommandInput,
  PreparedBotTurnKey,
  PreparedBotTurnRecord,
} from './online-game-repository';

export class InMemoryOnlineGameRepository implements OnlineGameRepository {
  private rooms = new Map<string, OnlineRoom>();
  private roomIdsByCode = new Map<string, string>();
  private games = new Map<string, OnlineGameSession>();
  private events: OnlineGameEvent[] = [];
  private commandResults = new Map<string, OnlineCommandResult>();
  private preparedBotTurns = new Map<string, PreparedBotTurnRecord>();

  async createRoom(room: OnlineRoom): Promise<void> {
    if (this.roomIdsByCode.has(room.roomCode)) {
      throw new OnlineGameError('INVALID_ROOM_CODE', 'Der Raumcode ist bereits vergeben.');
    }

    this.rooms.set(room.roomId, clone(room));
    this.roomIdsByCode.set(room.roomCode, room.roomId);
  }

  async findRoomByCode(roomCode: string): Promise<OnlineRoom | null> {
    const roomId = this.roomIdsByCode.get(roomCode);

    return roomId ? this.loadRoom(roomId) : null;
  }

  async loadRoom(roomId: string): Promise<OnlineRoom | null> {
    return clone(this.rooms.get(roomId) ?? null);
  }

  async saveRoom(room: OnlineRoom): Promise<void> {
    this.rooms.set(room.roomId, clone(room));
    this.roomIdsByCode.set(room.roomCode, room.roomId);
  }

  async loadGame(gameId: string): Promise<OnlineGameSession | null> {
    return clone(this.games.get(gameId) ?? null);
  }

  async saveGame(game: OnlineGameSession, expectedVersion: number | null): Promise<void> {
    const current = this.games.get(game.gameId);

    if (expectedVersion !== null && current && current.version !== expectedVersion) {
      throw new OnlineGameError('VERSION_CONFLICT', 'Der Spielstand wurde bereits verändert.');
    }

    this.games.set(game.gameId, clone({ ...game, updatedAt: game.updatedAt ?? Date.now() }));
  }

  async appendEvents(events: readonly OnlineGameEvent[]): Promise<void> {
    this.events = [...this.events, ...clone(events)];
  }

  async getEvents(roomId: string): Promise<readonly OnlineGameEvent[]> {
    return clone(this.events.filter((event) => event.roomId === roomId));
  }

  async getCommandResult(commandId: string): Promise<OnlineCommandResult | null> {
    return clone(this.commandResults.get(commandId) ?? null);
  }

  async saveCommandResult(commandId: string, result: OnlineCommandResult): Promise<void> {
    this.commandResults.set(commandId, clone(result));
  }

  async persistCommand(input: PersistCommandInput): Promise<OnlineCommandResult> {
    const previous = this.commandResults.get(input.commandId);

    if (previous) {
      return { ...clone(previous), duplicate: true };
    }

    await this.saveGame(input.nextGame, input.previousVersion);
    await this.saveRoom(input.nextRoom);
    await this.appendEvents(input.events);
    await this.saveCommandResult(input.commandId, input.result);

    return input.result;
  }

  async getPreparedBotTurn(key: PreparedBotTurnKey): Promise<PreparedBotTurnRecord | null> {
    return clone(this.preparedBotTurns.get(createPreparedBotTurnKey(key)) ?? null);
  }

  async savePreparedBotTurn(record: PreparedBotTurnRecord): Promise<PreparedBotTurnRecord> {
    const key = createPreparedBotTurnKey(record);
    const existing = this.preparedBotTurns.get(key);

    if (existing) {
      return clone(existing);
    }

    this.preparedBotTurns.set(key, clone(record));

    return clone(record);
  }

  async listRoomsForCleanup(): Promise<readonly OnlineRoom[]> {
    return clone([...this.rooms.values()]);
  }

  async listGamesForCleanup(): Promise<readonly OnlineGameSession[]> {
    return clone([...this.games.values()]);
  }

  async deleteCleanupData(input: OnlineCleanupDeleteInput): Promise<OnlineCleanupDeleteResult> {
    const roomIds = new Set(input.roomIds);
    const gameIds = new Set(input.gameIds);

    for (const game of this.games.values()) {
      if (roomIds.has(game.roomId)) {
        gameIds.add(game.gameId);
      }
    }

    const deletedGameIds = [...gameIds].filter((gameId) => this.games.has(gameId));
    const deletedRoomIds = [...roomIds].filter((roomId) => this.rooms.has(roomId));
    const previousEventCount = this.events.length;
    const previousCommandCount = this.commandResults.size;

    deletedGameIds.forEach((gameId) => this.games.delete(gameId));
    deletedRoomIds.forEach((roomId) => {
      const room = this.rooms.get(roomId);

      if (room) {
        this.roomIdsByCode.delete(room.roomCode);
      }

      this.rooms.delete(roomId);
    });
    this.events = this.events.filter((event) => !gameIds.has(event.gameId ?? '') && !roomIds.has(event.roomId));
    this.commandResults = new Map(
      [...this.commandResults].filter(([, result]) => !gameIds.has(result.game?.gameId ?? '') && !roomIds.has(result.room.roomId)),
    );
    this.preparedBotTurns = new Map([...this.preparedBotTurns].filter(([key]) => !deletedGameIds.some((gameId) => key.startsWith(gameId + ':'))));
    const deletedTechnicalRowCount = (previousEventCount - this.events.length) + (previousCommandCount - this.commandResults.size);

    return { deletedGameIds, deletedRoomIds, deletedTechnicalRowCount };
  }

  async clear(): Promise<void> {
    this.rooms.clear();
    this.roomIdsByCode.clear();
    this.games.clear();
    this.events = [];
    this.commandResults.clear();
    this.preparedBotTurns.clear();
  }
}

function createPreparedBotTurnKey(key: PreparedBotTurnKey): string {
  return [key.gameId, key.expectedVersion, key.turnKey, key.activePlayerId].join(':');
}

function clone<T>(value: T): T {
  return value === null || value === undefined ? value : structuredClone(value);
}

const globalRepository = globalThis as typeof globalThis & {
  __okeyInMemoryOnlineRepository?: InMemoryOnlineGameRepository;
};

export function getInMemoryOnlineGameRepository(): InMemoryOnlineGameRepository {
  globalRepository.__okeyInMemoryOnlineRepository ??= new InMemoryOnlineGameRepository();

  return globalRepository.__okeyInMemoryOnlineRepository;
}
