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

export type Player = Readonly<{
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  hand: readonly Tile[];
}>;

export type GamePhase = 'waitingForDraw' | 'waitingForDiscard' | 'finished';

export type GameStatus = 'active' | 'finished';

export type FinishReason = 'drawPileEmpty' | null;

export type DrawPile = readonly Tile[];

export type IndicatorTile = NormalTile;

export type OkeyTile = Readonly<{
  color: TileColor;
  number: TileNumber;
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
  | 'developmentTurn'
  | 'finishGame';

export type GameActionSummary = Readonly<{
  type: GameActionType;
  playerId: string | null;
  tileId: string | null;
  turnNumber: number;
  message: string;
}>;
