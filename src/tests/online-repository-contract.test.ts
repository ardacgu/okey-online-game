import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/game-engine';
import type { OnlineGameRepository } from '@/online/repository/online-game-repository';
import { InMemoryOnlineGameRepository } from '@/online/repository/in-memory-online-game-repository';
import type { OnlineCommandResult, OnlineGameEvent, OnlineGameSession, OnlineRoom } from '@/online/domain/types';

describe('online repository contract', () => {
  runRepositoryContract('InMemoryOnlineGameRepository', () => new InMemoryOnlineGameRepository());

  if (process.env.SUPABASE_TEST_URL && process.env.SUPABASE_TEST_SECRET_KEY) {
    // Supabase contract tests are intentionally gated to avoid touching production data.
    // They should instantiate SupabaseOnlineGameRepository with a dedicated local/test project.
  }
});

function runRepositoryContract(name: string, createRepository: () => OnlineGameRepository) {
  describe(name, () => {
    it('stores rooms, games, events, idempotent command results, and reconnectable views', async () => {
      const repository = createRepository();
      const room = createRoom();

      await repository.createRoom(room);
      await expect(repository.findRoomByCode(room.roomCode)).resolves.toMatchObject({ roomId: room.roomId });
      await expect(repository.loadRoom(room.roomId)).resolves.toMatchObject({ roomCode: room.roomCode });

      const updatedRoom: OnlineRoom = {
        ...room,
        members: [
          ...room.members,
          { memberId: 'bot-room-1-1', type: 'bot', displayName: 'Bot 2', connected: true, joinedAt: 20, botDifficulty: 'medium' },
        ],
        seats: room.seats.map((seat) => (seat.seatIndex === 1 ? { ...seat, memberId: 'bot-room-1-1' } : seat)),
        updatedAt: 30,
      };

      await repository.saveRoom(updatedRoom);
      await expect(repository.loadRoom(room.roomId)).resolves.toMatchObject({ members: expect.arrayContaining([expect.objectContaining({ memberId: 'bot-room-1-1' })]) });

      const game = createGame(updatedRoom.roomId);
      await repository.saveGame(game, null);
      await expect(repository.loadGame(game.gameId)).resolves.toMatchObject({ version: 1 });

      const event = createEvent(updatedRoom.roomId, game.gameId, 2);
      const result = createCommandResult(updatedRoom, event);
      const nextGame = { ...game, version: 2 };
      const persisted = await repository.persistCommand({
        commandId: 'cmd-1',
        actorPlayerId: 'user-1',
        commandType: 'drawFromPile',
        expectedVersion: 1,
        previousVersion: 1,
        nextRoom: updatedRoom,
        nextGame,
        events: [event],
        result,
      });

      expect(persisted.duplicate).toBe(false);
      await expect(repository.loadGame(game.gameId)).resolves.toMatchObject({ version: 2 });
      await expect(repository.getEvents(updatedRoom.roomId)).resolves.toHaveLength(1);

      const duplicate = await repository.persistCommand({
        commandId: 'cmd-1',
        actorPlayerId: 'user-1',
        commandType: 'drawFromPile',
        expectedVersion: 1,
        previousVersion: 1,
        nextRoom: updatedRoom,
        nextGame,
        events: [event],
        result,
      });

      expect(duplicate.duplicate).toBe(true);

      await expect(repository.saveGame({ ...nextGame, version: 3 }, 1)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
      await repository.clear();
      await expect(repository.loadRoom(room.roomId)).resolves.toBeNull();
    });
  });
}

function createRoom(): OnlineRoom {
  return {
    roomId: 'room-1',
    roomCode: 'ABC123',
    status: 'waiting',
    hostMemberId: 'user-1',
    members: [{ memberId: 'user-1', type: 'human', displayName: 'Ada', connected: true, joinedAt: 10 }],
    seats: [
      { seatIndex: 0, memberId: 'user-1' },
      { seatIndex: 1, memberId: null },
      { seatIndex: 2, memberId: null },
      { seatIndex: 3, memberId: null },
    ],
    gameId: null,
    createdAt: 10,
    updatedAt: 10,
  };
}

function createGame(roomId: string): OnlineGameSession {
  const state = createInitialGameState({ random: () => 0.5 });

  return {
    gameId: 'game-1',
    roomId,
    status: 'active',
    version: 1,
    state,
    turnTimer: null,
  };
}

function createEvent(roomId: string, gameId: string, version: number): OnlineGameEvent {
  return {
    eventId: 'event-1',
    roomId,
    gameId,
    version,
    type: 'playerDrew',
    payload: { playerId: 'user-1' },
    createdAt: 40,
  };
}

function createCommandResult(room: OnlineRoom, event: OnlineGameEvent): OnlineCommandResult {
  return {
    ok: true,
    room: {
      roomId: room.roomId,
      roomCode: room.roomCode,
      status: room.status,
      hostMemberId: room.hostMemberId,
      ownMemberId: 'user-1',
      seats: room.seats.map((seat) => ({ ...seat, member: room.members.find((member) => member.memberId === seat.memberId) ?? null })),
      members: room.members,
      gameId: room.gameId,
      updatedAt: room.updatedAt,
    },
    game: null,
    eventIds: [event.eventId],
    duplicate: false,
  };
}
