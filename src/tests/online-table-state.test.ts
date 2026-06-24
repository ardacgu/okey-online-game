import { describe, expect, it } from 'vitest';
import { getRelativeTablePositions, getTakeablePreviousDiscard } from '@/game-engine';
import { createOnlineTableState } from '@/online/client/OnlineGameClient';
import type { PlayerGameView, PlayerGameViewResponse } from '@/online/domain/types';
import type { Tile } from '@/types/game';

const previousTopTile: Tile = { id: 'visible-left-top', kind: 'number', color: 'red', number: 7, copy: 1 };
const otherTopTile: Tile = { id: 'visible-other-top', kind: 'number', color: 'blue', number: 9, copy: 1 };
const selfTile: Tile = { id: 'self-tile-1', kind: 'number', color: 'black', number: 3, copy: 1 };

describe('online table state adapter', () => {
  it('maps the viewer previous discard to the left table position without foreign hand IDs', () => {
    const view = createPlayerView();
    const tableState = createOnlineTableState(view);
    const positions = getRelativeTablePositions(tableState.players, 'p2');
    const takeableDiscard = getTakeablePreviousDiscard(tableState, 'p2');
    const previousPlayer = tableState.players.find((player) => player.id === 'p1');
    const otherPlayer = tableState.players.find((player) => player.id === 'p3');

    expect(positions.left.id).toBe('p1');
    expect(takeableDiscard.previousPlayerId).toBe('p1');
    expect(takeableDiscard.topTile?.id).toBe(previousTopTile.id);
    expect(takeableDiscard.canTake).toBe(true);
    expect(tableState.discardPiles.p1.map((tile) => tile.id)).toEqual([previousTopTile.id]);
    expect(tableState.discardPiles.p3.at(-1)?.id).toBe(otherTopTile.id);
    expect(previousPlayer?.hand.map((tile) => tile.id).every((tileId) => tileId.startsWith('hidden-hand-p1-'))).toBe(true);
    expect(otherPlayer?.hand.map((tile) => tile.id).every((tileId) => tileId.startsWith('hidden-hand-p3-'))).toBe(true);
    expect(tableState.players.find((player) => player.id === 'p2')?.hand.map((tile) => tile.id)).toEqual([selfTile.id]);
    expect(previousPlayer?.isBot).toBe(false);
    expect(previousPlayer?.hand).toHaveLength(14);
  });
});

function createPlayerView(): PlayerGameViewResponse {
  const players: readonly PlayerGameView[] = [
    {
      id: 'p1',
      name: 'Ada',
      seatIndex: 0,
      memberType: 'human',
      handCount: 14,
      connected: true,
      isHost: true,
      botDifficulty: null,
    },
    {
      id: 'p2',
      name: 'Ben',
      seatIndex: 1,
      memberType: 'human',
      handCount: 1,
      connected: true,
      isHost: false,
      botDifficulty: null,
      hand: [selfTile],
    },
    {
      id: 'p3',
      name: 'Can',
      seatIndex: 2,
      memberType: 'human',
      handCount: 14,
      connected: true,
      isHost: false,
      botDifficulty: null,
    },
    {
      id: 'p4',
      name: 'Deniz',
      seatIndex: 3,
      memberType: 'bot',
      handCount: 14,
      connected: true,
      isHost: false,
      botDifficulty: 'medium',
    },
  ];

  return {
    gameId: 'game-1',
    roomCode: 'ROOM42',
    version: 7,
    phase: 'waitingForDraw',
    status: 'active',
    activePlayerId: 'p2',
    turnNumber: 3,
    indicatorTile: { id: 'indicator', kind: 'number', color: 'yellow', number: 5, copy: 1 },
    okeyTile: { color: 'yellow', number: 6 },
    drawPileCount: 40,
    selfPlayerId: 'p2',
    takeableDiscard: {
      playerId: 'p1',
      count: 2,
      topTile: previousTopTile,
      canTake: true,
    },
    players,
    discardPiles: [
      { playerId: 'p1', count: 2, topTile: previousTopTile },
      { playerId: 'p2', count: 0, topTile: null },
      { playerId: 'p3', count: 1, topTile: otherTopTile },
      { playerId: 'p4', count: 0, topTile: null },
    ],
    lastAction: {
      type: 'discardTile',
      playerId: 'p1',
      tileId: previousTopTile.id,
      turnNumber: 2,
      message: 'Ein Stein wurde abgelegt.',
    },
    result: null,
    turnTimer: null,
  };
}
