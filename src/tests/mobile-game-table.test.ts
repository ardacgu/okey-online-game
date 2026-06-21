import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileGameTable } from '@/components/game/MobileGameTable';
import type { GameState, Tile } from '@/types/game';

const tile: Tile = { id: 'red-4-a', kind: 'number', color: 'red', number: 4, copy: 1 };

const state: GameState = {
  phase: 'waitingForDiscard',
  status: 'active',
  players: [
    { id: 'human', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [tile] },
    { id: 'left', name: 'Links', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [tile] },
    { id: 'top', name: 'Oben', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [tile] },
    { id: 'right', name: 'Rechts', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [tile] },
  ],
  drawPile: [tile],
  discardPiles: { human: [], left: [tile], top: [tile], right: [tile] },
  indicatorTile: tile,
  okeyTile: { color: 'red', number: 5 },
  activePlayerId: 'human',
  startingPlayerId: 'human',
  turnNumber: 1,
  revision: 1,
  finishReason: null,
  result: null,
  lastAction: { type: 'initialDeal', playerId: null, tileId: null, turnNumber: 0, message: '' },
};

describe('mobile game table', () => {
  it('renders a separate compact table with only the self discard as a drop target', () => {
    const markup = renderToStaticMarkup(createElement(MobileGameTable, {
      state,
      humanPlayer: state.players[0],
      sortedHumanTiles: [tile],
      selectedTileId: null,
      humanRack: createElement('div', { 'data-testid': 'rack' }),
      canDraw: false,
      canTakeDiscard: false,
      canDropRackTile: true,
      previousPlayerId: 'right',
      onDraw: () => undefined,
      onTakeDiscard: () => undefined,
      onStartDrawDrag: () => undefined,
      onStartDiscardDrag: () => undefined,
      activeDropTarget: { type: 'none' },
    }));

    expect(markup).toContain('okey-mobile-game-table');
    expect(markup.match(/okey-mobile-seat-details-swapped/g) ?? []).toHaveLength(2);
    expect(markup).toContain('data-drop-target="declareWin"');
    expect(markup.match(/data-drop-target="discard"/g) ?? []).toHaveLength(1);
    expect(markup.match(/data-discard-zone="discard"/g) ?? []).toHaveLength(1);
  });
});
