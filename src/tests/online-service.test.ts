import { describe, expect, it } from 'vitest';
import { OnlineGameService } from '@/online/application/online-game-service';
import { ONLINE_BOT_TIMER_EARLY_COMMAND_GRACE_MS } from '@/online/domain/turn-timer-command-timing';
import { ONLINE_BOT_TURN_MS_BY_DIFFICULTY, ONLINE_HUMAN_TURN_MS } from '@/online/domain/turn-timer';
import type { OnlineGameCommand, OnlinePlayerIdentity, OnlineTurnTimerCommand, PlayerGameViewResponse } from '@/online/domain/types';
import { InMemoryOnlineGameRepository } from '@/online/repository/in-memory-online-game-repository';
import { createTileSet } from '@/game-engine';
import type { BotDifficulty, Tile, TileColor, TileNumber } from '@/types/game';
import { createRackLayout, removeTileFromRack } from '@/lib/rack-layout';

const players: readonly OnlinePlayerIdentity[] = [
  { playerId: 'p1', displayName: 'Ada' },
  { playerId: 'p2', displayName: 'Ben' },
  { playerId: 'p3', displayName: 'Can' },
  { playerId: 'p4', displayName: 'Deniz' },
];

function createService() {
  let id = 0;
  let now = 1_800_000_000_000;
  const repository = new InMemoryOnlineGameRepository();
  const service = new OnlineGameService(repository, {
    now: () => now,
    createId: () => 'id-' + ++id,
    randomBytes: (length) => new Uint8Array(length).fill(0),
    random: () => 0.5,
  });

  return { repository, service, setNow: (nextNow: number) => { now = nextNow; } };
}

async function createHumanGame() {
  const { repository, service, setNow } = createService();
  const room = await service.createRoom(players[0]);

  await service.joinRoom(room.roomCode, players[1]);
  await service.joinRoom(room.roomCode, players[2]);
  await service.joinRoom(room.roomCode, players[3]);

  const started = await service.startGame(room.roomCode, players[0]);

  return { repository, service, setNow, roomCode: room.roomCode, game: started.game };
}

async function createHostBotGame(difficulty: BotDifficulty = 'medium') {
  const { repository, service, setNow } = createService();
  const room = await service.createRoom(players[0]);

  await service.addBot(room.roomCode, players[0], difficulty);
  await service.addBot(room.roomCode, players[0], difficulty);
  await service.addBot(room.roomCode, players[0], difficulty);

  const started = await service.startGame(room.roomCode, players[0]);

  return { repository, service, setNow, roomCode: room.roomCode, game: started.game };
}

async function createMixedBotGame(difficulty: BotDifficulty = 'medium') {
  const { repository, service, setNow } = createService();
  const room = await service.createRoom(players[0]);

  await service.addBot(room.roomCode, players[0], difficulty);
  await service.joinRoom(room.roomCode, players[1]);
  await service.addBot(room.roomCode, players[0], difficulty);

  const started = await service.startGame(room.roomCode, players[0]);

  return { repository, service, setNow, roomCode: room.roomCode, game: started.game };
}

async function markGameFinished(repository: InMemoryOnlineGameRepository, game: PlayerGameViewResponse) {
  const session = await repository.loadGame(game.gameId);
  const room = await repository.findRoomByCode(game.roomCode);

  if (!session || !room) {
    throw new Error('Missing test game or room.');
  }

  const finishedState = {
    ...session.state,
    status: 'finished' as const,
    phase: 'finished' as const,
    finishReason: 'drawPileEmpty' as const,
    result: null,
    revision: session.state.revision + 1,
    lastAction: {
      type: 'finishGame' as const,
      playerId: session.state.activePlayerId,
      tileId: null,
      turnNumber: session.state.turnNumber,
      message: 'Testspiel beendet.',
    },
  };

  await repository.saveGame({ ...session, status: 'finished', version: session.version + 1, state: finishedState, turnTimer: null }, null);
  await repository.saveRoom({ ...room, status: 'finished' });
}

function privateHand(view: PlayerGameViewResponse, playerId: string): readonly Tile[] {
  const player = view.players.find((candidate) => candidate.id === playerId);
  const privatePlayer = player as { hand?: unknown } | undefined;

  if (!privatePlayer || !Array.isArray(privatePlayer.hand)) {
    throw new Error('Missing private hand for ' + playerId);
  }

  return privatePlayer.hand as readonly Tile[];
}

function createStandardWinTestHand(): readonly Tile[] {
  return [
    tile('red', 1), tile('blue', 1), tile('black', 1),
    tile('red', 2), tile('red', 3), tile('red', 4),
    tile('blue', 5), tile('blue', 6), tile('blue', 7), tile('blue', 8),
    tile('red', 9), tile('blue', 9, 2), tile('black', 9), tile('yellow', 9),
    tile('yellow', 13, 1, 'online-winning-discard'),
  ];
}

