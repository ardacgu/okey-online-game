import type { IndicatorTile, OkeyTile, Tile, TileNumber } from '@/types/game';
import { InvalidTileError } from './errors';

export function calculateOkeyTile(indicatorTile: Tile): OkeyTile {
  if (indicatorTile.kind !== 'number') {
    throw new InvalidTileError('The false joker cannot be used as the indicator tile.');
  }

  assertValidIndicatorTile(indicatorTile);

  return {
    color: indicatorTile.color,
    number: getNextTileNumber(indicatorTile.number),
  };
}

function assertValidIndicatorTile(tile: IndicatorTile): void {
  if (!Number.isInteger(tile.number) || tile.number < 1 || tile.number > 13) {
    throw new InvalidTileError('Indicator tile number must be between 1 and 13. Received: ' + tile.number + '.');
  }
}

function getNextTileNumber(number: TileNumber): TileNumber {
  return number === 13 ? 1 : ((number + 1) as TileNumber);
}
