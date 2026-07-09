import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerSeat } from '@/components/game/PlayerSeat';
import { OnlineRoomSeatIdentity } from '@/online/client/OnlineRoomClient';
import type { Player } from '@/types/game';
import type { PublicShopSelectionView, RoomView } from '@/online/domain/types';
import { applyPublicSelectionsToRoomView } from '@/online/shop/shop-public-selection';

const selection: PublicShopSelectionView = {
  activeAvatar: 'avatar-cay',
  activeFrame: 'frame-gold',
  activeTable: 'table-istanbul',
};

describe('public online shop selection', () => {
  it('adds only public cosmetic data to human room members', () => {
    const room = createRoomView();
    const enriched = applyPublicSelectionsToRoomView(room, new Map([['user-1', selection]]));
    const serialized = JSON.stringify(enriched);

    expect(enriched.members[0]?.publicShopSelection).toEqual(selection);
    expect(serialized).not.toContain('coinBalance');
    expect(serialized).not.toContain('ownedItemIds');
    expect(serialized).not.toContain('purchaseTransactions');
  });

  it('renders avatar and frame for a human room member but leaves bots unchanged', () => {
    const humanMarkup = renderToStaticMarkup(createElement(OnlineRoomSeatIdentity, {
      member: { ...createRoomView().members[0], publicShopSelection: selection },
    }));
    const botMarkup = renderToStaticMarkup(createElement(OnlineRoomSeatIdentity, {
      member: createRoomView().members[1],
    }));

    expect(humanMarkup).toContain('data-avatar-id="avatar-cay"');
    expect(humanMarkup).toContain('data-avatar-image="/shop/avatars/avatar-cay.png"');
    expect(humanMarkup).toContain('data-frame-id="frame-gold"');
    expect(botMarkup).not.toContain('data-avatar-id');
  });

  it('renders public avatar and frame at a human online player seat', () => {
    const player: Player = {
      id: 'user-1',
      name: 'Ada',
      seatIndex: 0,
      playerType: 'human',
      isBot: false,
      hand: [],
    };
    const markup = renderToStaticMarkup(createElement(PlayerSeat, {
      player,
      discardPile: [],
      active: false,
      position: 'bottom',
      publicShopSelection: selection,
    }));

    expect(markup).toContain('data-avatar-id="avatar-cay"');
    expect(markup).toContain('%2Fshop%2Favatars%2Favatar-cay.png');
    expect(markup).toContain('data-avatar-shape="rounded-square"');
    expect(markup).toContain('data-frame-id="frame-gold"');
  });

  it('falls back to the simit image for a human player without a valid avatar id', () => {
    const player: Player = {
      id: 'user-1',
      name: 'Ada',
      seatIndex: 0,
      playerType: 'human',
      isBot: false,
      hand: [],
    };
    const markup = renderToStaticMarkup(createElement(PlayerSeat, {
      player,
      discardPile: [],
      active: false,
      position: 'bottom',
      publicShopSelection: { ...selection, activeAvatar: '' },
    }));

    expect(markup).toContain('data-avatar-id="avatar-simit"');
    expect(markup).toContain('data-avatar-image="/shop/avatars/avatar-simit.png"');
  });
});

function createRoomView(): RoomView {
  const fallback: PublicShopSelectionView = {
    activeAvatar: 'avatar-simit',
    activeFrame: 'frame-wood',
    activeTable: 'table-classic',
  };
  const human = {
    memberId: 'user-1',
    type: 'human' as const,
    displayName: 'Ada',
    connected: true,
    joinedAt: 1,
    publicShopSelection: fallback,
  };
  const bot = {
    memberId: 'bot-1',
    type: 'bot' as const,
    displayName: 'Bot 2',
    connected: true,
    joinedAt: 1,
    botDifficulty: 'medium' as const,
    publicShopSelection: null,
  };

  return {
    roomId: 'room-1',
    roomCode: 'ABC123',
    status: 'waiting',
    hostMemberId: 'user-1',
    ownMemberId: 'user-1',
    members: [human, bot],
    seats: [
      { seatIndex: 0, memberId: 'user-1', member: human },
      { seatIndex: 1, memberId: 'bot-1', member: bot },
      { seatIndex: 2, memberId: null, member: null },
      { seatIndex: 3, memberId: null, member: null },
    ],
    gameId: null,
    updatedAt: 1,
  };
}