function createWinningRackLayoutWithSlots(hand: readonly Tile[]) {
  return {
    rows: [
      [...hand.slice(0, 10).map((tile) => tile.id), null, null, null, null],
      [...hand.slice(10, 14).map((tile) => tile.id), hand[14]?.id ?? null, null, null, null, null, null, null, null, null],
    ] as [Array<string | null>, Array<string | null>],
    groupBoundaries: [[3, 6, 10], [4]] as [number[], number[]],
  };
}

function tile(color: TileColor, number: TileNumber, copy = 1, id = 'online-win-' + color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function findCanonicalTile(tiles: readonly Tile[], candidate: Tile): Tile {
  const matchingTile = tiles.find(
    (tile) =>
      tile.kind === candidate.kind &&
      tile.copy === candidate.copy &&
      (tile.kind !== 'number' || (candidate.kind === 'number' && tile.color === candidate.color && tile.number === candidate.number)),
  );

  if (!matchingTile) {
    throw new Error('Missing canonical tile for test fixture.');
  }

  return matchingTile;
}

describe('online room service', () => {
  it('creates a waiting room with the host on the first seat', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);

    expect(room.roomCode).toBe('AAAAAA');
    expect(room.gameId).toBeNull();
    expect(room.hostMemberId).toBe('p1');
    expect(room.seats[0].member?.memberId).toBe('p1');
    expect(room.status).toBe('waiting');
  });

  it('loads a waiting lobby room without an active game or turn timer', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);
    const loaded = await service.getRoomView(room.roomCode, players[0]);

    expect(loaded.status).toBe('waiting');
    expect(loaded.gameId).toBeNull();
    expect(loaded.seats[0].member?.memberId).toBe('p1');
  });

  it('uses the current identity display name when creating a new room', async () => {
    const { service } = createService();
    const room = await service.createRoom({ playerId: 'p1', displayName: 'Testspieler' });

    expect(room.members.find((member) => member.memberId === 'p1')?.displayName).toBe('Testspieler');
    expect(room.seats[0].member?.displayName).toBe('Testspieler');
  });

  it('joins humans into the next free seats', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);
    const joined = await service.joinRoom(room.roomCode, players[1]);

    expect(joined.seats[1].member?.memberId).toBe('p2');
    expect(joined.members).toHaveLength(2);
  });

  it('lets a guest leave a waiting room and frees the seat for a bot', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);
    await service.joinRoom(room.roomCode, players[1]);

    await service.leaveRoom(room.roomCode, players[1]);
    const hostView = await service.getRoomView(room.roomCode, players[0]);

    expect(hostView.members.some((member) => member.memberId === 'p2')).toBe(false);
    expect(hostView.seats[1]?.member).toBeNull();

    const withBot = await service.addBot(room.roomCode, players[0], 'medium');
    expect(withBot.seats[1]?.member?.type).toBe('bot');
  });

  it('transfers the waiting-room host role to the next human when the host leaves', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);
    await service.joinRoom(room.roomCode, players[1]);

    await service.leaveRoom(room.roomCode, players[0]);
    const guestView = await service.getRoomView(room.roomCode, players[1]);

    expect(guestView.hostMemberId).toBe('p2');
    expect(guestView.ownMemberId).toBe('p2');
  });

  it('closes a waiting room that has no humans after its host leaves', async () => {
    const { repository, service } = createService();
    const room = await service.createRoom(players[0]);
    await service.addBot(room.roomCode, players[0], 'easy');

    await service.leaveRoom(room.roomCode, players[0]);

    expect((await repository.findRoomByCode(room.roomCode))?.status).toBe('closed');
  });

  it('updates an existing waiting-room membership with the current display name on reconnect', async () => {
    const { service } = createService();
    const room = await service.createRoom({ playerId: 'p1', displayName: 'Arda' });
    const rejoined = await service.joinRoom(room.roomCode, { playerId: 'p1', displayName: 'Testspieler' });

    expect(rejoined.members.find((member) => member.memberId === 'p1')?.displayName).toBe('Testspieler');
    expect(rejoined.seats[0].member?.displayName).toBe('Testspieler');
  });

  it('rejects a fifth member', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);

    await service.joinRoom(room.roomCode, players[1]);
    await service.joinRoom(room.roomCode, players[2]);
    await service.joinRoom(room.roomCode, players[3]);

    await expect(service.joinRoom(room.roomCode, { playerId: 'p5', displayName: 'Ece' })).rejects.toMatchObject({ code: 'ROOM_FULL' });
  });

  it('lets only the host add bots', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);

    await expect(service.addBot(room.roomCode, players[1], 'medium')).rejects.toMatchObject({ code: 'NOT_ROOM_MEMBER' });

    const updated = await service.addBot(room.roomCode, players[0], 'hard');
    expect(updated.seats[1].member?.type).toBe('bot');
    expect(updated.seats[1].member?.botDifficulty).toBe('hard');
  });

  it('rejects moving onto an occupied seat', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);

    await service.joinRoom(room.roomCode, players[1]);

    await expect(service.changeSeat(room.roomCode, players[1], 0)).rejects.toMatchObject({ code: 'SEAT_TAKEN' });
  });

  it('requires four occupied seats before starting', async () => {
    const { service } = createService();
    const room = await service.createRoom(players[0]);

    await expect(service.startGame(room.roomCode, players[0])).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('starts a game without exposing opponent hands', async () => {
    const { game } = await createHumanGame();
    const ownPlayer = game.players.find((player) => player.id === 'p1');
    const opponent = game.players.find((player) => player.id === 'p2');

    expect(game.drawPileCount).toBeGreaterThan(0);
    expect(ownPlayer && 'hand' in ownPlayer).toBe(true);
    expect(opponent && 'hand' in opponent).toBe(false);
  });

  it('keeps an active game intact when a host leaves and lets that member rejoin', async () => {
    const { service, roomCode, game } = await createHumanGame();

    await service.leaveRoom(roomCode, players[0]);
    const afterHostLeave = await service.getRoomView(roomCode, players[1]);

    expect(afterHostLeave.hostMemberId).toBe('p2');
    expect(afterHostLeave.gameId).toBe(game.gameId);
    expect(afterHostLeave.status).toBe('playing');
    expect(afterHostLeave.members.find((member) => member.memberId === 'p1')?.connected).toBe(false);

    const resumed = await service.joinRoom(roomCode, players[0]);
    expect(resumed.status).toBe('playing');
    expect(resumed.members.find((member) => member.memberId === 'p1')?.connected).toBe(true);
  });

  it('exposes the viewer previous discard from the server-side player order', async () => {
    const { game } = await createHumanGame();

    expect(game.takeableDiscard.playerId).toBe('p4');
    expect(game.takeableDiscard.topTile).toBeNull();
    expect(game.takeableDiscard.canTake).toBe(false);
  });
});

