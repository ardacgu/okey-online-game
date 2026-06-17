import { TILE_COLORS, type Tile } from '@/types/game';

const colorRank = new Map(TILE_COLORS.map((color, index) => [color, index]));

export function sortTilesByColorThenNumber(tiles: readonly Tile[]): Tile[] {
  return stableSortTiles(tiles, (left, right) => {
    const kindDifference = getKindRank(left) - getKindRank(right);

    if (kindDifference !== 0) {
      return kindDifference;
    }

    if (left.kind === 'false-joker' || right.kind === 'false-joker') {
      return left.id.localeCompare(right.id);
    }

    const colorDifference = getColorRank(left.color) - getColorRank(right.color);
    return colorDifference === 0 ? left.number - right.number : colorDifference;
  });
}

export function sortTilesByNumberThenColor(tiles: readonly Tile[]): Tile[] {
  return stableSortTiles(tiles, (left, right) => {
    const kindDifference = getKindRank(left) - getKindRank(right);

    if (kindDifference !== 0) {
      return kindDifference;
    }

    if (left.kind === 'false-joker' || right.kind === 'false-joker') {
      return left.id.localeCompare(right.id);
    }

    const numberDifference = left.number - right.number;
    return numberDifference === 0 ? getColorRank(left.color) - getColorRank(right.color) : numberDifference;
  });
}

function stableSortTiles(tiles: readonly Tile[], compareTiles: (left: Tile, right: Tile) => number): Tile[] {
  return tiles
    .map((tile, index) => ({ tile, index }))
    .sort((left, right) => compareTiles(left.tile, right.tile) || left.index - right.index)
    .map(({ tile }) => tile);
}

function getKindRank(tile: Tile): number {
  return tile.kind === 'number' ? 0 : 1;
}

function getColorRank(color: string): number {
  return colorRank.get(color as never) ?? Number.MAX_SAFE_INTEGER;
}
