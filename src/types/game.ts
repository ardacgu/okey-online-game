export const TILE_COLORS = Object.freeze(['red', 'blue', 'black', 'yellow'] as const);

export type TileColor = (typeof TILE_COLORS)[number];

export type TileNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export type TileCopy = 1 | 2;

export type NormalTile = Readonly<{
  id: string;
  kind: 'number';
  color: TileColor;
  number: TileNumber;
  copy: TileCopy;
}>;

export type FalseJokerTile = Readonly<{
  id: string;
  kind: 'false-joker';
  copy: TileCopy;
}>;

export type Tile = NormalTile | FalseJokerTile;

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type HumanPlayer = Readonly<{
  id: string;
  name: string;
  seatIndex: number;
  playerType: 'human';
  isBot: false;
  botDifficulty?: never;
  hand: readonly Tile[];
}>;

export type BotPlayer = Readonly<{
  id: string;
  name: string;
  seatIndex: number;
  playerType: 'bot';
  isBot: true;
  botDifficulty: BotDifficulty;
  hand: readonly Tile[];
}>;

export type Player = HumanPlayer | BotPlayer;

export type GamePhase = 'waitingForDraw' | 'waitingForDiscard' | 'finished';

export type GameStatus = 'active' | 'finished';

export type FinishReason = 'drawPileEmpty' | 'declaredWin' | null;

export type DrawPile = readonly Tile[];

export type IndicatorTile = NormalTile;

export type OkeyTile = Readonly<{
  color: TileColor;
  number: TileNumber;
}>;

export type EffectiveTileIdentity =
  | Readonly<{
      kind: 'natural';
      color: TileColor;
      number: TileNumber;
    }>
  | Readonly<{
      kind: 'okey';
    }>;

export type JokerAssignment = Readonly<{
  tileId: string;
  represents: Readonly<{
    color: TileColor;
    number: TileNumber;
  }>;
}>;

export type ResolvedTile = Readonly<{
  tile: Tile;
  color: TileColor;
  number: TileNumber;
  isOkeyAssignment: boolean;
  isFalseJoker: boolean;
}>;

export type MeldType = 'group' | 'run';

export type GroupMeld = Readonly<{
  type: 'group';
  tiles: readonly Tile[];
  resolvedTiles: readonly ResolvedTile[];
  jokerAssignments: readonly JokerAssignment[];
  number: TileNumber;
}>;

export type RunMeld = Readonly<{
  type: 'run';
  tiles: readonly Tile[];
  resolvedTiles: readonly ResolvedTile[];
  jokerAssignments: readonly JokerAssignment[];
  color: TileColor;
  numbers: readonly TileNumber[];
}>;

export type Meld = GroupMeld | RunMeld;

export type PairMeld = Readonly<{
  tiles: readonly Tile[];
  resolvedTiles: readonly ResolvedTile[];
  jokerAssignments: readonly JokerAssignment[];
  color: TileColor;
  number: TileNumber;
}>;

export type WinType = 'standard';

export type RackGroup = Readonly<{
  row: 0 | 1;
  index: number;
  tileIds: readonly string[];
}>;

export type InvalidMeldReason =
  | 'tooFewTiles'
  | 'tooManyTiles'
  | 'notRunOrGroup'
  | 'duplicateTile'
  | 'missingTile'
  | 'wrongTileCount';

export type VisibleMeldValidation =
  | Readonly<{
      isValid: true;
      group: RackGroup;
      meld: Meld;
      reason: null;
    }>
  | Readonly<{
      isValid: false;
      group: RackGroup;
      meld: null;
      reason: InvalidMeldReason;
    }>;

export type WinningRackValidation = Readonly<{
  isValid: boolean;
  groups: readonly VisibleMeldValidation[];
  invalidGroups: readonly VisibleMeldValidation[];
  arrangement: WinningArrangement | null;
}>;

export type WinningArrangement = Readonly<{
  type: WinType;
  melds: readonly Meld[];
  pairs: readonly PairMeld[];
  tiles: readonly Tile[];
  jokerAssignments: readonly JokerAssignment[];
}>;

export type GameResult = Readonly<{
  winnerId: string;
  winType: WinType;
  arrangement: WinningArrangement;
  finalDiscardTile: Tile;
  finalDiscardWasOkey: boolean;
}>;

export type GameState = Readonly<{
  phase: GamePhase;
  status: GameStatus;
  players: readonly Player[];
  drawPile: DrawPile;
  discardPiles: Readonly<Record<string, readonly Tile[]>>;
  indicatorTile: IndicatorTile;
  okeyTile: OkeyTile;
  activePlayerId: string;
  startingPlayerId: string;
  turnNumber: number;
  revision: number;
  finishReason: FinishReason;
  result: GameResult | null;
  lastAction: GameActionSummary;
}>;

export type DealResult = Readonly<{
  players: readonly Player[];
  drawPile: DrawPile;
}>;

export type GameActionType =
  | 'initialDeal'
  | 'drawFromPile'
  | 'takePreviousDiscard'
  | 'discardTile'
  | 'declareWin'
  | 'botTurn'
  | 'developmentTurn'
  | 'finishGame';

export type GameActionSummary = Readonly<{
  type: GameActionType;
  playerId: string | null;
  tileId: string | null;
  turnNumber: number;
  message: string;
}>;
