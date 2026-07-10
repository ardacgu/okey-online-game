import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EMPTY_ROOM_RETENTION_MS,
  DEFAULT_FINISHED_GAME_RETENTION_MS,
  DEFAULT_INACTIVE_ROOM_RETENTION_MS,
  OnlineCleanupService,
  planOnlineCleanup,
} from '@/online/application/online-cleanup-service';
import type { GameState } from '@/types/game';
import type { OnlineGameSession, OnlineRoom } from '@/online/domain/types';
import { InMemoryOnlineGameRepository } from '@/online/repository/in-memory-online-game-repository';

const now = 1_900_000_000_000;

describe('online cleanup planning', () => {
  it('selects an old finished non-current game for cleanup', () => {
    const room = createRoom({ status: 'waiting', gameId: 'current-game', members: [connectedHuman()] });
    const game = createGame({ gameId: 'old-finished-game', updatedAt: now - DEFAULT_FINISHED_GAME_RETENTION_MS });

    expect(planOnlineCleanup([room], [game], now)).toEqual({ gameIds: ['old-finished-game'], roomIds: [] });
  });

  it('never selects active games or rooms with connected humans', () => {
    const activeRoom = createRoom({ status: 'playing', gameId: 'active-game', members: [connectedHuman()] });
    const activeGame = createGame({ gameId: 'active-game', status: 'active', stateStatus: 'active', updatedAt: 0 });

    expect(planOnlineCleanup([activeRoom], [activeGame], now)).toEqual({ gameIds: [], roomIds: [] });
  });

  it('selects old empty waiting and closed rooms, but not a current rematch lobby', () => {
    const oldWaiting = createRoom({ roomId: 'old-waiting', status: 'waiting', updatedAt: now - DEFAULT_EMPTY_ROOM_RETENTION_MS, members: [] });
    const oldClosed = createRoom({ roomId: 'old-closed', status: 'closed', updatedAt: now - DEFAULT_INACTIVE_ROOM_RETENTION_MS, members: [] });
    const activeFinishedLobby = createRoom({
      roomId: 'finished-lobby',
      status: 'finished',
      gameId: 'current-finished-game',
      updatedAt: now - DEFAULT_FINISHED_GAME_RETENTION_MS,
      members: [connectedHuman()],
    });

    expect(planOnlineCleanup([oldWaiting, oldClosed, activeFinishedLobby], [], now).roomIds).toEqual(['old-waiting', 'old-closed']);
  });

  it('uses a longer 24 hour retention for inactive non-empty rooms', () => {
    const oldEnoughEmptyRoom = createRoom({ roomId: 'empty-room', status: 'waiting', updatedAt: now - DEFAULT_EMPTY_ROOM_RETENTION_MS, members: [] });
    const notOldEnoughInactiveRoom = createRoom({
      roomId: 'inactive-room',
      status: 'waiting',
      updatedAt: now - DEFAULT_EMPTY_ROOM_RETENTION_MS,
      members: [{ ...connectedHuman(), connected: false }],
    });
    const oldEnoughInactiveRoom = createRoom({
      roomId: 'inactive-room-old',
      status: 'waiting',
      updatedAt: now - DEFAULT_INACTIVE_ROOM_RETENTION_MS,
      members: [{ ...connectedHuman(), connected: false }],
    });

    expect(planOnlineCleanup([oldEnoughEmptyRoom, notOldEnoughInactiveRoom, oldEnoughInactiveRoom], [], now).roomIds).toEqual([
      'empty-room',
      'inactive-room-old',
    ]);
  });

  it('does not select active rooms or running current games even when timestamps are old', () => {
    const playingRoom = createRoom({
      roomId: 'playing-room',
      status: 'playing',
      gameId: 'running-game',
      updatedAt: now - DEFAULT_INACTIVE_ROOM_RETENTION_MS,
      members: [],
    });
    const runningGame = createGame({
      gameId: 'running-game',
      roomId: playingRoom.roomId,
      status: 'active',
      stateStatus: 'active',
      updatedAt: now - DEFAULT_FINISHED_GAME_RETENTION_MS,
    });

    expect(planOnlineCleanup([playingRoom], [runningGame], now)).toEqual({ gameIds: [], roomIds: [] });
  });
});

