import type { SupabaseClient } from '@supabase/supabase-js';
import { OnlineGameError } from '../domain/errors';
import type { OnlineGameEvent, OnlineGameSession, OnlineRoom, OnlineCommandResult, RoomMember, RoomSeat } from '../domain/types';
import type {
  OnlineCleanupDeleteInput,
  OnlineCleanupDeleteResult,
  OnlineGameRepository,
  PersistCommandInput,
  PreparedBotTurnKey,
  PreparedBotTurnRecord,
} from './online-game-repository';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import { getSafeTimingErrorCode, logOnlineBotTiming } from '../diagnostics/bot-timing-logs';
import { createPersistedGameState, GAME_STATE_SCHEMA_VERSION, parsePersistedGameState } from '../persistence/persisted-game-state';
import type { Database } from '@/types/supabase';
import type { Json } from '@/types/supabase-json';

type Client = SupabaseClient<Database>;
type RoomRow = Database['public']['Tables']['online_rooms']['Row'];
type MemberRow = Database['public']['Tables']['online_room_members']['Row'];
type GameRow = Database['public']['Tables']['online_games']['Row'];
type PrivateStateRow = Database['public']['Tables']['online_game_private_states']['Row'];
type EventRow = Database['public']['Tables']['online_game_events']['Row'];
type PreparedBotTurnRow = Database['public']['Tables']['online_prepared_bot_turns']['Row'];

export class SupabaseOnlineGameRepository implements OnlineGameRepository {
  private readonly client: Client;

  constructor(client: Client = createSupabaseAdminClient()) {
    this.client = client;
  }

  async createRoom(room: OnlineRoom): Promise<void> {
    const { error: roomError } = await withSupabaseStorageRetry(() => this.client.from('online_rooms').insert(toRoomInsert(room)));

    if (roomError) {
      throw toOnlineStorageError(roomError);
    }

    const members = room.members.map((member) => toMemberInsert(room.roomId, member, findSeatForMember(room, member.memberId)));

    if (members.length > 0) {
      const { error: memberError } = await withSupabaseStorageRetry(() => this.client.from('online_room_members').insert(members));

      if (memberError) {
        throw toOnlineStorageError(memberError);
      }
    }
  }

  async findRoomByCode(roomCode: string): Promise<OnlineRoom | null> {
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client.from('online_rooms').select('*').eq('room_code', roomCode).maybeSingle(),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }

