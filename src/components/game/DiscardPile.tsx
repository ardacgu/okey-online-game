import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';

type DiscardPileProps = Readonly<{
  tiles: readonly Tile[];
  compact?: boolean;
  stableSize?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  onTakeTop?: () => void;
  onPointerDownTop?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
}>;

export function DiscardPile({ tiles, compact = false, stableSize = false, interactive = false, disabled = false, onTakeTop, onPointerDownTop }: DiscardPileProps) {
  const topTile = tiles.at(-1);
  const tile = topTile ? (
    <TileView tile={topTile} />
  ) : (
    <div className="grid min-h-12 min-w-16 place-items-center rounded-lg border border-dashed border-[#f8ecd7]/35 bg-black/10 px-3 py-2 text-xs font-semibold text-[#fff8ea]/65">
      {de.game.emptyDiscard}
    </div>
  );

  return (
    <div className={['okey-discard-pad', stableSize ? 'okey-discard-pad-stable' : '', compact ? 'okey-discard-pad-compact flex items-center gap-2' : 'flex flex-col items-center gap-2'].join(' ')}>
      <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[#fff8ea]/68">{de.game.discardPile}</span>
      {interactive && topTile ? (
        <button
          type="button"
          data-testid="table-take-discard"
          data-drag-source="previousDiscard"
          data-tile-id={topTile.id}
          className="okey-draggable-source rounded-lg touch-none outline-none transition hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-[#20b9a7]/35 disabled:cursor-not-allowed disabled:opacity-55"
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