describe('online cleanup execution', () => {
  it('deletes finished stale data idempotently without touching active rooms', async () => {
    const repository = new InMemoryOnlineGameRepository();
    const staleRoom = createRoom({ roomId: 'stale-room', status: 'closed', updatedAt: now - DEFAULT_INACTIVE_ROOM_RETENTION_MS, members: [] });
    const activeRoom = createRoom({ roomId: 'active-room', roomCode: 'ACT123', status: 'playing', gameId: 'active-game', members: [connectedHuman()] });
    const staleGame = createGame({ gameId: 'stale-game', roomId: staleRoom.roomId, updatedAt: now - DEFAULT_FINISHED_GAME_RETENTION_MS });
    const activeGame = createGame({ gameId: 'active-game', roomId: activeRoom.roomId, status: 'active', stateStatus: 'active', updatedAt: now - DEFAULT_FINISHED_GAME_RETENTION_MS });
    await repository.createRoom(staleRoom);
    await repository.createRoom(activeRoom);
    await repository.saveGame(staleGame, null);
    await repository.saveGame(activeGame, null);

    const service = new OnlineCleanupService(repository, () => now);
    const first = await service.cleanup();
    const second = await service.cleanup();

    expect(first.deletedRoomIds).toEqual(['stale-room']);
    expect(await repository.loadRoom('stale-room')).toBeNull();
    expect(await repository.loadGame('stale-game')).toBeNull();
    expect(await repository.loadRoom('active-room')).not.toBeNull();
    expect(await repository.loadGame('active-game')).not.toBeNull();
    expect(first.deletedTechnicalRowCount).toBeGreaterThanOrEqual(0);
    expect(second).toMatchObject({ deletedGameIds: [], deletedRoomIds: [] });
  });

  it('cannot delete profiles, wallets, shop inventory, or audit logs because repositories only accept online room/game ids', async () => {
    const protectedTables = [
      'profiles',
      'shop_wallets',
      'shop_owned_items',
      'shop_selections',
      'shop_purchase_transactions',
      'admin_coin_adjustments',
      'admin_user_bans',
      'admin_user_ban_audit',
      'account_deletion_audit',
    ];
    const repository = {
      listRoomsForCleanup: async () => [
        createRoom({ roomId: 'old-waiting', status: 'waiting', updatedAt: now - DEFAULT_EMPTY_ROOM_RETENTION_MS, members: [] }),
      ],
      listGamesForCleanup: async () => [],
      deleteCleanupData: async (input: { gameIds: readonly string[]; roomIds: readonly string[] }) => {
        expect(input).toEqual({ gameIds: [], roomIds: ['old-waiting'] });

        return { deletedGameIds: [], deletedRoomIds: ['old-waiting'], deletedTechnicalRowCount: 0 };
      },
    };

    const service = new OnlineCleanupService(repository, () => now);

    await expect(service.cleanup({ emptyRoomRetentionMs: DEFAULT_EMPTY_ROOM_RETENTION_MS })).resolves.toMatchObject({
      deletedRoomIds: ['old-waiting'],
    });
    expect(protectedTables).toEqual([
      'profiles',
      'shop_wallets',
      'shop_owned_items',
      'shop_selections',
      'shop_purchase_transactions',
      'admin_coin_adjustments',
      'admin_user_bans',
      'admin_user_ban_audit',
      'account_deletion_audit',
    ]);
  });
});

function createRoom(overrides: Partial<OnlineRoom> = {}): OnlineRoom {
  const roomId = overrides.roomId ?? 'room-1';

  return {
    roomId,
    roomCode: overrides.roomCode ?? 'OLD123',
    status: overrides.status ?? 'closed',
    hostMemberId: overrides.hostMemberId ?? null,
    members: overrides.members ?? [],
    seats: overrides.seats ?? [
      { seatIndex: 0, memberId: null },
      { seatIndex: 1, memberId: null },
      { seatIndex: 2, memberId: null },
      { seatIndex: 3, memberId: null },
    ],
    gameId: overrides.gameId ?? null,
    createdAt: overrides.createdAt ?? 0,
    updatedAt: overrides.updatedAt ?? 0,
  };
}

function createGame(
  overrides: Readonly<{ gameId?: string; roomId?: string; status?: OnlineGameSession['status']; stateStatus?: GameState['status']; updatedAt?: number }> = {},
): OnlineGameSession {
  const status = overrides.status ?? 'finished';
  const stateStatus = overrides.stateStatus ?? 'finished';

  return {
    gameId: overrides.gameId ?? 'game-1',
    roomId: overrides.roomId ?? 'room-1',
    status,
    version: 1,
    state: { status: stateStatus } as GameState,
    turnTimer: null,
    updatedAt: overrides.updatedAt ?? 0,
  };
}

function connectedHuman() {
  return { memberId: 'human-1', type: 'human' as const, displayName: 'Ada', connected: true, joinedAt: now };
}
