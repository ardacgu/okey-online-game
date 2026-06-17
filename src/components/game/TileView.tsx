import type { Tile } from '@/types/game';
import { getTileLabel, getTileShortLabel } from '@/lib/tile-format';

type TileViewProps = Readonly<{
  tile: Tile;
  selected?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  interactive?: boolean;
  draggable?: boolean;
  onSelect?: (tileId: string) => void;
  onPointerDown?: (event: React.PointerEvent<HTMLButtonElement>, tileId: string) => void;
  onPointerEnter?: (event: React.PointerEvent<HTMLButtonElement>, tileId: string) => void;
  onPointerUp?: (event: React.PointerEvent<HTMLButtonElement>, tileId: string) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLButtonElement>, tileId: string) => void;
}>;

export function TileView({
  tile,
  selected = false,
  invalid = false,
  disabled = false,
  interactive = false,
  draggable = false,
  onSelect,
  onPointerDown,
  onPointerEnter,
  onPointerUp,
  onKeyDown,
}: TileViewProps) {
  const colorClass = getTileColorClass(tile);
  const baseClass =
    'relative flex h-16 w-11 shrink-0 flex-col items-center justify-center rounded-md border bg-stone-50 text-sm font-bold shadow-sm outline-none transition sm:h-20 sm:w-14';
  const stateClass = invalid
    ? 'border-rose-600 ring-4 ring-rose-200'
    : selected
      ? 'border-cyan-500 ring-4 ring-cyan-300'
      : 'border-stone-300 focus-visible:ring-4 focus-visible:ring-cyan-300';
  const disabledClass = disabled ? 'opacity-50' : 'hover:-translate-y-1 hover:shadow-md';

  if (!interactive) {
    return (
      <div className={[baseClass, stateClass, colorClass].join(' ')} aria-label={getTileLabel(tile)}>
        <TileFace tile={tile} />
      </div>
    );
  }

  return (
    <button
      type="button"
      data-testid="tile-button"
      data-tile-id={tile.id}
      className={[baseClass, stateClass, disabledClass, draggable ? 'touch-none active:scale-95' : '', colorClass].join(' ')}
      aria-label={getTileLabel(tile)}
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onSelect?.(tile.id)}
      onPointerDown={(event) => onPointerDown?.(event, tile.id)}
      onPointerEnter={(event) => onPointerEnter?.(event, tile.id)}
      onPointerUp={(event) => onPointerUp?.(event, tile.id)}
      onKeyDown={(event) => onKeyDown?.(event, tile.id)}
    >
      <TileFace tile={tile} />
    </button>
  );
}

function TileFace({ tile }: Readonly<{ tile: Tile }>) {
  if (tile.kind === 'false-joker') {
    return (
      <>
        <span className="text-xl">J</span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-violet-700">joker</span>
      </>
    );
  }

  return (
    <>
      <span className="text-xl sm:text-2xl">{tile.number}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide">{getTileShortLabel(tile).slice(0, 1)}</span>
    </>
  );
}

function getTileColorClass(tile: Tile): string {
  if (tile.kind === 'false-joker') {
    return 'text-violet-800';
  }

  const classes = {
    red: 'text-red-700',
    blue: 'text-blue-700',
    black: 'text-slate-950',
    yellow: 'text-amber-700',
  } satisfies Record<typeof tile.color, string>;

  return classes[tile.color];
}
