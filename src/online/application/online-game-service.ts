import { executeBotTurn } from '@/bots/strategy';
import { GameRuleError } from '@/game-engine/errors';
import { getTakeablePreviousDiscard } from '@/game-engine/player-order';
import { type RandomSource } from '@/game-engine/shuffle';
import { InvalidVisibleWinningArrangementError } from '@/game-engine/visible-winning';
import { createInitialGameState, discardTile, discardTileAndDeclareVisibleWin, drawTileFromPile, takePreviousDiscard } from '@/game-engine/state';
import type { BotDifficulty, GameState, Player, Tile } from '@/types/game';
import { logOnlineBotTiming } from '../diagnostics/bot-timing-logs';
import { isOnlineGameError, OnlineGameError } from '../domain/errors';
import { createRoomCode, normalizeRoomCode, type RandomBytes } from '../domain/room-code';
import { ONLINE_BOT_TIMER_EARLY_COMMAND_GRACE_MS } from '../domain/turn-timer-command-timing';
import {
  createOnlineTurnTimerState,
  getActivePlayer,
  updateOnlineTurnTimerState,
} from '../domain/turn-timer';
import type {
  OnlineCommandResult,
  OnlineGameCommand,
  OnlineGameEvent,
  OnlineGameSession,
  OnlinePlayerIdentity,
  OnlineRoom,
  OnlineTurnTimerCommand,
  PlayerGameViewResponse,
  RoomMember,
  RoomSeat,
  RoomView,
} from '../domain/types';
import type { OnlineGameRepository } from '../repository/online-game-repository';
import { createPlayerGameView, createRoomView } from '../views/game-views';

type IdFactory = () => string;
type Clock = () => number;
type PreparedOnlineBotTurn = Readonly<{
  gameId: string;
  turnKey: string;
  expectedVersion: number;
  activePlayerId: string;
  state: GameState;
}>;

export type OnlineGameServiceOptions = Readonly<{
  now?: Clock;
  createId?: IdFactory;
  randomBytes?: RandomBytes;
  random?: RandomSource;
}>;

export class OnlineGameService {
  private readonly now: Clock;
  private readonly createId: IdFactory;
  private readonly randomBytes?: RandomBytes;
  private readonly random?: RandomSource;
  private readonly preparedBotTurns = new Map<string, Promise<PreparedOnlineBotTurn>>();

  constructor(
    private readonly repository: OnlineGameRepository,
    options: OnlineGameServiceOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.createId = options.createId ?? (() => crypto.randomUUID());
    this.randomBytes = options.randomBytes;
    this.random = options.random;
  }

  async createRoom(identity: OnlinePlayerIdentity): Promise<RoomView> {
    const now = this.now();
    const room: OnlineRoom = {
      roomId: this.createId(),
      roomCode: await this.createUniqueRoomCode(),
      status: 'waiting',
      hostMemberId: identity.playerId,
      members: [createHumanMember(identity, now)],
      seats: createEmptySeats().map((seat) => (seat.seatIndex === 0 ? { ...seat, memberId: identity.playerId } : seat)),
      gameId: null,
      createdAt: now,
      updatedAt: now,
    };

    await this.repository.createRoom(room);
    await this.repository.appendEvents([this.createEvent(room, null, 0, 'roomCreated', { memberId: identity.playerId })]);

    return createRoomView(room, identity.playerId);
  }

  async joinRoom(roomCode: string, identity: OnlinePlayerIdentity): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    const existingMember = room.members.find((member) => member.memberId === identity.playerId);

    if (existingMember) {
      const nextRoom = this.updateRoom(room, {
        members: room.members.map((member) =>
          member.memberId === identity.playerId ? { ...member, displayName: identity.displayName, connected: true } : member,
        ),
      });
      await this.repository.saveRoom(nextRoom);

      return createRoomView(nextRoom, identity.playerId);
    }

    assertRoomAcceptsLobbyChanges(room);

    const freeSeat = findFreeSeat(room);

    if (!freeSeat) {
      throw new OnlineGameError('ROOM_FULL', 'Der Raum ist voll.');
    }

    const nextRoom = this.updateRoom(room, {
      members: [...room.members, createHumanMember(identity, this.now())],
      seats: room.seats.map((seat) => (seat.seatIndex === freeSeat.seatIndex ? { ...seat, memberId: identity.playerId } : seat)),
      hostMemberId: room.hostMemberId ?? identity.playerId,
    });

    await this.repository.saveRoom(nextRoom);
    await this.repository.appendEvents([this.createEvent(nextRoom, null, 0, 'playerJoined', { memberId: identity.playerId })]);