describe('online game commands', () => {
  it('uses discardTile for a discard command', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];
    const result = await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[0]);

    expect(result.game?.version).toBe(2);
    expect((result.game as PlayerGameViewResponse).discardPiles.find((pile) => pile.playerId === 'p1')?.topTile?.id).toBe(tile.id);
    expect(privateHand(result.game as PlayerGameViewResponse, 'p1')).toHaveLength(privateHand(game, 'p1').length - 1);
  });

  it('uses drawTileFromPile for a draw command and hides the drawn tile id in the action summary', async () => {
    const { service, game } = await createHumanGame();
    const firstTile = privateHand(game, 'p1')[0];
    const afterDiscard = await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', firstTile.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    const afterDraw = await service.submitGameCommand(command(p2View, 'drawFromPile', 'cmd-2'), players[1]);

    expect(afterDiscard.ok).toBe(true);
    expect((afterDraw.game as PlayerGameViewResponse).lastAction).toMatchObject({ type: 'drawFromPile', tileId: null });
    expect(privateHand(afterDraw.game as PlayerGameViewResponse, 'p2')).toHaveLength(privateHand(p2View, 'p2').length + 1);
  });

  it('uses takePreviousDiscard for a previous discard command', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[0]);

    const p2View = await service.getPlayerGameView(game.gameId, players[1]);

    expect(p2View.takeableDiscard).toMatchObject({
      playerId: 'p1',
      canTake: true,
    });
    expect(p2View.takeableDiscard.topTile?.id).toBe(tile.id);

    const afterTake = await service.submitGameCommand(command(p2View, 'takePreviousDiscard', 'cmd-2'), players[1]);
    const afterTakeView = afterTake.game as PlayerGameViewResponse;

    expect(privateHand(afterTakeView, 'p2')).toHaveLength(15);
    expect(privateHand(afterTakeView, 'p2').filter((candidate) => candidate.id === tile.id)).toHaveLength(1);
    expect(afterTakeView.discardPiles.find((pile) => pile.playerId === 'p1')?.topTile).toBeNull();
    expect(afterTakeView.phase).toBe('waitingForDiscard');
    expect(afterTakeView.version).toBe(p2View.version + 1);
    await expect(service.submitGameCommand(command(afterTakeView, 'drawFromPile', 'cmd-3'), players[1])).rejects.toMatchObject({
      code: 'INVALID_COMMAND',
    });
    expect((await service.getPlayerGameView(game.gameId, players[1])).version).toBe(afterTakeView.version);
  });

  it('returns takeableDiscard without foreign hand IDs', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[0]);

    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    const opponentViews = p2View.players.filter((player) => player.id !== 'p2');

    expect(p2View.takeableDiscard.topTile?.id).toBe(tile.id);
    expect(p2View.discardPiles.find((pile) => pile.playerId === 'p1')?.topTile?.id).toBe(tile.id);
    expect(opponentViews.every((player) => !('hand' in player))).toBe(true);
  });

  it('rejects invalid win declarations without changing the version or removing the rack tile', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];
    const handBefore = privateHand(game, 'p1').map((candidate) => candidate.id);

    await expect(service.submitGameCommand(command(game, 'discardAndDeclareWin', 'cmd-win', tile.id), players[0])).rejects.toMatchObject({
      code: 'INVALID_COMMAND',
    });

    const afterRejectedWin = await service.getPlayerGameView(game.gameId, players[0]);

    expect(afterRejectedWin.version).toBe(game.version);
    expect(privateHand(afterRejectedWin, 'p1').map((candidate) => candidate.id)).toEqual(handBefore);
  });

  it('finishes a valid online win from a 28-slot rack layout with empty slots', async () => {
    const { repository, service, game } = await createHumanGame();
    const session = await repository.loadGame(game.gameId);

    if (!session) {
      throw new Error('Missing test game session.');
    }

    const winningHand = createStandardWinTestHand();
    const tiles = createTileSet();
    const indicatorTile = findCanonicalTile(tiles, tile('red', 5)) as Extract<Tile, { kind: 'number' }>;
    const normalizedWinningHand = winningHand.map((candidate) => findCanonicalTile(tiles, candidate));
    const assignedTileIds = new Set([indicatorTile.id, ...normalizedWinningHand.map((candidate) => candidate.id)]);
    const winningState: typeof session.state = {
      ...session.state,
      phase: 'waitingForDiscard',
      activePlayerId: 'p1',
      indicatorTile,
      okeyTile: { color: 'red', number: 6 },
      players: session.state.players.map((player) =>
        player.id === 'p1' ? { ...player, hand: normalizedWinningHand } : { ...player, hand: [] },
      ),
      drawPile: tiles.filter((candidate) => !assignedTileIds.has(candidate.id)),
      discardPiles: Object.fromEntries(session.state.players.map((player) => [player.id, []])),
    };
    await repository.saveGame({ ...session, state: winningState }, null);

    const winningView = await service.getPlayerGameView(game.gameId, players[0]);
    const discardedTile = normalizedWinningHand.at(-1);

    if (!discardedTile) {
      throw new Error('Missing winning discard tile.');
    }

    const result = await service.submitGameCommand(
      {
        commandId: 'cmd-valid-win',
        gameId: winningView.gameId,
        playerId: winningView.selfPlayerId,
        expectedVersion: winningView.version,
        type: 'discardAndDeclareWin',
        tileId: discardedTile.id,
        visibleArrangement: removeTileFromRack(createWinningRackLayoutWithSlots(normalizedWinningHand), discardedTile.id),
      },
      players[0],
    );

    expect(result.game).toMatchObject({ status: 'finished', result: { winnerId: 'p1' }, turnTimer: null });
    expect((await service.getPlayerGameView(game.gameId, players[0])).status).toBe('finished');
  });

  it('returns duplicate results idempotently', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];
    const move = command(game, 'discardTile', 'cmd-1', tile.id);
    const first = await service.submitGameCommand(move, players[0]);
    const second = await service.submitGameCommand(move, players[0]);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.game?.version).toBe(first.game?.version);
  });

  it('does not apply a duplicate takePreviousDiscard command twice', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[0]);

    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    const takeCommand = command(p2View, 'takePreviousDiscard', 'cmd-take');
    const first = await service.submitGameCommand(takeCommand, players[1]);
    const duplicate = await service.submitGameCommand(takeCommand, players[1]);
    const firstView = first.game as PlayerGameViewResponse;
    const duplicateView = duplicate.game as PlayerGameViewResponse;

    expect(first.duplicate).toBe(false);
    expect(duplicate.duplicate).toBe(true);
    expect(duplicateView.version).toBe(firstView.version);
    expect(privateHand(duplicateView, 'p2').filter((candidate) => candidate.id === tile.id)).toHaveLength(1);
    expect(duplicateView.discardPiles.find((pile) => pile.playerId === 'p1')?.topTile).toBeNull();
  });

  it('rejects stale expected versions', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];
    const stale: OnlineGameCommand = { ...command(game, 'discardTile', 'cmd-1', tile.id), expectedVersion: 99 };

    await expect(service.submitGameCommand(stale, players[0])).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('rejects commands from non-active players', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];
    const wrongPlayerCommand: OnlineGameCommand = { ...command(game, 'discardTile', 'cmd-1', tile.id), playerId: 'p2' };

    await expect(service.submitGameCommand(wrongPlayerCommand, players[1])).rejects.toMatchObject({ code: 'NOT_ACTIVE_PLAYER' });
  });

  it('rejects commands whose player id does not match the identity', async () => {
    const { service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];

    await expect(service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[1])).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('keeps command events free of hidden draw tile ids', async () => {
    const { repository, service, game } = await createHumanGame();
    const tile = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-1', tile.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    await service.submitGameCommand(command(p2View, 'drawFromPile', 'cmd-2'), players[1]);

    const events = await repository.getEvents((await repository.findRoomByCode(game.roomCode))?.roomId ?? '');
    const drawEvent = events.find((event) => event.type === 'playerDrew');

    expect(drawEvent?.payload).not.toHaveProperty('tileId');
  });
});

