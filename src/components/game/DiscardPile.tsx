import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';

type DiscardPileProps = Readonly<{
  tiles: readonly Tile[];
  compact?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  onTakeTop?: () => void;
  onPointerDownTop?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
}>;

export function DiscardPile({ tiles, compact = false, interactive = false, disabled = false, onTakeTop, onPointerDownTop }: DiscardPileProps) {
  const topTile = tiles.at(-1);
  const tile = topTile ? <TileView tile={topTile} /> : <div className="rounded border border-dashed border-white/25 px-3 py-2 text-xs text-white/60">{de.game.emptyDiscard}</div>;

  return (
    <div className={compact ? 'flex items-center gap-2' : 'flex flex-col items-center gap-2'}>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-white/65">{de.game.discardPile}</span>
      {interactive && topTile ? (
        <button
          type="button"
          data-testid="table-take-discard"
          data-drag-source="previousDiscard"
          data-tile-id={topTile.id}
          className="rounded-md touch-none outline-none transition hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-55"
          disabled={disabled}
          onClick={onTakeTop}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onTakeTop?.();
            }
          }}
          onPointerDown={(event) => onPointerDownTop?.(event, topTile)}
        >
          {tile}
        </button>
      ) : (
        tile
      )}
    </div>
  );
}
