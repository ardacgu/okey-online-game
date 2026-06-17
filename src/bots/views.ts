import type {
  BotDifficulty,
  BotPlayer,
  GameActionSummary,
  GamePhase,
  GameState,
  GameStatus,
  HumanPlayer,
  IndicatorTile,
  OkeyTile,
  Tile,
} from '@/types/game';
import { InvalidGameActionError } from '@/game-engine/errors';

export type PublicPlayerView = Readonly<{
  id: string;
  name: string;
  seatIndex: number;
  playerType: HumanPlayer['playerType'] | BotPlayer['playerType'];
  isBot: boolean;
  botDifficulty: BotDifficulty | null;
  handCount: number;
}>;

export type PrivatePlayerView = PublicPlayerView &
  Readonly<{
    hand: readonly Tile[];
  }>;

export type PlayerGameView = PublicPlayerView | PrivatePlayerView;

export type VisibleDiscard = Readonly<{
  playerId: string;
  count: number;
  topTile: Tile | null;
}>;

export type PublicGameView = Readonly<{
  phase: GamePhase;
  status: GameStatus;
  activePlayerId: string;
  startingPlayerId: string;
  turnNumber: number;
  revision: number;
  indicatorTile: IndicatorTile;
  okeyTile: OkeyTile;
  drawPileCount: number;
  players: readonly PublicPlayerView[];
  discardPiles: readonly VisibleDiscard[];
  lastAction: GameActionSummary;
}>;

export type BotGameView = Omit<PublicGameView, 'players'> &
  Readonly<{
    viewerPlayerId: string;
    viewerDifficulty: BotDifficulty;
    self: PrivatePlayerView;
    players: readonly PlayerGameView[];
    previousDiscard: VisibleDiscard;
  }>;

export type SpectatorGameView = PublicGameView;

export type BotDecisionContext = Readonly<{
  view: BotGameView;
}>;

export function createBotGameView(state: GameState, botPlayerId: string): BotGameView {
  const botPlayer = state.players.find((player) => player.id === botPlayerId);

  if (!botPlayer) {
    throw new InvalidGameActionError('Cannot create a bot view for missing player "' + botPlayerId + '".');
  }

  if (!botPlayer.isBot) {
    throw new InvalidGameActionError('Cannot create a bot view for human player "' + botPlayerId + '".');
  }

  const publicPlayers = state.players.map((player): PlayerGameView => {
    const publicView: PublicPlayerView = {
      id: player.id,
      name: player.name,
      seatIndex: player.seatIndex,
      playerType: player.playerType,
      isBot: player.isBot,
      botDifficulty: player.isBot ? player.botDifficulty : null,
      handCount: player.hand.length,
    };

    if (player.id !== botPlayerId) {
      return publicView;
    }

    return {
      ...publicView,
      hand: [...player.hand],
    };
  });

  const self = publicPlayers.find((player): player is PrivatePlayerView => player.id === botPlayerId && 'hand' in player);

  if (!self) {
    throw new InvalidGameActionError('Cannot create a private bot view without the bot hand.');
  }

  const discardPiles = state.players.map((player): VisibleDiscard => {
    const pile = state.discardPiles[player.id] ?? [];

    return {
      playerId: player.id,
      count: pile.length,
      topTile: pile.at(-1) ?? null,
    };
  });

  const previousIndex = (state.players.findIndex((player) => player.id === botPlayerId) + state.players.length - 1) % state.players.length;
  const previousPlayerId = state.players[previousIndex].id;
  const previousDiscard = discardPiles.find((pile) => pile.playerId === previousPlayerId);

  if (!previousDiscard) {
    throw new InvalidGameActionError('Cannot resolve previous discard for bot "' + botPlayerId + '".');
  }

  return {
    phase: state.phase,
    status: state.status,
    activePlayerId: state.activePlayerId,
    startingPlayerId: state.startingPlayerId,
    turnNumber: state.turnNumber,
    revision: state.revision,
    indicatorTile: state.indicatorTile,
    okeyTile: state.okeyTile,
    drawPileCount: state.drawPile.length,
    players: publicPlayers,
    discardPiles,
    lastAction: state.lastAction,
    viewerPlayerId: botPlayerId,
    viewerDifficulty: botPlayer.botDifficulty,
    self,
    previousDiscard,
  };
}
