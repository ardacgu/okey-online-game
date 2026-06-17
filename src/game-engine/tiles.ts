import { TILE_COLORS, type Tile, type TileColor, type TileNumber } from '@/types/game';

const FIRST_TILE_NUMBER = 1;
const LAST_TILE_NUMBER = 13;

export function createTileSet(): Tile[] {
  const tiles: Tile[] = [];

  for (const color of TILE_COLORS) {
    for (let number = FIRST_TILE_NUMBER; number <= LAST_TILE_NUMBER; number += 1) {
      for (const copy of [1, 2] as const) {
        tiles.push({
          id: createNormalTileId(color, number as TileNumber, copy),
          kind: 'number',
          color,
          number: number as TileNumber,
          copy,
        });
      }
    }
  }

  for (const copy of [1, 2] as const) {
    tiles.push({
      id: 'false-joker-' + copy,
      kind: 'false-joker',
      copy,
    });
  }

  return tiles;
}

function createNormalTileId(color: TileColor, number: TileNumber, copy: 1 | 2): string {
  return color + '-' + number + '-' + copy;
}