    return createRoomView(nextRoom, identity.playerId);
  }

  async getRoomView(roomCode: string, identity: OnlinePlayerIdentity): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    assertRoomMember(room, identity.playerId);

    return createRoomView(room, identity.playerId);
  }

  async leaveRoom(roomCode: string, identity: OnlinePlayerIdentity): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    assertRoomMember(room, identity.playerId);

    if (room.status === 'playing') {
      const nextHost =
        room.hostMemberId === identity.playerId
          ? room.members.find((member) => member.memberId !== identity.playerId && member.type === 'human' && member.connected)?.memberId ?? room.hostMemberId
          : room.hostMemberId;
      const nextRoom = this.updateRoom(room, {
        members: room.members.map((member) => (member.memberId === identity.playerId ? { ...member, connected: false } : member)),
        hostMemberId: nextHost,
      });
      await this.repository.saveRoom(nextRoom);
      await this.repository.appendEvents([this.createEvent(nextRoom, room.gameId, 0, 'playerLeft', { memberId: identity.playerId })]);

      return createRoomView(nextRoom, identity.playerId);
    }

    const remainingMembers = room.members.filter((member) => member.memberId !== identity.playerId);
    const nextHost = remainingMembers.find((member) => member.type === 'human')?.memberId ?? null;
    const nextRoom = this.updateRoom(room, {
      members: remainingMembers,
      seats: room.seats.map((seat) => (seat.memberId === identity.playerId ? { ...seat, memberId: null } : seat)),
      hostMemberId: nextHost,
      status: nextHost ? room.status : 'closed',
    });

    await this.repository.saveRoom(nextRoom);
    await this.repository.appendEvents([this.createEvent(nextRoom, null, 0, 'playerLeft', { memberId: identity.playerId })]);

    return createRoomView(nextRoom, identity.playerId);
  }

  async changeSeat(roomCode: string, identity: OnlinePlayerIdentity, seatIndex: RoomSeat['seatIndex']): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    assertRoomAcceptsLobbyChanges(room);
    assertRoomMember(room, identity.playerId);
    const targetSeat = room.seats.find((seat) => seat.seatIndex === seatIndex);

    if (!targetSeat) {
      throw new OnlineGameError('VALIDATION_ERROR', 'Dieser Sitzplatz existiert nicht.');
    }

    if (targetSeat.memberId && targetSeat.memberId !== identity.playerId) {
      throw new OnlineGameError('SEAT_TAKEN', 'Dieser Sitzplatz ist bereits belegt.');
    }

    const nextRoom = this.updateRoom(room, {
      seats: room.seats.map((seat) => {
        if (seat.memberId === identity.playerId) {
          return { ...seat, memberId: null };
        }

        return seat.seatIndex === seatIndex ? { ...seat, memberId: identity.playerId } : seat;
      }),
    });

    await this.repository.saveRoom(nextRoom);

    return createRoomView(nextRoom, identity.playerId);
  }

  async addBot(roomCode: string, identity: OnlinePlayerIdentity, difficulty: BotDifficulty): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    assertHost(room, identity.playerId);
    assertRoomAcceptsLobbyChanges(room);
    const freeSeat = findFreeSeat(room);

    if (!freeSeat) {
      throw new OnlineGameError('ROOM_FULL', 'Der Raum ist voll.');
    }

    const botMemberId = 'bot-' + room.roomId + '-' + freeSeat.seatIndex;
    const bot: RoomMember = {
      memberId: botMemberId,
      type: 'bot',
      displayName: 'Bot ' + (freeSeat.seatIndex + 1),
      connected: true,
      joinedAt: this.now(),
      botDifficulty: difficulty,
    };
    const nextRoom = this.updateRoom(room, {
      members: [...room.members, bot],
      seats: room.seats.map((seat) => (seat.seatIndex === freeSeat.seatIndex ? { ...seat, memberId: botMemberId } : seat)),
    });

    await this.repository.saveRoom(nextRoom);
    await this.repository.appendEvents([this.createEvent(nextRoom, null, 0, 'botAdded', { memberId: botMemberId, difficulty })]);

    return createRoomView(nextRoom, identity.playerId);
  }

  async removeBot(roomCode: string, identity: OnlinePlayerIdentity, seatIndex: RoomSeat['seatIndex']): Promise<RoomView> {
    const room = await this.loadRoomByCode(roomCode);
    assertHost(room, identity.playerId);
    assertRoomAcceptsLobbyChanges(room);
    const seat = room.seats.find((candidate) => candidate.seatIndex === seatIndex);
    const member = room.members.find((candidate) => candidate.memberId === seat?.memberId);

    if (!member || member.type !== 'bot') {
      throw new OnlineGameError('VALIDATION_ERROR', 'Auf diesem Sitzplatz sitzt kein Bot.');
    }

    const nextRoom = this.updateRoom(room, {
      members: room.members.filter((candidate) => candidate.memberId !== member.memberId),
      seats: room.seats.map((candidate) => (candidate.seatIndex === seatIndex ? { ...candidate, memberId: null } : candidate)),
    });

    await this.repository.saveRoom(nextRoom);
    await this.repository.appendEvents([this.createEvent(nextRoom, null, 0, 'botRemoved', { memberId: member.memberId })]);

    return createRoomView(nextRoom, identity.playerId);
  }

  async startGame(roomCode: string, identity: OnlinePlayerIdentity): Promise<{ room: RoomView; game: PlayerGameViewResponse }> {
    const room = await this.loadRoomByCode(roomCode);
    assertHost(room, identity.playerId);
    assertRoomCanStartGame(room);

    if (room.seats.some((seat) => !seat.memberId)) {
      throw new OnlineGameError('VALIDATION_ERROR', 'Ein Online-Spiel braucht genau vier besetzte Plaetze.');
    }

    const players = room.seats.map((seat): Player => {
      const member = room.members.find((candidate) => candidate.memberId === seat.memberId);

      if (!member) {
        throw new OnlineGameError('VALIDATION_ERROR', 'Ein Sitzplatz verweist auf kein Raummitglied.');
      }

      if (member.type === 'bot') {
        return {
          id: member.memberId,
          name: member.displayName,
          seatIndex: seat.seatIndex,
          playerType: 'bot',
          isBot: true,
          botDifficulty: member.botDifficulty ?? 'medium',
          hand: [],
        };
      }

      return {
        id: member.memberId,
        name: member.displayName,
        seatIndex: seat.seatIndex,
        playerType: 'human',
        isBot: false,
        hand: [],
      };
    });
    const gameId = this.createId();
    const state = createInitialGameState({ players, startingPlayerId: players[0].id, random: this.random });
    const session: OnlineGameSession = {
      gameId,
      roomId: room.roomId,
      status: 'active',
      version: 1,
      state,
      turnTimer: createOnlineTurnTimerState(state, this.now()),
      updatedAt: this.now(),
    };
    const nextRoom = this.updateRoom(room, { status: 'playing', gameId });

    await this.repository.saveGame(session, null);
    await this.repository.saveRoom(nextRoom);
    await this.repository.appendEvents([this.createEvent(nextRoom, gameId, session.version, 'gameStarted', { activePlayerId: state.activePlayerId })]);

    return {
      room: createRoomView(nextRoom, identity.playerId),
      game: createPlayerGameView(nextRoom, session, identity.playerId),
    };
  }

  async getPlayerGameView(gameId: string, identity: OnlinePlayerIdentity): Promise<PlayerGameViewResponse> {
    const { room, session } = await this.loadGameWithRoom(gameId);
    assertRoomMember(room, identity.playerId);
    const dueBotTurn = await this.resolveDueBotTurnForRead(room, session, identity);

    if (dueBotTurn?.game) {
      return dueBotTurn.game as PlayerGameViewResponse;
    }

    return createPlayerGameView(room, session, identity.playerId);
  }

  async prepareBotTurn(command: OnlineTurnTimerCommand, identity: OnlinePlayerIdentity): Promise<void> {
    if (command.type !== 'botTurn') {
      throw new OnlineGameError('INVALID_COMMAND', 'Nur Bot-Zuege koennen vorbereitet werden.');
    }

    const { room, session } = await this.loadGameWithRoom(command.gameId);
    assertRoomMember(room, identity.playerId);
    const activePlayer = getActivePlayer(session.state);
    const timer = session.turnTimer ?? createOnlineTurnTimerState(session.state, this.now());

    if (
      session.status === 'finished' ||
      session.state.status === 'finished' ||
      session.version !== command.expectedVersion ||
      !activePlayer?.isBot ||
      activePlayer.id !== command.activePlayerId ||
      !timer ||
      timer.kind !== 'bot' ||
      timer.activePlayerId !== command.activePlayerId
    ) {
      logOnlineBotTiming('BOT_PREPARE_SKIPPED', {
        gameId: command.gameId,
        expectedVersion: command.expectedVersion,
        currentVersion: session.version,
        activePlayerId: session.state.activePlayerId,
        requestedActivePlayerId: command.activePlayerId,
        currentTurnKey: timer?.turnKey ?? null,
        requestedTurnKey: command.turnKey,
      });
      return;
    }

    const key = createPreparedBotTurnKey(command.gameId, timer.turnKey, session.version, activePlayer.id);
    const existing = this.preparedBotTurns.get(key);

    if (existing) {
      await existing;
      return;
    }

    const startedAt = Date.now();
    const prepared = Promise.resolve().then(() => {
      const result = executeBotTurn(session.state, activePlayer.id);
      const finishedAt = Date.now();
      logOnlineBotTiming('BOT_PREPARE_FINISHED', {
        gameId: command.gameId,
        difficulty: activePlayer.botDifficulty ?? 'medium',
        turnKey: timer.turnKey,
        prepareMs: finishedAt - startedAt,
      });

      return { gameId: command.gameId, turnKey: timer.turnKey, expectedVersion: session.version, activePlayerId: activePlayer.id, state: result.state };
    });

    this.preparedBotTurns.set(key, prepared);

    logOnlineBotTiming('BOT_PREPARE_STARTED', {
      gameId: command.gameId,
      difficulty: activePlayer.botDifficulty ?? 'medium',
      turnKey: timer.turnKey,
    });

    try {
      await prepared;
    } catch (error) {
      this.preparedBotTurns.delete(key);
      throw error;
    }
  }

  async submitGameCommand(command: OnlineGameCommand, identity: OnlinePlayerIdentity): Promise<OnlineCommandResult> {
    if (command.playerId !== identity.playerId) {
      throw new OnlineGameError('UNAUTHORIZED', 'Dieser Befehl passt nicht zur angemeldeten Person.');
    }

    const previousResult = await this.repository.getCommandResult(command.commandId);

    if (previousResult) {
      return { ...previousResult, duplicate: true };
    }

    const { room, session } = await this.loadGameWithRoom(command.gameId);
    assertRoomMember(room, identity.playerId);

    if (session.status === 'finished' || session.state.status === 'finished') {
      throw new OnlineGameError('GAME_ALREADY_FINISHED', 'Das Spiel ist bereits beendet.');
    }

    if (session.version !== command.expectedVersion) {
      throw new OnlineGameError('VERSION_CONFLICT', 'Der Spielstand wurde bereits veraendert.');
    }

    const nextState = runHumanCommand(session.state, command);
    const events: OnlineGameEvent[] = [this.eventFromState(room, session.gameId, session.version + 1, nextState)];
    const nextVersion = session.version + 1;

    const nextSession: OnlineGameSession = {
      ...session,
      status: nextState.status === 'finished' ? 'finished' : 'active',
      version: nextVersion,
      state: nextState,
      turnTimer: updateOnlineTurnTimerState(session.turnTimer, nextState, this.now()),
      updatedAt: this.now(),
    };
    const nextRoom = this.updateRoom(room, { status: nextState.status === 'finished' ? 'finished' : room.status });

    const result: OnlineCommandResult = {
      ok: true,
      room: createRoomView(nextRoom, identity.playerId),
      game: createPlayerGameView(nextRoom, nextSession, identity.playerId),
      eventIds: events.map((event) => event.eventId),
      duplicate: false,
    };

    return this.repository.persistCommand({
      commandId: command.commandId,
      actorPlayerId: identity.playerId,
      commandType: command.type,
      expectedVersion: command.expectedVersion,
      previousVersion: session.version,
      nextRoom,
      nextGame: nextSession,
      events,
      result,
    });
  }

  async submitTurnTimerCommand(command: OnlineTurnTimerCommand, identity: OnlinePlayerIdentity): Promise<OnlineCommandResult> {
    const serviceStartedAt = Date.now();
    const previousResult = await this.repository.getCommandResult(command.commandId);

    if (previousResult) {
      logOnlineBotCommand(command, 'duplicate-command', { playerId: identity.playerId });
      return { ...previousResult, duplicate: true };
    }

    const { room, session } = await this.loadGameWithRoom(command.gameId);
    assertRoomMember(room, identity.playerId);

    if (command.type === 'timeoutTurn') {
      assertHost(room, identity.playerId);
    }

    logOnlineBotCommand(command, 'received', {
      playerId: identity.playerId,
      currentVersion: session.version,
      currentActivePlayerId: session.state.activePlayerId,
      currentTurnKey: session.turnTimer?.turnKey ?? null,
    });

    if (isStaleBotTimerCommand(session, command)) {
      logOnlineBotCommand(command, 'duplicate-stale-return-current', {
        currentVersion: session.version,
        currentActivePlayerId: session.state.activePlayerId,
        currentTurnKey: session.turnTimer?.turnKey ?? null,
      });

      return createCurrentTimerCommandResult(room, session, identity.playerId);
    }

    if (session.status === 'finished' || session.state.status === 'finished') {
      logOnlineBotCommand(command, 'rejected-finished', { currentVersion: session.version });
      throw new OnlineGameError('GAME_ALREADY_FINISHED', 'Das Spiel ist bereits beendet.');
    }

    if (session.version !== command.expectedVersion) {
      logOnlineBotCommand(command, 'rejected-version-conflict', { currentVersion: session.version, currentActivePlayerId: session.state.activePlayerId, currentTurnKey: session.turnTimer?.turnKey ?? null });
      throw new OnlineGameError('VERSION_CONFLICT', 'Der Spielstand wurde bereits veraendert.');
    }

    if (session.state.activePlayerId !== command.activePlayerId) {
      logOnlineBotCommand(command, 'rejected-inactive-player', { currentVersion: session.version, currentActivePlayerId: session.state.activePlayerId, currentTurnKey: session.turnTimer?.turnKey ?? null });
      throw new OnlineGameError('NOT_ACTIVE_PLAYER', 'Dieser Timer gehoert nicht mehr zum aktiven Spieler.');
    }

    const activePlayer = getActivePlayer(session.state);
    const activeTimer = session.turnTimer ?? createOnlineTurnTimerState(session.state, this.now());

    if (!activePlayer) {
      logOnlineBotCommand(command, 'rejected-missing-active-player', { currentVersion: session.version });
      throw new OnlineGameError('INVALID_COMMAND', 'Der aktive Spieler wurde nicht gefunden.');
    }

    if (
      !activeTimer ||
      activeTimer.activePlayerId !== command.activePlayerId ||
      activeTimer.kind !== (command.type === 'botTurn' ? 'bot' : 'human')
    ) {
      logOnlineBotCommand(command, 'rejected-invalid-timer', {
        currentVersion: session.version,
        currentActivePlayerId: session.state.activePlayerId,
        currentTurnKey: activeTimer?.turnKey ?? null,
        timerKind: activeTimer?.kind ?? null,
        deadlineAt: activeTimer?.deadlineAt ?? null,
      });
      throw new OnlineGameError('INVALID_COMMAND', 'Dieser Timer-Zug ist noch nicht faellig oder nicht mehr aktuell.');
    }

    const timerCommandNow = this.now();
    logOnlineBotTiming('TURN_TIMER_SERVICE_START', {
      gameId: command.gameId,
      expectedVersion: command.expectedVersion,
      currentVersion: session.version,
      activePlayerId: session.state.activePlayerId,
      activePlayerIsBot: activePlayer.isBot,
      deadlineAt: activeTimer.deadlineAt,
      serverNow: timerCommandNow,
      serverNowMinusDeadlineMs: timerCommandNow - activeTimer.deadlineAt,
    });

    if (activeTimer.deadlineAt > timerCommandNow) {
      const retryAfterMs = Math.ceil(activeTimer.deadlineAt - timerCommandNow);

      if (command.type === 'botTurn' && retryAfterMs <= ONLINE_BOT_TIMER_EARLY_COMMAND_GRACE_MS) {
        const waitStartedAt = Date.now();
        logOnlineBotTiming('TURN_TIMER_WAIT_START', {
          gameId: command.gameId,
          expectedVersion: command.expectedVersion,
          commandId: command.commandId,
          waitMsPlanned: retryAfterMs,
        });
        await waitForOnlineTimerDeadline(retryAfterMs);
        logOnlineBotTiming('TURN_TIMER_WAIT_END', {
          gameId: command.gameId,
          expectedVersion: command.expectedVersion,
          commandId: command.commandId,
          waitMsPlanned: retryAfterMs,
          waitMsActual: Date.now() - waitStartedAt,
        });
      } else {
        logOnlineBotCommand(command, 'rejected-timer-not-due', {
          currentVersion: session.version,
          currentTurnKey: activeTimer.turnKey,
          deadlineAt: activeTimer.deadlineAt,
          retryAfterMs,
        });
        throw new OnlineGameError('TIMER_NOT_DUE', 'Dieser Timer-Zug ist noch nicht faellig.', retryAfterMs);
      }
    }

    const isBotTurn = command.type === 'botTurn';
    const preparedBotTurn = isBotTurn ? await this.takePreparedBotTurn(session, activeTimer, activePlayer.id) : null;
    const usedPreparedBotTurn = preparedBotTurn !== null;
    logOnlineBotTiming('BOT_TURN_SOURCE', {
      gameId: command.gameId,
      expectedVersion: command.expectedVersion,
      commandId: command.commandId,
      usedPreparedTurn: usedPreparedBotTurn,
    });
    let nextState: GameState;

    if (usedPreparedBotTurn) {
      nextState = preparedBotTurn.state;
    } else if (isBotTurn) {
      const executeStartedAt = Date.now();
      logOnlineBotTiming('BOT_EXECUTE_START', {
        gameId: command.gameId,
        expectedVersion: command.expectedVersion,
        commandId: command.commandId,
      });
      nextState = runOnlineBotTurn(session.state, activePlayer.id);
      logOnlineBotTiming('BOT_EXECUTE_END', {
        gameId: command.gameId,
        expectedVersion: command.expectedVersion,
        commandId: command.commandId,
        executeMs: Date.now() - executeStartedAt,
      });
    } else {
      nextState = runOnlineTimeoutTurn(session.state, activePlayer.id);
    }
    const nextVersion = session.version + 1;
    const events: OnlineGameEvent[] = [this.eventFromState(room, session.gameId, nextVersion, nextState)];
    const nextSession: OnlineGameSession = {
      ...session,
      status: nextState.status === 'finished' ? 'finished' : 'active',
      version: nextVersion,
      state: nextState,
      turnTimer: updateOnlineTurnTimerState(session.turnTimer, nextState, this.now()),
      updatedAt: this.now(),
    };
    const nextRoom = this.updateRoom(room, { status: nextState.status === 'finished' ? 'finished' : room.status });
    const result: OnlineCommandResult = {
      ok: true,
      room: createRoomView(nextRoom, identity.playerId),
      game: createPlayerGameView(nextRoom, nextSession, identity.playerId),
      eventIds: events.map((event) => event.eventId),
      duplicate: false,
    };

    const persistStartedAt = Date.now();
    logOnlineBotTiming('BOT_PERSIST_START', {
      gameId: command.gameId,
      expectedVersion: command.expectedVersion,
      commandId: command.commandId,
      commandType: command.type,
    });
    let persisted: OnlineCommandResult;

    try {
      persisted = await this.repository.persistCommand({
        commandId: command.commandId,
        actorPlayerId: identity.playerId,
        commandType: toPersistedCommandType(command.type),
        expectedVersion: command.expectedVersion,
        previousVersion: session.version,
        nextRoom,
        nextGame: nextSession,
        events,
        result,
      });
      logOnlineBotTiming('BOT_PERSIST_END', {
        gameId: command.gameId,
        expectedVersion: command.expectedVersion,
        commandId: command.commandId,
        persistMs: Date.now() - persistStartedAt,
        success: true,
      });
    } catch (error) {
      logOnlineBotTiming('BOT_PERSIST_END', {
        gameId: command.gameId,
        expectedVersion: command.expectedVersion,
        commandId: command.commandId,
        persistMs: Date.now() - persistStartedAt,
        success: false,
      });
      const currentRaceResult = isBotTurn ? await this.loadCurrentStaleBotTimerResult(command, identity.playerId) : null;

      if (currentRaceResult) {
        return currentRaceResult;
      }

      throw error;
    }

    logOnlineBotTiming('TURN_TIMER_SERVICE_DONE', {
      gameId: command.gameId,
      expectedVersion: command.expectedVersion,
      commandId: command.commandId,
      totalServiceMs: Date.now() - serviceStartedAt,
      responseReadyMinusDeadlineMs: Date.now() - activeTimer.deadlineAt,
      newVersion: nextVersion,
    });

    logOnlineBotCommand(command, 'applied', {
      usedPrepared: usedPreparedBotTurn,
      fallbackCompute: isBotTurn && !usedPreparedBotTurn,
      nextVersion,
      nextActivePlayerId: nextState.activePlayerId,
    });

    return persisted;
  }

  async clear(): Promise<void> {
    await this.repository.clear();
  }

  private async loadCurrentStaleBotTimerResult(
    command: OnlineTurnTimerCommand,
    memberId: string,
  ): Promise<OnlineCommandResult | null> {
    const { room, session } = await this.loadGameWithRoom(command.gameId);
    assertRoomMember(room, memberId);

    if (!isStaleBotTimerCommand(session, command)) {
      return null;
    }

    logOnlineBotCommand(command, 'persist-race-return-current', {
      currentVersion: session.version,
      currentActivePlayerId: session.state.activePlayerId,
      currentTurnKey: session.turnTimer?.turnKey ?? null,
    });

    return createCurrentTimerCommandResult(room, session, memberId);
  }

  private async resolveDueBotTurnForRead(
    room: OnlineRoom,
    session: OnlineGameSession,
    identity: OnlinePlayerIdentity,
  ): Promise<OnlineCommandResult | null> {
    if (session.status === 'finished' || session.state.status === 'finished') {
      return null;
    }

    const activePlayer = getActivePlayer(session.state);
    const activeTimer = session.turnTimer ?? createOnlineTurnTimerState(session.state, this.now());

    if (
      !activePlayer?.isBot ||
      !activeTimer ||
      activeTimer.kind !== 'bot' ||
      activeTimer.activePlayerId !== activePlayer.id ||
      activeTimer.deadlineAt > this.now()
    ) {
      return null;
    }

    try {
      return await this.submitTurnTimerCommand(
        {
          commandId: createServerDueBotTurnCommandId(session.gameId, session.version, activeTimer.turnKey, activeTimer.deadlineAt),
          gameId: session.gameId,
          expectedVersion: session.version,
          activePlayerId: activePlayer.id,
          turnKey: activeTimer.turnKey,
          type: 'botTurn',
        },
        identity,
      );
    } catch (error) {
      if (
        isOnlineGameError(error) &&
        (error.code === 'VERSION_CONFLICT' ||
          error.code === 'NOT_ACTIVE_PLAYER' ||
          error.code === 'GAME_ALREADY_FINISHED' ||
          error.code === 'TIMER_NOT_DUE')
      ) {
        const { room: currentRoom, session: currentSession } = await this.loadGameWithRoom(session.gameId);

        return createCurrentTimerCommandResult(currentRoom, currentSession, identity.playerId);
      }

      throw error;
    }
  }

  private async createUniqueRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const roomCode = createRoomCode(this.randomBytes);

      if (!(await this.repository.findRoomByCode(roomCode))) {
        return roomCode;
      }
    }

    throw new OnlineGameError('INVALID_ROOM_CODE', 'Es konnte kein freier Raumcode erzeugt werden.');
  }

  private async takePreparedBotTurn(
    session: OnlineGameSession,
    timer: NonNullable<OnlineGameSession['turnTimer']>,
    activePlayerId: string,
  ): Promise<PreparedOnlineBotTurn | null> {
    const key = createPreparedBotTurnKey(session.gameId, timer.turnKey, session.version, activePlayerId);
    const prepared = this.preparedBotTurns.get(key);

    if (!prepared) {
      return null;
    }

    try {
      const result = await prepared;

      return result.gameId === session.gameId && result.turnKey === timer.turnKey && result.expectedVersion === session.version && result.activePlayerId === activePlayerId
        ? result
        : null;
    } finally {
      this.preparedBotTurns.delete(key);
    }
  }

  private async loadRoomByCode(roomCode: string): Promise<OnlineRoom> {
    const room = await this.repository.findRoomByCode(normalizeRoomCode(roomCode));

    if (!room) {
      throw new OnlineGameError('ROOM_NOT_FOUND', 'Dieser Raum wurde nicht gefunden.');
    }

    return room;
  }

  private async loadGameWithRoom(gameId: string): Promise<{ room: OnlineRoom; session: OnlineGameSession }> {
    const session = await this.repository.loadGame(gameId);

    if (!session) {
      throw new OnlineGameError('GAME_NOT_FOUND', 'Dieses Spiel wurde nicht gefunden.');
    }

    const room = await this.repository.loadRoom(session.roomId);

    if (!room) {
      throw new OnlineGameError('ROOM_NOT_FOUND', 'Der Raum zu diesem Spiel wurde nicht gefunden.');
    }

    return {
      room,
      session: {
        ...session,
        turnTimer: session.turnTimer ?? createOnlineTurnTimerState(session.state, this.now()),
      },
    };
  }

  private updateRoom(room: OnlineRoom, patch: Partial<OnlineRoom>): OnlineRoom {
    return {
      ...room,
      ...patch,
      updatedAt: this.now(),
    };
  }

  private createEvent(
    room: OnlineRoom,
    gameId: string | null,
    version: number,
    type: OnlineGameEvent['type'],
    payload: OnlineGameEvent['payload'],
  ): OnlineGameEvent {
    return {
      eventId: this.createId(),
      roomId: room.roomId,
      gameId,
      version,
      type,
      payload,
      createdAt: this.now(),
    };
  }

  private eventFromState(room: OnlineRoom, gameId: string, version: number, state: GameState): OnlineGameEvent {
    const actionType = state.lastAction.type;
    const eventType: OnlineGameEvent['type'] =
      state.status === 'finished' && state.result
        ? 'playerWon'
        : actionType === 'drawFromPile'
          ? 'playerDrew'
          : actionType === 'takePreviousDiscard'
            ? 'playerTookDiscard'
            : 'playerDiscarded';

    return this.createEvent(room, gameId, version, eventType, {
      playerId: state.lastAction.playerId,
      actionType,
      turnNumber: state.turnNumber,
    });
  }
}