describe('online turn timers', () => {
  it('derives a fresh online turn timer when loading an old game without one', async () => {
    const { repository, service, game } = await createHumanGame();
    const session = await repository.loadGame(game.gameId);

    if (!session) {
      throw new Error('Missing test session.');
    }

    await repository.saveGame({ ...session, turnTimer: null }, null);

    const reloaded = await service.getPlayerGameView(game.gameId, players[0]);

    expect(reloaded.turnTimer).toMatchObject({ activePlayerId: 'p1', kind: 'human', durationMs: ONLINE_HUMAN_TURN_MS });
  });

  it('rejects timer commands for games that have not been started', async () => {
    const { service } = createService();

    await expect(
      service.submitTurnTimerCommand(
        {
          commandId: 'cmd-missing-game-timer',
          gameId: 'missing-game',
          expectedVersion: 1,
          activePlayerId: 'p1',
          turnKey: 'p1:1',
          type: 'timeoutTurn',
        },
        players[0],
      ),
    ).rejects.toMatchObject({ code: 'GAME_NOT_FOUND' });
  });

  it('starts human online turns with forty-five seconds for host and guests', async () => {
    const { service, game } = await createHumanGame();
    const firstTile = privateHand(game, 'p1')[0];
    const afterHostDiscard = await service.submitGameCommand(command(game, 'discardTile', 'cmd-human-timer-1', firstTile.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);

    expect(game.turnTimer).toMatchObject({ activePlayerId: 'p1', kind: 'human', durationMs: ONLINE_HUMAN_TURN_MS });
    expect((afterHostDiscard.game as PlayerGameViewResponse).turnTimer).toMatchObject({ activePlayerId: 'p2', kind: 'human', durationMs: ONLINE_HUMAN_TURN_MS });
    expect(p2View.turnTimer).toMatchObject({ activePlayerId: 'p2', kind: 'human', durationMs: ONLINE_HUMAN_TURN_MS });
    expect(ONLINE_HUMAN_TURN_MS).toBe(45_000);
    expect(p2View.turnTimer?.deadlineAt).toBe((p2View.turnTimer?.startedAt ?? 0) + 45_000);
  });

  it('keeps the same human turn timer after drawing instead of resetting rack-visible state', async () => {
    const { service, game } = await createHumanGame();
    const firstTile = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-human-timer-2', firstTile.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    const beforeTurnKey = p2View.turnTimer?.turnKey;
    const afterDraw = await service.submitGameCommand(command(p2View, 'drawFromPile', 'cmd-human-timer-3'), players[1]);

    expect((afterDraw.game as PlayerGameViewResponse).turnTimer?.turnKey).toBe(beforeTurnKey);
    expect((afterDraw.game as PlayerGameViewResponse).turnTimer?.deadlineAt).toBe(p2View.turnTimer?.deadlineAt);
  });

  it('uses production-safe difficulty-based thinking time for online bots', async () => {
    const durations: Readonly<Record<BotDifficulty, number>> = { easy: 8500, medium: 9000, hard: 9500 };

    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const { service, game } = await createHostBotGame(difficulty);
      const tile = privateHand(game, 'p1')[0];
      const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-delay-' + difficulty, tile.id), players[0]);
      const botTimer = (afterHuman.game as PlayerGameViewResponse).turnTimer;

      expect(botTimer).toMatchObject({ kind: 'bot', durationMs: durations[difficulty] });
    }

    expect(ONLINE_BOT_TURN_MS_BY_DIFFICULTY).toEqual(durations);
  });

  it('prepares a bot turn before its deadline and applies the prepared result once due', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-prepare-bot-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const prepare = timerCommand(botReady, 'botTurn', 'cmd-prepare-bot-turn');

    await Promise.all([
      service.prepareBotTurn(prepare, players[0]),
      service.prepareBotTurn({ ...prepare, commandId: 'cmd-prepare-bot-turn-duplicate' }, players[0]),
    ]);
    setNow(botReady.turnTimer?.deadlineAt ?? 0);

    const applied = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-apply-prepared-bot-turn'), players[0]);

    expect(applied.duplicate).toBe(false);
    expect((applied.game as PlayerGameViewResponse).version).toBe(botReady.version + 1);
    expect((applied.game as PlayerGameViewResponse).activePlayerId).not.toBe(botReady.activePlayerId);
  }, 20_000);

  it('persists a prepared bot turn so another service instance can apply it at the deadline', async () => {
    const { repository, service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-persistent-prepare-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const prepare = timerCommand(botReady, 'botTurn', 'cmd-persistent-prepare');

    await service.prepareBotTurn(prepare, players[0]);

    const prepared = await repository.getPreparedBotTurn({
      gameId: botReady.gameId,
      expectedVersion: botReady.version,
      turnKey: botReady.turnTimer?.turnKey ?? '',
      activePlayerId: botReady.activePlayerId,
    });

    expect(prepared).toBeTruthy();

    setNow(botReady.turnTimer?.deadlineAt ?? 0);

    const secondService = new OnlineGameService(repository, { now: () => botReady.turnTimer?.deadlineAt ?? 0 });
    const applied = await secondService.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-apply-persistent-prepare'), players[0]);

    expect(applied.duplicate).toBe(false);
    expect((applied.game as PlayerGameViewResponse).version).toBe(botReady.version + 1);
    expect((applied.game as PlayerGameViewResponse).activePlayerId).not.toBe(botReady.activePlayerId);
  }, 20_000);

  it('allows a non-host room member to precompute a bot turn', async () => {
    const { repository, service, game } = await createMixedBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-non-host-prepare-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;

    await service.prepareBotTurn(timerCommand(botReady, 'botTurn', 'cmd-non-host-prepare'), players[1]);

    await expect(repository.getPreparedBotTurn({
      gameId: botReady.gameId,
      expectedVersion: botReady.version,
      turnKey: botReady.turnTimer?.turnKey ?? '',
      activePlayerId: botReady.activePlayerId,
    })).resolves.toBeTruthy();
  }, 20_000);

  it('keeps simultaneous bot precompute requests idempotent', async () => {
    const { repository, service, game } = await createMixedBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-concurrent-prepare-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const prepare = timerCommand(botReady, 'botTurn', 'cmd-concurrent-prepare');

    await Promise.all([
      service.prepareBotTurn(prepare, players[0]),
      service.prepareBotTurn({ ...prepare, commandId: 'cmd-concurrent-prepare-2' }, players[1]),
    ]);

    const prepared = await repository.getPreparedBotTurn({
      gameId: botReady.gameId,
      expectedVersion: botReady.version,
      turnKey: botReady.turnTimer?.turnKey ?? '',
      activePlayerId: botReady.activePlayerId,
    });

    expect(prepared).toBeTruthy();
  }, 20_000);

  it('does not apply a prepared bot result after its expected version becomes stale', async () => {
    const { repository, service, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-stale-prepare-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const prepare = timerCommand(botReady, 'botTurn', 'cmd-stale-prepare');

    await service.prepareBotTurn(prepare, players[0]);
    const session = await repository.loadGame(botReady.gameId);

    if (!session) {
      throw new Error('Missing test session.');
    }

    await repository.saveGame({ ...session, version: session.version + 1 }, null);

    await expect(service.submitTurnTimerCommand(prepare, players[0])).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  }, 20_000);

  it('runs one active online bot turn after its medium-difficulty timer command', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;

    expect(botReady.turnTimer).toMatchObject({ activePlayerId: botReady.activePlayerId, kind: 'bot', durationMs: ONLINE_BOT_TURN_MS_BY_DIFFICULTY.medium });

    setNow(botReady.turnTimer?.deadlineAt ?? 0);
    const botResult = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-turn'), players[0]);
    const botView = botResult.game as PlayerGameViewResponse;

    expect(botResult.duplicate).toBe(false);
    expect(botView.version).toBe(botReady.version + 1);
    expect(botView.activePlayerId).not.toBe(botReady.activePlayerId);
    expect(botView.turnTimer?.kind).toBe('bot');
  }, 20_000);

  it('allows a non-host room member to trigger a due online bot turn check', async () => {
    const { service, setNow, game } = await createMixedBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-non-host-bot-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;

    expect(botReady.players.find((player) => player.id === botReady.activePlayerId)?.memberType).toBe('bot');

    setNow(botReady.turnTimer?.deadlineAt ?? 0);
    const botResult = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-non-host-bot-due'), players[1]);
    const botView = botResult.game as PlayerGameViewResponse;

    expect(botView.version).toBe(botReady.version + 1);
    expect(botView.activePlayerId).not.toBe(botReady.activePlayerId);
  }, 20_000);

  it('waits for near-deadline online bot timer commands but rejects commands that are too early', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-early-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const deadlineAt = botReady.turnTimer?.deadlineAt ?? 0;

    setNow(deadlineAt - ONLINE_BOT_TIMER_EARLY_COMMAND_GRACE_MS - 1);
    await expect(service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-too-early'), players[0])).rejects.toMatchObject({
      code: 'TIMER_NOT_DUE',
      retryAfterMs: ONLINE_BOT_TIMER_EARLY_COMMAND_GRACE_MS + 1,
    });

    setNow(deadlineAt - 5);
    const applied = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-near-deadline'), players[0]);

    expect(applied.game?.version).toBe(botReady.version + 1);
  }, 20_000);

  it('does not apply duplicate online bot timer commands twice', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-dup-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const timer = timerCommand(botReady, 'botTurn', 'cmd-bot-dup');
    setNow(botReady.turnTimer?.deadlineAt ?? 0);
    const first = await service.submitTurnTimerCommand(timer, players[0]);
    const second = await service.submitTurnTimerCommand(timer, players[0]);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.game?.version).toBe(first.game?.version);
  }, 15_000);

  it('returns the current game view for a second distinct bot timer command for the same stale turn', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-two-clients-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    setNow(botReady.turnTimer?.deadlineAt ?? 0);

    const first = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-client-one'), players[0]);
    const second = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-client-two'), players[0]);

    expect(second.duplicate).toBe(true);
    expect(second.game?.version).toBe(first.game?.version);
    expect(second.game?.activePlayerId).toBe(first.game?.activePlayerId);
  }, 20_000);

  it('returns the current game view for stale bot timer races across service instances', async () => {
    const { repository, service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-instance-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const deadlineAt = botReady.turnTimer?.deadlineAt ?? 0;

    setNow(deadlineAt);
    const first = await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-instance-one'), players[0]);
    const secondService = new OnlineGameService(repository, { now: () => deadlineAt });
    const second = await secondService.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-instance-two'), players[0]);

    expect(second.duplicate).toBe(true);
    expect(second.game?.version).toBe(first.game?.version);
    expect(second.game?.activePlayerId).toBe(first.game?.activePlayerId);
  }, 20_000);

  it('ignores stale prepare-bot-turn requests because production execution does not depend on preparation', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-stale-prepare-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;

    setNow(botReady.turnTimer?.deadlineAt ?? 0);
    await service.submitTurnTimerCommand(timerCommand(botReady, 'botTurn', 'cmd-bot-before-stale-prepare'), players[0]);

    await expect(service.prepareBotTurn(timerCommand(botReady, 'botTurn', 'cmd-bot-stale-prepare'), players[0])).resolves.toBeUndefined();
  }, 20_000);

  it('rejects human timeout commands from non-host room members', async () => {
    const { service, setNow, game } = await createHumanGame();
    const discarded = privateHand(game, 'p1')[0];
    const afterDiscard = await service.submitGameCommand(command(game, 'discardTile', 'cmd-non-host-timeout-ready', discarded.id), players[0]);
    const p2View = afterDiscard.game as PlayerGameViewResponse;

    setNow(p2View.turnTimer?.deadlineAt ?? 0);

    await expect(service.submitTurnTimerCommand(timerCommand(p2View, 'timeoutTurn', 'cmd-non-host-timeout'), players[2])).rejects.toMatchObject({
      code: 'NOT_ROOM_HOST',
    });
  });

  it('rejects stale timer commands after a version change', async () => {
    const { service, setNow, game } = await createHostBotGame();
    const tile = privateHand(game, 'p1')[0];
    const afterHuman = await service.submitGameCommand(command(game, 'discardTile', 'cmd-bot-stale-ready', tile.id), players[0]);
    const botReady = afterHuman.game as PlayerGameViewResponse;
    const stale: OnlineTurnTimerCommand = { ...timerCommand(botReady, 'botTurn', 'cmd-bot-stale'), expectedVersion: 99 };

    setNow(botReady.turnTimer?.deadlineAt ?? 0);
    await expect(service.submitTurnTimerCommand(stale, players[0])).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('times out a human by taking the previous discard and discarding the same tile', async () => {
    const { service, setNow, game } = await createHumanGame();
    const discarded = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-timeout-discard-1', discarded.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    setNow(p2View.turnTimer?.deadlineAt ?? 0);
    const timeout = await service.submitTurnTimerCommand(timerCommand(p2View, 'timeoutTurn', 'cmd-timeout-discard-2'), players[0]);
    const timeoutView = timeout.game as PlayerGameViewResponse;

    expect(timeoutView.discardPiles.find((pile) => pile.playerId === 'p1')?.topTile).toBeNull();
    expect(timeoutView.discardPiles.find((pile) => pile.playerId === 'p2')?.topTile?.id).toBe(discarded.id);
    expect(timeoutView.activePlayerId).toBe('p3');
  });

  it('continues with the existing human timeout after the active guest leaves', async () => {
    const { service, setNow, roomCode, game } = await createHumanGame();
    const discarded = privateHand(game, 'p1')[0];

    const afterDiscard = await service.submitGameCommand(command(game, 'discardTile', 'cmd-leave-timeout-1', discarded.id), players[0]);
    const activeGuestView = afterDiscard.game as PlayerGameViewResponse;
    await service.leaveRoom(roomCode, players[1]);
    setNow(activeGuestView.turnTimer?.deadlineAt ?? 0);

    const timeout = await service.submitTurnTimerCommand(timerCommand(activeGuestView, 'timeoutTurn', 'cmd-leave-timeout-2'), players[0]);
    const timeoutView = timeout.game as PlayerGameViewResponse;

    expect(timeoutView.activePlayerId).toBe('p3');
    expect((await service.getRoomView(roomCode, players[0])).members.find((member) => member.memberId === 'p2')?.connected).toBe(false);
  });

  it('times out a human by discarding the tile drawn earlier in the same turn', async () => {
    const { repository, service, setNow, game } = await createHumanGame();
    const discarded = privateHand(game, 'p1')[0];

    await service.submitGameCommand(command(game, 'discardTile', 'cmd-timeout-drawn-1', discarded.id), players[0]);
    const p2View = await service.getPlayerGameView(game.gameId, players[1]);
    const sessionBeforeDraw = await repository.loadGame(game.gameId);
    const drawnTile = sessionBeforeDraw?.state.drawPile[0];
    const afterDraw = await service.submitGameCommand(command(p2View, 'drawFromPile', 'cmd-timeout-drawn-2'), players[1]);
    setNow((afterDraw.game as PlayerGameViewResponse).turnTimer?.deadlineAt ?? 0);
    const timeout = await service.submitTurnTimerCommand(timerCommand(afterDraw.game as PlayerGameViewResponse, 'timeoutTurn', 'cmd-timeout-drawn-3'), players[0]);
    const timeoutView = timeout.game as PlayerGameViewResponse;

    expect(drawnTile).toBeTruthy();
    expect(timeoutView.discardPiles.find((pile) => pile.playerId === 'p2')?.topTile?.id).toBe(drawnTile?.id);
    expect(timeoutView.activePlayerId).toBe('p3');
  });

  it('stops timers and rejects timer commands after the game is finished', async () => {
    const { repository, service, game } = await createHostBotGame();
    await markGameFinished(repository, game);
    const finishedView = await service.getPlayerGameView(game.gameId, players[0]);

    expect(finishedView.status).toBe('finished');
    expect(finishedView.turnTimer).toBeNull();
    await expect(service.submitTurnTimerCommand(timerCommand(finishedView, 'botTurn', 'cmd-finished-timer'), players[0])).rejects.toMatchObject({
      code: 'GAME_ALREADY_FINISHED',
    });
  });
});

