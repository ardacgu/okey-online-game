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
    'okey-tile relative flex h-16 w-11 shrink-0 flex-col items-center justify-center rounded-lg border text-sm font-black outline-none transition sm:h-20 sm:w-14';
  const stateClass = invalid
    ? 'border-rose-600 ring-4 ring-rose-200'
    : selected
      ? 'border-[#16b5a3] ring-4 ring-[#20b9a7]/35'
      : 'border-[#d3b98d] focus-visible:ring-4 focus-visible:ring-[#20b9a7]/35';
  const disabledClass = disabled ? 'opacity-50' : 'hover:-translate-y-1 hover:shadow-[0_12px_18px_rgba(42,25,12,0.28)]';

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
      className={[baseClass, stateClass, disabledClass, draggable ? 'okey-draggable-tile touch-none active:scale-95' : '', colorClass].join(' ')}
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
        <span className="text-3xl leading-none drop-shadow-sm">★</span>
        <span className="mt-1 text-[9px] font-black uppercase tracking-wide text-violet-700">joker</span>
      </>
    );
  }

  return (
    <>
      <span className="text-[1.65rem] leading-none drop-shadow-sm sm:text-[1.95rem]">{tile.number}</span>
      <span className="mt-1 rounded-full bg-current/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide">{getTileShortLabel(tile).slice(0, 1)}</span>
    </>
  );
}

function getTileColorClass(tile: Tile): string {
  if (tile.kind === 'false-joker') {
    return 'text-violet-800';
  }

  const classes = {
    red: 'text-[#b9312d]',
    blue: 'text-[#1769b3]',
    black: 'text-slate-950',
    yellow: 'text-[#bd7d16]',
  } satisfies Record<typeof tile.color, string>;

  return classes[tile.color];
}
