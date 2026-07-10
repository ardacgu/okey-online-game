import type { GameActionSummary, GameState, Player, Tile } from '@/types/game';
import { getTakeablePreviousDiscard } from '@/game-engine/player-order';
import type { OnlineGameSession, OnlineRoom, PlayerGameView, PlayerGameViewResponse, PublicGameView, PublicPlayerView, PublicShopSelectionView, RoomMemberView, RoomView, VisibleDiscardView } from '../domain/types';

export const defaultPublicShopSelection: PublicShopSelectionView = {
  activeAvatar: 'avatar-simit',
  activeFrame: 'frame-wood',
  activeTable: 'table-classic',
};

export function createRoomView(room: OnlineRoom, viewerMemberId: string | null): RoomView {
  const members = room.members.map(toRoomMemberView);

  return {
    roomId: room.roomId,
    roomCode: room.roomCode,
    status: room.status,
    hostMemberId: room.hostMemberId,
    ownMemberId: viewerMemberId,
    seats: room.seats.map((seat) => ({
      ...seat,
      member: members.find((member) => member.memberId === seat.memberId) ?? null,
    })),
    members,
    gameId: room.gameId,
    updatedAt: room.updatedAt,
  };
}

export function createPublicGameView(room: OnlineRoom, session: OnlineGameSession): PublicGameView {
  const state = session.state;

  return {
    gameId: session.gameId,
    roomCode: room.roomCode,
    version: session.version,
    phase: state.phase,
    status: state.status,
    activePlayerId: state.activePlayerId,
    turnNumber: state.turnNumber,
    indicatorTile: state.indicatorTile,
    okeyTile: state.okeyTile,
    drawPileCount: state.drawPile.length,
    players: state.players.map((player) => createPublicPlayerView(room, player)),
    discardPiles: createVisibleDiscards(state),
    lastAction: sanitizeActionSummary(state.lastAction),
    result: state.result,
    turnTimer: session.turnTimer,
  };
}

export function createPlayerGameView(room: OnlineRoom, session: OnlineGameSession, viewerMemberId: string): PlayerGameViewResponse {
  const publicView = createPublicGameView(room, session);
  const takeableDiscard = getTakeablePreviousDiscard(session.state, viewerMemberId);

  return {
    ...publicView,
    selfPlayerId: viewerMemberId,
    takeableDiscard: {
      playerId: takeableDiscard.previousPlayerId,
      count: takeableDiscard.discardPile.length,
      topTile: takeableDiscard.topTile,
      canTake: takeableDiscard.canTake,
    },
    players: session.state.players.map((player): PlayerGameView => {
      const publicPlayer = createPublicPlayerView(room, player);

      if (player.id !== viewerMemberId) {
        return publicPlayer;
      }

      return {
        ...publicPlayer,
        hand: [...player.hand],
      };
    }),
  };
}

function sanitizeActionSummary(action: GameActionSummary): GameActionSummary {
  if (action.type !== 'drawFromPile') {
    return action;
  }

  return {
    ...action,
    tileId: null,
  };
}

function createPublicPlayerView(room: OnlineRoom, player: Player): PublicPlayerView {
  const member = room.members.find((candidate) => candidate.memberId === player.id);

  return {
    id: player.id,
    name: member?.displayName ?? player.name,
    seatIndex: player.seatIndex,
    memberType: member?.type ?? (player.isBot ? 'bot' : 'human'),
    handCount: player.hand.length,
    connected: member?.connected ?? false,
    isHost: room.hostMemberId === player.id,
    botDifficulty: member?.type === 'bot' ? member.botDifficulty ?? null : null,
    publicShopSelection: member?.type === 'bot' || player.isBot ? null : defaultPublicShopSelection,
  };
}

function toRoomMemberView(member: OnlineRoom['members'][number]): RoomMemberView {
  return {
    ...member,
    publicShopSelection: member.type === 'human' ? defaultPublicShopSelection : null,
  };
}

function createVisibleDiscards(state: GameState): readonly VisibleDiscardView[] {
  return state.players.map((player) => {
    const pile: readonly Tile[] = state.discardPiles[player.id] ?? [];

    return {
      playerId: player.id,
      count: pile.length,
      topTile: pile.at(-1) ?? null,
    };
  });
}