    return data ? this.loadRoom(data.room_id) : null;
  }

  async loadRoom(roomId: string): Promise<OnlineRoom | null> {
    const [{ data: room, error: roomError }, { data: members, error: membersError }] = await Promise.all([
      withSupabaseStorageRetry(() => this.client.from('online_rooms').select('*').eq('room_id', roomId).maybeSingle()),
      withSupabaseStorageRetry(() =>
        this.client.from('online_room_members').select('*').eq('room_id', roomId).order('seat_index', { ascending: true }),
      ),
    ]);

    if (roomError || membersError) {
      throw toOnlineStorageError(roomError ?? membersError ?? 'Room load failed.');
    }

    return room ? fromRoomRows(room, members ?? []) : null;
  }

  async saveRoom(room: OnlineRoom): Promise<void> {
    const { error: roomError } = await withSupabaseStorageRetry(() =>
      this.client.from('online_rooms').upsert(toRoomInsert(room), { onConflict: 'room_id' }),
    );

    if (roomError) {
      throw toOnlineStorageError(roomError);
    }

    const { error: deleteError } = await withSupabaseStorageRetry(() =>
      this.client.from('online_room_members').delete().eq('room_id', room.roomId),
    );

    if (deleteError) {
      throw toOnlineStorageError(deleteError);
    }

    const members = room.members.map((member) => toMemberInsert(room.roomId, member, findSeatForMember(room, member.memberId)));

    if (members.length > 0) {
      const { error: memberError } = await withSupabaseStorageRetry(() => this.client.from('online_room_members').insert(members));

      if (memberError) {
        throw toOnlineStorageError(memberError);
      }
    }
  }

  async loadGame(gameId: string): Promise<OnlineGameSession | null> {
    const [{ data: game, error: gameError }, { data: privateState, error: privateError }] = await Promise.all([
      withSupabaseStorageRetry(() => this.client.from('online_games').select('*').eq('game_id', gameId).maybeSingle()),
      withSupabaseStorageRetry(() => this.client.from('online_game_private_states').select('*').eq('game_id', gameId).maybeSingle()),
    ]);

    if (gameError || privateError) {
      throw toOnlineStorageError(gameError ?? privateError ?? 'Game load failed.');
    }

    return game && privateState ? fromGameRows(game, privateState) : null;
  }

  async saveGame(game: OnlineGameSession, expectedVersion: number | null): Promise<void> {
    const current = await this.loadGame(game.gameId);

    if (expectedVersion !== null && current && current.version !== expectedVersion) {
      throw new OnlineGameError('VERSION_CONFLICT', 'Der Spielstand wurde bereits verändert.');
    }

    const { error: gameError } = await withSupabaseStorageRetry(() =>
      this.client.from('online_games').upsert(toGameInsert(game), { onConflict: 'game_id' }),
    );

    if (gameError) {
      throw toOnlineStorageError(gameError);
    }

    const { error: stateError } = await withSupabaseStorageRetry(() =>
      this.client.from('online_game_private_states').upsert(toPrivateStateInsert(game), { onConflict: 'game_id' }),
    );

    if (stateError) {
      throw toOnlineStorageError(stateError);
    }
  }

  async appendEvents(events: readonly OnlineGameEvent[]): Promise<void> {
    if (events.length === 0) {
      return;
    }

    const { error } = await withSupabaseStorageRetry(() => this.client.from('online_game_events').insert(events.map(toEventInsert)));

    if (error) {
      throw toOnlineStorageError(error);
    }
  }

  async getEvents(roomId: string): Promise<readonly OnlineGameEvent[]> {
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client.from('online_game_events').select('*').eq('room_id', roomId).order('version', { ascending: true }),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }

    return (data ?? []).map(fromEventRow);
  }

  async getCommandResult(commandId: string): Promise<OnlineCommandResult | null> {
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client.from('online_game_commands').select('*').eq('command_id', commandId).maybeSingle(),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }

    return data?.sanitized_result ? (data.sanitized_result as unknown as OnlineCommandResult) : null;
  }

  async saveCommandResult(commandId: string, result: OnlineCommandResult): Promise<void> {
    const game = result.game;
    const gameId = game?.gameId;

    if (!gameId) {
      return;
    }

    const { error } = await withSupabaseStorageRetry(() =>
      this.client.from('online_game_commands').insert({
        game_id: gameId,
        command_id: commandId,
        actor_user_id: game.activePlayerId,
        command_type: game.lastAction.type,
        expected_version: game.version - 1,
        resulting_version: game.version,
        status: 'applied',
        sanitized_result: toJson(result),
        error_code: null,
      }),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }
  }

  async persistCommand(input: PersistCommandInput): Promise<OnlineCommandResult> {
    const persistStartedAt = Date.now();
    logOnlineBotTiming('SUPABASE_PERSIST_COMMAND_START', {
      commandType: input.commandType,
      expectedVersion: input.expectedVersion,
    });
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client.rpc('persist_online_game_command', {
        p_game_id: input.nextGame.gameId,
        p_command_id: input.commandId,
        p_actor_user_id: input.actorPlayerId,
        p_command_type: input.commandType,
        p_expected_version: input.expectedVersion,
        p_resulting_version: input.nextGame.version,
        p_private_state: toJson(createPersistedGameState(input.nextGame.state, input.nextGame.version, input.nextGame.turnTimer)),
        p_private_schema_version: GAME_STATE_SCHEMA_VERSION,
        p_room_patch: toJson(toRoomInsert(input.nextRoom)),
        p_game_patch: toJson(toGameInsert(input.nextGame)),
        p_sanitized_result: toJson(input.result),
        p_events: toJson(input.events.map(toEventInsert)),
      }),
    );

    if (error) {
      logOnlineBotTiming('SUPABASE_PERSIST_COMMAND_END', {
        commandType: input.commandType,
        expectedVersion: input.expectedVersion,
        persistMs: Date.now() - persistStartedAt,
        success: false,
        errorCode: getSafeTimingErrorCode(error),
      });
      throw toOnlineStorageError(error);
    }

    logOnlineBotTiming('SUPABASE_PERSIST_COMMAND_END', {
      commandType: input.commandType,
      expectedVersion: input.expectedVersion,
      persistMs: Date.now() - persistStartedAt,
      success: true,
    });

    return data ? (data as unknown as OnlineCommandResult) : input.result;
  }

  async getPreparedBotTurn(key: PreparedBotTurnKey): Promise<PreparedBotTurnRecord | null> {
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client
        .from('online_prepared_bot_turns')
        .select('*')
        .eq('game_id', key.gameId)
        .eq('expected_version', key.expectedVersion)
        .eq('turn_key', key.turnKey)
        .eq('active_player_id', key.activePlayerId)
        .maybeSingle(),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }

    return data ? fromPreparedBotTurnRow(data) : null;
  }

  async savePreparedBotTurn(record: PreparedBotTurnRecord): Promise<PreparedBotTurnRecord> {
    const insert = toPreparedBotTurnInsert(record);
    const { data, error } = await withSupabaseStorageRetry(() =>
      this.client
        .from('online_prepared_bot_turns')
        .upsert(insert, {
          onConflict: 'game_id,expected_version,turn_key,active_player_id',
          ignoreDuplicates: true,
        })
        .select('*')
        .maybeSingle(),
    );

    if (error) {
      throw toOnlineStorageError(error);
    }

    if (data) {
      return fromPreparedBotTurnRow(data);
    }

    const existing = await this.getPreparedBotTurn(record);

    return existing ?? record;
  }

  async listRoomsForCleanup(): Promise<readonly OnlineRoom[]> {
    const [{ data: rooms, error: roomsError }, { data: members, error: membersError }] = await Promise.all([
      withSupabaseStorageRetry(() => this.client.from('online_rooms').select('*')),
      withSupabaseStorageRetry(() => this.client.from('online_room_members').select('*')),
    ]);

    if (roomsError || membersError) {
      throw toOnlineStorageError(roomsError ?? membersError ?? 'Room cleanup query failed.');
    }

    return (rooms ?? []).map((room) => fromRoomRows(room, (members ?? []).filter((member) => member.room_id === room.room_id)));
  }

  async listGamesForCleanup(): Promise<readonly OnlineGameSession[]> {
    const [{ data: games, error: gamesError }, { data: privateStates, error: privateStatesError }] = await Promise.all([
      withSupabaseStorageRetry(() => this.client.from('online_games').select('*')),
      withSupabaseStorageRetry(() => this.client.from('online_game_private_states').select('*')),
    ]);

    if (gamesError || privateStatesError) {
      throw toOnlineStorageError(gamesError ?? privateStatesError ?? 'Game cleanup query failed.');
    }

    const stateByGameId = new Map((privateStates ?? []).map((state) => [state.game_id, state]));

    return (games ?? []).flatMap((game) => {
      const privateState = stateByGameId.get(game.game_id);

      return privateState ? [fromGameRows(game, privateState)] : [];
    });
  }

  async deleteCleanupData(input: OnlineCleanupDeleteInput): Promise<OnlineCleanupDeleteResult> {
    const gameIds = [...new Set(input.gameIds)];
    const roomIds = [...new Set(input.roomIds)];
    let deletedTechnicalRowCount = 0;

    if (gameIds.length > 0) {
      deletedTechnicalRowCount += await this.deleteByGameIds('online_game_events', gameIds);
      deletedTechnicalRowCount += await this.deleteByGameIds('online_game_commands', gameIds);
      deletedTechnicalRowCount += await this.deleteByGameIds('online_game_private_states', gameIds);
      await this.deleteByGameIds('online_games', gameIds);
    }

    if (roomIds.length > 0) {
      const { error } = await withSupabaseStorageRetry(() => this.client.from('online_rooms').delete().in('room_id', roomIds));

      if (error) {
        throw toOnlineStorageError(error);
      }
    }

    return { deletedGameIds: gameIds, deletedRoomIds: roomIds, deletedTechnicalRowCount };
  }

  async clear(): Promise<void> {
    await this.client.from('online_game_events').delete().neq('event_id', '');
    await this.client.from('online_game_commands').delete().neq('command_id', '');
    await this.client.from('online_game_private_states').delete().neq('game_id', '');
    await this.client.from('online_games').delete().neq('game_id', '');
    await this.client.from('online_room_members').delete().neq('room_id', '');
    await this.client.from('online_rooms').delete().neq('room_id', '');
  }

  private async deleteByGameIds(
    table: 'online_game_events' | 'online_game_commands' | 'online_game_private_states' | 'online_games',
    gameIds: readonly string[],
  ): Promise<number> {
    const { error, count } = await withSupabaseStorageRetry(() => this.client.from(table).delete({ count: 'exact' }).in('game_id', gameIds));

    if (error) {
      throw toOnlineStorageError(error);
    }

    return count ?? 0;
  }
}