function createHumanMember(identity: OnlinePlayerIdentity, joinedAt: number): RoomMember {
  return {
    memberId: identity.playerId,
    type: 'human',
    displayName: identity.displayName,
    connected: true,
    joinedAt,
  };
}

function createEmptySeats(): readonly RoomSeat[] {
  return [
    { seatIndex: 0, memberId: null },
    { seatIndex: 1, memberId: null },
    { seatIndex: 2, memberId: null },
    { seatIndex: 3, memberId: null },
  ];
}

function findFreeSeat(room: OnlineRoom): RoomSeat | null {
  return room.seats.find((seat) => !seat.memberId) ?? null;
}

function assertRoomMember(room: OnlineRoom, memberId: string): RoomMember {
  const member = room.members.find((candidate) => candidate.memberId === memberId);

  if (!member) {
    throw new OnlineGameError('NOT_ROOM_MEMBER', 'Du bist kein Mitglied dieses Raums.');
  }

  return member;
}

function assertHost(room: OnlineRoom, memberId: string): void {
  assertRoomMember(room, memberId);

  if (room.hostMemberId !== memberId) {
    throw new OnlineGameError('NOT_ROOM_HOST', 'Nur die Raumleitung darf diese Aktion ausfuehren.');
  }
}

function isStaleBotTimerCommand(session: OnlineGameSession, command: OnlineTurnTimerCommand): boolean {
  if (command.type !== 'botTurn' || session.version <= command.expectedVersion) {
    return false;
  }

  if (session.status === 'finished' || session.state.status === 'finished') {
    return true;
  }

  return (
    session.state.activePlayerId !== command.activePlayerId ||
    session.turnTimer?.turnKey !== command.turnKey ||
    session.turnTimer.kind !== 'bot'
  );
}

