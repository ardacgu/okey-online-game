import type { OnlineGameSession, OnlineRoom } from '../domain/types';
import type { OnlineCleanupDeleteResult, OnlineGameRepository } from '../repository/online-game-repository';

export const DEFAULT_EMPTY_ROOM_RETENTION_MS = 6 * 60 * 60 * 1000;
export const DEFAULT_INACTIVE_ROOM_RETENTION_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_TECHNICAL_DATA_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_FINISHED_GAME_RETENTION_MS = DEFAULT_TECHNICAL_DATA_RETENTION_MS;

export type OnlineCleanupPolicy = Readonly<{
  emptyRoomRetentionMs?: number;
  finishedGameRetentionMs?: number;
  inactiveRoomRetentionMs?: number;
  technicalDataRetentionMs?: number;
}>;

export type OnlineCleanupPlan = Readonly<{
  gameIds: readonly string[];
  roomIds: readonly string[];
}>;

export type OnlineCleanupResult = OnlineCleanupPlan & OnlineCleanupDeleteResult;

export function planOnlineCleanup(
  rooms: readonly OnlineRoom[],
  games: readonly OnlineGameSession[],
  now: number,
  policy: OnlineCleanupPolicy = {},
): OnlineCleanupPlan {
  const emptyRoomRetentionMs = policy.emptyRoomRetentionMs ?? DEFAULT_EMPTY_ROOM_RETENTION_MS;
  const finishedGameRetentionMs = policy.finishedGameRetentionMs ?? DEFAULT_FINISHED_GAME_RETENTION_MS;
  const inactiveRoomRetentionMs = policy.inactiveRoomRetentionMs ?? DEFAULT_INACTIVE_ROOM_RETENTION_MS;
  const roomsById = new Map(rooms.map((room) => [room.roomId, room]));
  const roomIds = rooms
    .filter((room) => isCleanupEligibleRoom(room, now, emptyRoomRetentionMs, finishedGameRetentionMs, inactiveRoomRetentionMs))
    .map((room) => room.roomId);
  const cleanupRoomIds = new Set(roomIds);
  const gameIds = games
    .filter((game) => {
      const room = roomsById.get(game.roomId);

      return Boolean(
        room &&
          !cleanupRoomIds.has(room.roomId) &&
          room.gameId !== game.gameId &&
          isFinishedGameOlderThan(game, now, finishedGameRetentionMs),
      );
    })
    .map((game) => game.gameId);

  return { gameIds, roomIds };
}

export class OnlineCleanupService {
  constructor(
    private readonly repository: Pick<OnlineGameRepository, 'listRoomsForCleanup' | 'listGamesForCleanup' | 'deleteCleanupData'>,
    private readonly now: () => number = Date.now,
  ) {}

  async cleanup(policy: OnlineCleanupPolicy = {}): Promise<OnlineCleanupResult> {
    const [rooms, games] = await Promise.all([this.repository.listRoomsForCleanup(), this.repository.listGamesForCleanup()]);
    const plan = planOnlineCleanup(rooms, games, this.now(), policy);
    const deleted = await this.repository.deleteCleanupData(plan);

    return { ...plan, ...deleted };
  }
}

function isCleanupEligibleRoom(
  room: OnlineRoom,
  now: number,
  emptyRoomRetentionMs: number,
  finishedGameRetentionMs: number,
  inactiveRoomRetentionMs: number,
): boolean {
  if (room.members.some((member) => member.type === 'human' && member.connected)) {
    return false;
  }

  if (room.status === 'playing' || room.status === 'starting') {
    return false;
  }

  if (room.status === 'waiting') {
    if (room.gameId === null && room.members.length === 0) {
      return isOlderThan(room.updatedAt, now, emptyRoomRetentionMs);
    }

    return room.gameId === null && isOlderThan(room.updatedAt, now, inactiveRoomRetentionMs);
  }

  if (room.status === 'closed') {
    return isOlderThan(room.updatedAt, now, inactiveRoomRetentionMs);
  }

  return room.status === 'finished' && isOlderThan(room.updatedAt, now, finishedGameRetentionMs);
}

function isFinishedGameOlderThan(game: OnlineGameSession, now: number, retentionMs: number): boolean {
  return game.status === 'finished' && game.state.status === 'finished' && isOlderThan(game.updatedAt ?? 0, now, retentionMs);
}

function isOlderThan(timestamp: number, now: number, retentionMs: number): boolean {
  return timestamp <= now - retentionMs;
}
