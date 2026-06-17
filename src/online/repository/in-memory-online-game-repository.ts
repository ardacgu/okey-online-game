import { OnlineGameError } from '../domain/errors';
import type { OnlineGameEvent, OnlineGameSession, OnlineRoom, OnlineCommandResult } from '../domain/types';
import type { OnlineGameRepository, PersistCommandInput } from './online-game-repository';

export class InMemoryOnlineGameRepository implements OnlineGameRepository {
  private rooms = new Map<string, OnlineRoom>();
  private roomIdsByCode = new Map<string, string>();
  private games = new Map<string, OnlineGameSession>();
  private events: OnlineGameEvent[] = [];
  private commandResults = new Map<string, OnlineCommandResult>();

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

    this.games.set(game.gameId, clone(game));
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

  async clear(): Promise<void> {
    this.rooms.clear();
    this.roomIdsByCode.clear();
    this.games.clear();
    this.events = [];
    this.commandResults.clear();
  }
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
