import { describe, expect, it, beforeEach } from 'vitest';
import { POST as issueIdentity } from '@/app/api/online/dev-identity/route';
import { POST as turnTimerRoute } from '@/app/api/online/games/[gameId]/turn-timer/route';
import { POST as prepareBotTurnRoute } from '@/app/api/online/games/[gameId]/prepare-bot-turn/route';
import { POST as createRoomRoute } from '@/app/api/online/rooms/route';
import { POST as joinRoomRoute } from '@/app/api/online/rooms/join/route';
import { verifyDevelopmentToken } from '@/online/server/dev-identity';
import { getInMemoryOnlineGameRepository } from '@/online/repository/in-memory-online-game-repository';
import { normalizeRoomCode } from '@/online/domain/room-code';
import { parseDisplayName, parseDisplayNameOrDefault, parseOnlineCommand, parseSeatIndex } from '@/online/server/validation';

beforeEach(async () => {
  await getInMemoryOnlineGameRepository().clear();
});

describe('development identity', () => {
  it('issues a signed local development identity', async () => {
    const response = await issueIdentity(jsonRequest('/api/online/dev-identity', { displayName: 'Ada Lovelace' }));
    const data = (await response.json()) as { token: string; identity: { playerId: string; displayName: string } };

    expect(response.status).toBe(200);
    expect(data.identity.displayName).toBe('Ada Lovelace');
    expect(verifyDevelopmentToken(data.token).playerId).toBe(data.identity.playerId);
  });

  it('rejects tampered development tokens', async () => {
    const response = await issueIdentity(jsonRequest('/api/online/dev-identity', { displayName: 'Ada' }));
    const data = (await response.json()) as { token: string };

    expect(() => verifyDevelopmentToken(data.token + 'x')).toThrow(/verändert|veraendert/i);
  });
});

describe('route handlers', () => {
  it('rejects room creation without a token', async () => {
    const response = await createRoomRoute(new Request('http://localhost/api/online/rooms', { method: 'POST' }));
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(401);
    expect(data.error.code).toBe('UNAUTHORIZED');
  });

  it('creates a room with the stored identity name and ignores browser-provided names', async () => {
    const token = await createToken('Ada');
    const response = await createRoomRoute(jsonRequest('/api/online/rooms', { displayName: 'Testspieler' }, bearer(token)));
    const data = (await response.json()) as {
      room: { roomCode: string; hostMemberId: string; gameId: string | null; members: readonly { displayName: string }[] };
    };

    expect(response.status).toBe(201);
    expect(data.room.roomCode).toHaveLength(6);
    expect(data.room.gameId).toBeNull();
    expect(data.room.hostMemberId).toMatch(/^dev-/);
    expect(data.room.members[0]?.displayName).toBe('Ada');
  });

  it('joins a room through the join route', async () => {
    const hostToken = await createToken('Ada');
    const roomResponse = await createRoomRoute(new Request('http://localhost/api/online/rooms', { method: 'POST', headers: bearer(hostToken) }));
    const roomData = (await roomResponse.json()) as { room: { roomCode: string } };
    const guestToken = await createToken('Ben');
    const joinResponse = await joinRoomRoute(jsonRequest('/api/online/rooms/join', { roomCode: roomData.room.roomCode, displayName: 'Gastname' }, bearer(guestToken)));
    const joinData = (await joinResponse.json()) as { room: { members: readonly { displayName: string }[] } };

    expect(joinResponse.status).toBe(200);
    expect(joinData.room.members).toHaveLength(2);
    expect(joinData.room.members[1]?.displayName).toBe('Ben');
  });

  it('does not run the timer endpoint for a game that has not been started', async () => {
    const token = await createToken('Ada');
    const response = await turnTimerRoute(
      jsonRequest(
        '/api/online/games/missing-game/turn-timer',
        {
          commandId: 'cmd-missing-timer-route',
          expectedVersion: 1,
          activePlayerId: 'p1',
          turnKey: 'p1:1',
          type: 'timeoutTurn',
        },
        bearer(token),
      ),
      { params: Promise.resolve({ gameId: 'missing-game' }) },
    );
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(404);
    expect(data.error.code).toBe('GAME_NOT_FOUND');
  });

  it('does not prepare a bot turn for a game that has not been started', async () => {
    const token = await createToken('Ada');
    const response = await prepareBotTurnRoute(
      jsonRequest(
        '/api/online/games/missing-game/prepare-bot-turn',
        {
          commandId: 'cmd-missing-prepare-route',
          expectedVersion: 1,
          activePlayerId: 'p1',
          turnKey: 'p1:1',
          type: 'botTurn',
        },
        bearer(token),
      ),
      { params: Promise.resolve({ gameId: 'missing-game' }) },
    );
    const data = (await response.json()) as { error: { code: string } };

    expect(response.status).toBe(404);
    expect(data.error.code).toBe('GAME_NOT_FOUND');
  });
});

describe('online validation', () => {
  it('normalizes compact room codes and rejects ambiguous characters', () => {
    expect(normalizeRoomCode('abc-234')).toBe('ABC234');
    expect(() => normalizeRoomCode('OOO111')).toThrow();
  });

  it('trims display names to a compact safe value', () => {
    expect(parseDisplayName('  Ada   Lovelace  ')).toBe('Ada Lovelace');
  });

  it('uses Spieler as a fallback display name', () => {
    expect(parseDisplayNameOrDefault(' ')).toBe('Spieler');
    expect(parseDisplayNameOrDefault(undefined)).toBe('Spieler');
  });

  it('parses only valid seat indexes', () => {
    expect(parseSeatIndex(3)).toBe(3);
    expect(() => parseSeatIndex(4)).toThrow();
  });

  it('builds draw commands from the authenticated identity', () => {
    const command = parseOnlineCommand({ commandId: 'c1', type: 'drawFromPile', expectedVersion: 1 }, 'g1', {
      playerId: 'p1',
      displayName: 'Ada',
    });

    expect(command).toMatchObject({ gameId: 'g1', playerId: 'p1', type: 'drawFromPile' });
  });

  it('requires a tile id for discard commands', () => {
    expect(() =>
      parseOnlineCommand({ commandId: 'c1', type: 'discardTile', expectedVersion: 1 }, 'g1', {
        playerId: 'p1',
        displayName: 'Ada',
      }),
    ).toThrow();
  });

  it('accepts empty rack slots in a visible win arrangement while retaining the command tile id', () => {
    const command = parseOnlineCommand(
      {
        commandId: 'c1',
        type: 'discardAndDeclareWin',
        expectedVersion: 1,
        tileId: 'red-8-1',
        visibleArrangement: {
          rows: [['blue-1-1', null], ['yellow-3-1']],
          groupBoundaries: [[], []],
        },
      },
      'g1',
      { playerId: 'p1', displayName: 'Ada' },
    );

    expect(command).toMatchObject({ type: 'discardAndDeclareWin', tileId: 'red-8-1' });
    expect(command.type === 'discardAndDeclareWin' && command.visibleArrangement.rows[0]).toEqual(['blue-1-1', null]);
  });
});

async function createToken(displayName: string): Promise<string> {
  const response = await issueIdentity(jsonRequest('/api/online/dev-identity', { displayName }));
  const data = (await response.json()) as { token: string };

  return data.token;
}

function jsonRequest(path: string, body: unknown, headers?: HeadersInit): Request {
  return new Request('http://localhost' + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function bearer(token: string): HeadersInit {
  return { authorization: 'Bearer ' + token };
}
