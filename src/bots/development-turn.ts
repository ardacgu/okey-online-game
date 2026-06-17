import type { GameState } from '@/types/game';
import { type RandomSource } from '@/game-engine/shuffle';
import { executeBotTurn } from './strategy';

export function executeDevelopmentTurn(state: GameState, random: RandomSource = Math.random): GameState {
  const result = executeBotTurn(state, state.activePlayerId, { random });

  return {
    ...result.state,
    lastAction: {
      ...result.state.lastAction,
      type: 'developmentTurn',
      message: 'Ein lokaler Testzug des Gegners wurde ausgeführt.',
    },
  };
}