function createCurrentTimerCommandResult(
  room: OnlineRoom,
  session: OnlineGameSession,
  playerId: string,
): OnlineCommandResult {
  return {
    ok: true,
    room: createRoomView(room, playerId),
    game: createPlayerGameView(room, session, playerId),
    eventIds: [],
    duplicate: true,
  };
}

function assertRoomAcceptsLobbyChanges(room: OnlineRoom): void {
  if (room.status === 'closed') {
    throw new OnlineGameError('ROOM_CLOSED', 'Dieser Raum ist geschlossen.');
  }

  if (room.status !== 'waiting') {
    throw new OnlineGameError('ROOM_ALREADY_STARTED', 'Dieser Raum hat bereits ein Spiel gestartet.');
  }
}

function assertRoomCanStartGame(room: OnlineRoom): void {
  if (room.status === 'closed') {
    throw new OnlineGameError('ROOM_CLOSED', 'Dieser Raum ist geschlossen.');
  }

  if (room.status === 'playing' || room.status === 'starting') {
    throw new OnlineGameError('ROOM_ALREADY_STARTED', 'Dieser Raum hat bereits ein laufendes Spiel.');
  }
}

function runHumanCommand(state: GameState, command: OnlineGameCommand): GameState {
  try {
    if (state.activePlayerId !== command.playerId) {
      throw new OnlineGameError('NOT_ACTIVE_PLAYER', 'Nur die aktive Person darf handeln.');
    }

    switch (command.type) {
      case 'drawFromPile':
        return drawTileFromPile(state, command.playerId);
      case 'takePreviousDiscard':
        return takePreviousDiscard(state, command.playerId);
      case 'discardTile':
        return discardTile(state, command.playerId, command.tileId);
      case 'discardAndDeclareWin':
        return discardTileAndDeclareVisibleWin(state, command.playerId, command.tileId, command.visibleArrangement);
      default:
        return assertNever(command);
    }
  } catch (error) {
    if (error instanceof OnlineGameError) {
      throw error;
    }

    if (error instanceof InvalidVisibleWinningArrangementError) {
      throw new OnlineGameError('INVALID_COMMAND', error.message);
    }

    if (error instanceof GameRuleError) {
      throw new OnlineGameError('INVALID_COMMAND', error.message);
    }

    throw error;
  }
}

