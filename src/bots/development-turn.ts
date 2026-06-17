import type { GameState } from '@/types/game';
import { InvalidGameActionError } from '@/game-engine/errors';
import { discardTile, drawTileFromPile } from '@/game-engine/state';
import { type RandomSource } from '@/game-engine/shuffle';

export function executeDevelopmentTurn(state: GameState, random: RandomSource = Math.random): GameState {
  const activePlayer = state.players.find((player) => player.id === state.activePlayerId);

  if (!activePlayer) {
    throw new InvalidGameActionError('Cannot execute a development turn without an active player.');
  }

  if (!activePlayer.isBot) {
    throw new InvalidGameActionError('Development turns are only allowed for non-human test players.');
  }

  let nextState = state;

  if (nextState.phase === 'waitingForDraw') {
    nextState = drawTileFromPile(nextState, activePlayer.id);
  }

  if (nextState.phase === 'waitingForDiscard') {
    const currentPlayer = nextState.players.find((player) => player.id === activePlayer.id);
    const hand = currentPlayer?.hand ?? [];

    if (hand.length === 0) {
      throw new InvalidGameActionError('Development player has no tile to discard.');
    }

    const randomValue = random();

    if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
      throw new InvalidGameActionError('Random source must return a finite value in the range [0, 1).');
    }

    nextState = discardTile(nextState, activePlayer.id, hand[Math.floor(randomValue * hand.length)].id);
  }

  return {
    ...nextState,
    lastAction: {
      ...nextState.lastAction,
      type: 'developmentTurn',
      message: 'Ein lokaler Testzug des Gegners wurde ausgeführt.',
    },
  };
}
