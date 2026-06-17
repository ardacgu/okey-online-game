import type { OkeyTile, Tile, TileColor } from '@/types/game';
import { de } from '@/i18n/de';

export function getTileLabel(tile: Tile): string {
  if (tile.kind === 'false-joker') {
    return de.game.falseJoker;
  }

  return getColorName(tile.color) + ' ' + tile.number;
}

export function getTileShortLabel(tile: Tile): string {
  if (tile.kind === 'false-joker') {
    return 'J';
  }

  return getColorInitial(tile.color) + tile.number;
}

export function getOkeyLabel(tile: OkeyTile): string {
  return getColorName(tile.color) + ' ' + tile.number;
}

export function getColorName(color: TileColor): string {
  return de.colors[color];
}

export function getColorInitial(color: TileColor): string {
  const initials: Record<TileColor, string> = {
    red: 'R',
    blue: 'B',
    black: 'S',
    yellow: 'G',
  };

  return initials[color];
}