function runOnlineBotTurn(state: GameState, playerId: string): GameState {
  const activePlayer = getActivePlayer(state);

  if (!activePlayer?.isBot || activePlayer.id !== playerId) {
    throw new OnlineGameError('INVALID_COMMAND', 'Der aktive Spieler ist kein Bot.');
  }

  try {
    return executeBotTurn(state, playerId).state;
  } catch (error) {
    if (error instanceof GameRuleError) {
      throw new OnlineGameError('INVALID_COMMAND', error.message);
    }

    throw error;
  }
}

function createPreparedBotTurnKey(gameId: string, turnKey: string, expectedVersion: number, activePlayerId: string): string {
  return [gameId, turnKey, expectedVersion, activePlayerId].join(':');
}

function createServerDueBotTurnCommandId(gameId: string, expectedVersion: number, turnKey: string, deadlineAt: number): string {
  return ['bot', gameId, expectedVersion, turnKey, Math.trunc(deadlineAt)].join(':');
}

async function waitForOnlineTimerDeadline(delayMs: number): Promise<void> {
  if (delayMs <= 0) {
    return;
  }

  await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
}

function logOnlineBotCommand(command: OnlineTurnTimerCommand, event: string, details: Record<string, unknown>): void {
  logOnlineBotTiming('BOT_COMMAND_STATE', {
    event,
    commandType: command.type,
    gameId: command.gameId,
    commandId: command.commandId,
    expectedVersion: command.expectedVersion,
    activePlayerId: command.activePlayerId,
    turnKey: command.turnKey,
    ...details,
  });
}