function fromRoomRows(room: RoomRow, members: readonly MemberRow[]): OnlineRoom {
  const roomMembers = members.map(fromMemberRow);

  return {
    roomId: room.room_id,
    roomCode: room.room_code,
    status: room.status as OnlineRoom['status'],
    hostMemberId: room.host_member_id,
    members: roomMembers,
    seats: [0, 1, 2, 3].map((seatIndex) => ({
      seatIndex: seatIndex as RoomSeat['seatIndex'],
      memberId: members.find((member) => member.seat_index === seatIndex)?.member_id ?? null,
    })),
    gameId: room.current_game_id,
    createdAt: fromIso(room.created_at),
    updatedAt: fromIso(room.updated_at),
  };
}

function fromMemberRow(member: MemberRow): RoomMember {
  return {
    memberId: member.member_id,
    type: member.member_type as RoomMember['type'],
    displayName: member.display_name,
    connected: member.connected,
    joinedAt: fromIso(member.joined_at),
    botDifficulty: member.bot_difficulty as RoomMember['botDifficulty'],
  };
}

function fromGameRows(game: GameRow, privateState: PrivateStateRow): OnlineGameSession {
  const persisted = parsePersistedGameState(privateState.state);

    return {
      gameId: game.game_id,
      roomId: game.room_id,
      status: game.status as OnlineGameSession['status'],
    version: game.version,
    state: persisted.state,
    turnTimer: persisted.turnTimer ?? null,
    updatedAt: fromIso(game.updated_at),
    };
}

