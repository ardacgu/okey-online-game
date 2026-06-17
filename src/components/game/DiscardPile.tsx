import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';

type DiscardPileProps = Readonly<{
  tiles: readonly Tile[];
  compact?: boolean;
}>;

export function DiscardPile({ tiles, compact = false }: DiscardPileProps) {
  const topTile = tiles.at(-1);

  return (
    <div className={compact ? 'flex items-center gap-2' : 'flex flex-col items-center gap-2'}>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-white/65">{de.game.discardPile}</span>
      {topTile ? <TileView tile={topTile} /> : <div className="rounded border border-dashed border-white/25 px-3 py-2 text-xs text-white/60">{de.game.emptyDiscard}</div>}
    </div>
  );
}