describe('online rematch flow', () => {
  it('lets the host start a new game in the same finished room', async () => {
    const { repository, service, roomCode, game } = await createHumanGame();
    await markGameFinished(repository, game);

    const restarted = await service.startGame(roomCode, players[0]);

    expect(restarted.room.status).toBe('playing');
    expect(restarted.room.members).toHaveLength(4);
    expect(restarted.room.gameId).not.toBe(game.gameId);
    expect(restarted.game.gameId).toBe(restarted.room.gameId);
    expect(restarted.game.status).toBe('active');
    expect(restarted.game.turnTimer).toMatchObject({ kind: 'human', durationMs: ONLINE_HUMAN_TURN_MS });
  });

  it('does not let guests start a new game in a finished room', async () => {
    const { repository, service, roomCode, game } = await createHumanGame();
    await markGameFinished(repository, game);

    await expect(service.startGame(roomCode, players[1])).rejects.toMatchObject({ code: 'NOT_ROOM_HOST' });
  });
});

function command(
  game: PlayerGameViewResponse,
  type: OnlineGameCommand['type'],
  commandId: string,
  tileId?: string,
): OnlineGameCommand {
  if (type === 'discardTile' || type === 'discardAndDeclareWin') {
    if (type === 'discardAndDeclareWin') {
      const hand = privateHand(game, game.selfPlayerId);
      const layout = createRackLayout(hand);

      return {
        commandId,
        gameId: game.gameId,
        playerId: game.selfPlayerId,
        expectedVersion: game.version,
        type,
        tileId: tileId ?? 'missing',
        visibleArrangement: removeTileFromRack(layout, tileId ?? 'missing'),
      };
    }

    return { commandId, gameId: game.gameId, playerId: game.selfPlayerId, expectedVersion: game.version, type, tileId: tileId ?? 'missing' };
  }

  return { commandId, gameId: game.gameId, playerId: game.selfPlayerId, expectedVersion: game.version, type };
}

function timerCommand(game: PlayerGameViewResponse, type: OnlineTurnTimerCommand['type'], commandId: string): OnlineTurnTimerCommand {
  return {
    commandId,
    gameId: game.gameId,
    expectedVersion: game.version,
    activePlayerId: game.activePlayerId,
    turnKey: game.turnTimer?.turnKey ?? '',
    type,
  };
}
