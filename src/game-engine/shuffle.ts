import type { Tile } from '@/types/game';
import { InvalidRandomValueError } from './errors';

export type RandomSource = () => number;

export function shuffleTiles(tiles: readonly Tile[], random: RandomSource = Math.random): Tile[] {
  const shuffled = [...tiles];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomValue = random();

    if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue >= 1) {
      throw new InvalidRandomValueError(
        'Random source must return a finite value in the range [0, 1). Received: ' + randomValue + '.',
      );
    }

    const swapIndex = Math.floor(randomValue * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}