function runOnlineTimeoutTurn(state: GameState, playerId: string): GameState {
  const activePlayer = getActivePlayer(state);

  if (!activePlayer || activePlayer.id !== playerId || activePlayer.isBot) {
    throw new OnlineGameError('INVALID_COMMAND', 'Timeout-Zuege sind nur fuer aktive Menschen erlaubt.');
  }

  try {
    if (state.phase === 'waitingForDraw') {
      const previousDiscard = getTakeablePreviousDiscard(state, playerId);

      if (previousDiscard.canTake && previousDiscard.topTile) {
        return discardTile(takePreviousDiscard(state, playerId), playerId, previousDiscard.topTile.id);
      }

      const drawnTile = state.drawPile[0] ?? null;
      const afterDraw = drawTileFromPile(state, playerId);

      if (afterDraw.status === 'finished' || !drawnTile) {
        return afterDraw;
      }

      return discardTile(afterDraw, playerId, drawnTile.id);
    }

    if (state.phase === 'waitingForDiscard') {
      const acquiredTile = getJustAcquiredTile(state, activePlayer);
      const fallbackTile = activePlayer.hand.at(-1) ?? null;
      const tileId = acquiredTile?.id ?? fallbackTile?.id;

      if (!tileId) {
        throw new OnlineGameError('INVALID_COMMAND', 'Der Timeout-Zug konnte keinen Stein zum Ablegen bestimmen.');
      }

      return discardTile(state, playerId, tileId);
    }

    throw new OnlineGameError('GAME_ALREADY_FINISHED', 'Das Spiel ist bereits beendet.');
  } catch (error) {
    if (error instanceof OnlineGameError) {
      throw error;
    }

    if (error instanceof GameRuleError) {
      throw new OnlineGameError('INVALID_COMMAND', error.message);
    }

    throw error;
  }
}

function getJustAcquiredTile(state: GameState, activePlayer: Player): Tile | null {
  const action = state.lastAction;

  if (
    action.playerId !== activePlayer.id ||
    action.turnNumber !== state.turnNumber ||
    (action.type !== 'drawFromPile' && action.type !== 'takePreviousDiscard') ||
    !action.tileId
  ) {
    return null;
  }

  return activePlayer.hand.find((tile) => tile.id === action.tileId) ?? null;
}

function toPersistedCommandType(type: OnlineTurnTimerCommand['type']): OnlineGameCommand['type'] {
  void type;

  return 'discardTile';
}

function assertNever(value: never): never {
  throw new OnlineGameError('INVALID_COMMAND', 'Unbekannter Spielbefehl: ' + JSON.stringify(value));
}