function fromEventRow(event: EventRow): OnlineGameEvent {
  return {
    eventId: event.event_id,
    roomId: event.room_id,
    gameId: event.game_id,
    version: event.version,
    type: event.event_type as OnlineGameEvent['type'],
    payload: event.payload as OnlineGameEvent['payload'],
    createdAt: fromIso(event.created_at),
  };
}

function fromPreparedBotTurnRow(row: PreparedBotTurnRow): PreparedBotTurnRecord {
  const persisted = parsePersistedGameState(row.prepared_state);

  return {
    gameId: row.game_id,
    expectedVersion: row.expected_version,
    turnKey: row.turn_key,
    activePlayerId: row.active_player_id,
    state: persisted.state,
    createdAt: fromIso(row.created_at),
  };
}

function toRoomInsert(room: OnlineRoom): Database['public']['Tables']['online_rooms']['Insert'] {
  return {
    room_id: room.roomId,
    room_code: room.roomCode,
    status: room.status,
    host_member_id: room.hostMemberId,
    current_game_id: room.gameId,
    created_at: toIso(room.createdAt),
    updated_at: toIso(room.updatedAt),
  };
}

function toMemberInsert(roomId: string, member: RoomMember, seat: RoomSeat | null): Database['public']['Tables']['online_room_members']['Insert'] {
  return {
    room_id: roomId,
    member_id: member.memberId,
    user_id: member.type === 'human' ? member.memberId : null,
    bot_key: member.type === 'bot' ? member.memberId : null,
    seat_index: seat?.seatIndex ?? null,
    member_type: member.type,
    display_name: member.displayName,
    connected: member.connected,
    bot_difficulty: member.botDifficulty ?? null,
    joined_at: toIso(member.joinedAt),
    last_seen_at: new Date().toISOString(),
  };
}

