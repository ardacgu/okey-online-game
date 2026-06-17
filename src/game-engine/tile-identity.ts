import type { EffectiveTileIdentity, OkeyTile, ResolvedTile, Tile } from '@/types/game';

export function isFalseJoker(tile: Tile): boolean {
  return tile.kind === 'false-joker';
}

export function isOkeyTile(tile: Tile, okeyTile: OkeyTile): boolean {
  return tile.kind === 'number' && tile.color === okeyTile.color && tile.number === okeyTile.number;
}

export function getEffectiveTileIdentity(tile: Tile, okeyTile: OkeyTile): EffectiveTileIdentity {
  if (isOkeyTile(tile, okeyTile)) {
    return { kind: 'okey' };
  }

  if (tile.kind === 'false-joker') {
    return {
      kind: 'natural',
      color: okeyTile.color,
      number: okeyTile.number,
    };
  }

  return {
    kind: 'natural',
    color: tile.color,
    number: tile.number,
  };
}

export function resolveTileAs(tile: Tile, color: OkeyTile['color'], number: OkeyTile['number'], okeyTile: OkeyTile): ResolvedTile {
  return {
    tile,
    color,
    number,
    isOkeyAssignment: isOkeyTile(tile, okeyTile),
    isFalseJoker: isFalseJoker(tile),
  };
}
