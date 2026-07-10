import type { BotDifficulty, GameActionSummary, GamePhase, GameResult, GameState, GameStatus, IndicatorTile, OkeyTile, Tile } from '@/types/game';
import type { RackLayout } from '@/lib/rack-layout';
import type { OnlineErrorCode } from './errors';
import type { OnlineTurnTimerState } from './turn-timer';

export type RoomCode = string;
export type RoomStatus = 'waiting' | 'starting' | 'playing' | 'finished' | 'closed';
export type RoomMemberType = 'human' | 'bot';
export type OnlineGameStatus = 'notStarted' | 'active' | 'finished';
export type GameVersion = number;
export type CommandId = string;
export type IdempotencyKey = string;
export type OnlineCommandType = 'drawFromPile' | 'takePreviousDiscard' | 'discardTile' | 'discardAndDeclareWin' | 'botTurn' | 'timeoutTurn';

export type OnlinePlayerIdentity = Readonly<{
  playerId: string;
  displayName: string;
  isAnonymous?: boolean;
  hasStoredProfileName?: boolean;
}>;

export type RoomMember = Readonly<{
  memberId: string;
  type: RoomMemberType;
  displayName: string;
  connected: boolean;
  joinedAt: number;
  botDifficulty?: BotDifficulty;
}>;

export type PublicShopSelectionView = Readonly<{
  activeAvatar: string;
  activeFrame: string;
  activeTable: string;
}>;

export type RoomMemberView = RoomMember &
  Readonly<{
    publicShopSelection?: PublicShopSelectionView | null;
  }>;

export type RoomSeat = Readonly<{
  seatIndex: 0 | 1 | 2 | 3;
  memberId: string | null;
}>;

export type OnlineGameSession = Readonly<{
  gameId: string;
  roomId: string;
  status: OnlineGameStatus;
  version: GameVersion;
  state: GameState;
  turnTimer: OnlineTurnTimerState | null;
  updatedAt?: number;
}>;

export type OnlineTurnTimerCommand = Readonly<{
  commandId: CommandId;
  gameId: string;
  expectedVersion: GameVersion;
  activePlayerId: string;
  turnKey: string;
  type: 'botTurn' | 'timeoutTurn';
}>;

export type OnlineRoom = Readonly<{
  roomId: string;
  roomCode: RoomCode;
  status: RoomStatus;
  hostMemberId: string | null;
  members: readonly RoomMember[];
  seats: readonly RoomSeat[];
  gameId: string | null;
  createdAt: number;
  updatedAt: number;
}>;

export type OnlineGameCommand =
  | Readonly<{
      commandId: CommandId;
      gameId: string;
      playerId: string;
      expectedVersion: GameVersion;
      type: 'drawFromPile';
      clientTimestamp?: number;
    }>
  | Readonly<{
      commandId: CommandId;
      gameId: string;
      playerId: string;
      expectedVersion: GameVersion;
      type: 'takePreviousDiscard';
      clientTimestamp?: number;
    }>
  | Readonly<{
      commandId: CommandId;
      gameId: string;
      playerId: string;
      expectedVersion: GameVersion;
      type: 'discardTile';
      tileId: string;
      clientTimestamp?: number;
    }>
  | Readonly<{
      commandId: CommandId;
      gameId: string;
      playerId: string;
      expectedVersion: GameVersion;
      type: 'discardAndDeclareWin';
      tileId: string;
      visibleArrangement: RackLayout;
      clientTimestamp?: number;
    }>;

export type PublicPlayerView = Readonly<{
  id: string;
  name: string;
  seatIndex: number;
  memberType: RoomMemberType;
  handCount: number;
  connected: boolean;
  isHost: boolean;
  botDifficulty: BotDifficulty | null;
  publicShopSelection?: PublicShopSelectionView | null;
}>;

export type PrivatePlayerView = PublicPlayerView &
  Readonly<{
    hand: readonly Tile[];
  }>;

export type PlayerGameView = PublicPlayerView | PrivatePlayerView;

export type VisibleDiscardView = Readonly<{
  playerId: string;
  count: number;
  topTile: Tile | null;
}>;

export type TakeableDiscardView = Readonly<{
  playerId: string;
  count: number;
  topTile: Tile | null;
  canTake: boolean;
}>;

export type PublicGameView = Readonly<{
  gameId: string;
  roomCode: RoomCode;
  version: GameVersion;
  phase: GamePhase;
  status: GameStatus;
  activePlayerId: string;
  turnNumber: number;
  indicatorTile: IndicatorTile;
  okeyTile: OkeyTile;
  drawPileCount: number;
  players: readonly PublicPlayerView[];
  discardPiles: readonly VisibleDiscardView[];
  lastAction: GameActionSummary;
  result: GameResult | null;
  turnTimer: OnlineTurnTimerState | null;
}>;

export type GameSnapshot = PublicGameView;

export type RoomView = Readonly<{
  roomId: string;
  roomCode: RoomCode;
  status: RoomStatus;
  hostMemberId: string | null;
  ownMemberId: string | null;
  seats: readonly (RoomSeat & { member: RoomMemberView | null })[];
  members: readonly RoomMemberView[];
  gameId: string | null;
  updatedAt: number;
}>;

export type OnlineGameEvent = Readonly<{
  eventId: string;
  roomId: string;
  gameId: string | null;
  version: GameVersion;
  type:
    | 'roomCreated'
    | 'playerJoined'
    | 'playerLeft'
    | 'botAdded'
    | 'botRemoved'
    | 'gameStarted'
    | 'playerDrew'
    | 'playerTookDiscard'
    | 'playerDiscarded'
    | 'playerWon'
    | 'gameEnded';
  payload: Record<string, string | number | boolean | null>;
  createdAt: number;
}>;

export type OnlineCommandResult = Readonly<{
  ok: true;
  room: RoomView;
  game: PublicGameView | PlayerGameViewResponse | null;
  eventIds: readonly string[];
  duplicate: boolean;
}>;

export type PlayerGameViewResponse = PublicGameView &
  Readonly<{
    selfPlayerId: string;
    takeableDiscard: TakeableDiscardView;
    players: readonly PlayerGameView[];
    winRewardCoins?: number | null;
  }>;

export type OnlineErrorResponse = Readonly<{
  ok: false;
  error: Readonly<{
    code: OnlineErrorCode;
    message: string;
    retryAfterMs?: number;
  }>;
  room?: RoomView | null;
  game?: PlayerGameViewResponse | PublicGameView | null;
}>;