function toGameInsert(game: OnlineGameSession): Database['public']['Tables']['online_games']['Insert'] {
  return {
    game_id: game.gameId,
    room_id: game.roomId,
    status: game.status,
    version: game.version,
    active_player_id: game.state.activePlayerId,
    public_metadata: toJson({
      phase: game.state.phase,
      turnNumber: game.state.turnNumber,
      status: game.state.status,
    }),
    ended_at: game.state.status === 'finished' ? new Date().toISOString() : null,
    finish_reason: game.state.finishReason,
    winner_id: game.state.result?.winnerId ?? null,
    updated_at: toIso(game.updatedAt ?? Date.now()),
  };
}

function toPrivateStateInsert(game: OnlineGameSession): Database['public']['Tables']['online_game_private_states']['Insert'] {
  return {
    game_id: game.gameId,
    schema_version: GAME_STATE_SCHEMA_VERSION,
    state: toJson(createPersistedGameState(game.state, game.version, game.turnTimer)),
    version: game.version,
    updated_at: toIso(game.updatedAt ?? Date.now()),
  };
}

function toEventInsert(event: OnlineGameEvent): Database['public']['Tables']['online_game_events']['Insert'] {
  return {
    event_id: event.eventId,
    room_id: event.roomId,
    game_id: event.gameId,
    version: event.version,
    event_type: event.type,
    payload: toJson(event.payload),
    created_at: toIso(event.createdAt),
  };
}

function toPreparedBotTurnInsert(record: PreparedBotTurnRecord): Database['public']['Tables']['online_prepared_bot_turns']['Insert'] {
  return {
    game_id: record.gameId,
    expected_version: record.expectedVersion,
    turn_key: record.turnKey,
    active_player_id: record.activePlayerId,
    schema_version: GAME_STATE_SCHEMA_VERSION,
    prepared_state: toJson(createPersistedGameState(record.state, record.expectedVersion, null)),
    created_at: toIso(record.createdAt ?? Date.now()),
  };
}

function findSeatForMember(room: OnlineRoom, memberId: string): RoomSeat | null {
  return room.seats.find((seat) => seat.memberId === memberId) ?? null;
}

function toJson(value: unknown): Json {
  return value as Json;
}

function toIso(value: number): string {
  return new Date(value).toISOString();
}

function fromIso(value: string): number {
  return new Date(value).getTime();
}

type SupabaseOperationResult = Readonly<{
  error: unknown;
}>;

async function withSupabaseStorageRetry<T extends SupabaseOperationResult>(operation: () => PromiseLike<T>): Promise<T> {
  let result = await operation();

  for (let attempt = 1; attempt <= 2 && isRetryableSupabaseStorageError(result.error); attempt += 1) {
    await wait(250 * attempt);
    result = await operation();
  }

  return result;
}

function isRetryableSupabaseStorageError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }

  return error.code === 'PGRST002' || (typeof error.message === 'string' && error.message.includes('schema cache'));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toOnlineStorageError(error: unknown): OnlineGameError {
  logSafeSupabaseError('Supabase online storage operation failed', error);

  return new OnlineGameError('VALIDATION_ERROR', 'Der persistente Online-Speicher konnte die Aktion nicht ausführen.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
