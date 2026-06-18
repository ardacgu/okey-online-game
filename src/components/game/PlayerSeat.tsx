import type { Player, Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileBack } from './TileBack';
import { DiscardPile } from './DiscardPile';

type PlayerSeatProps = Readonly<{
  player: Player;
  discardPile: readonly Tile[];
  active: boolean;
  position: 'bottom' | 'left' | 'top' | 'right';
  discardInteractive?: boolean;
  discardDropEnabled?: boolean;
  discardDropTarget?: boolean;
  onTakeDiscard?: () => void;
  onStartDiscardDrag?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
}>;

export function PlayerSeat({
  player,
  discardPile,
  active,
  position,
  discardInteractive = false,
  discardDropEnabled = false,
  discardDropTarget = false,
  onTakeDiscard,
  onStartDiscardDrag,
}: PlayerSeatProps) {
  const isHorizontal = position === 'top' || position === 'bottom';

  return (
    <section
      className={[
        'min-w-0 rounded-lg border px-3 py-3 text-white shadow-sm',
        discardDropTarget
          ? 'border-amber-200 bg-amber-500/15 ring-2 ring-amber-200/80'
          : active
            ? 'border-cyan-300 bg-cyan-950/40 ring-2 ring-cyan-300/80'
            : 'border-white/15 bg-black/15',
      ].join(' ')}
      aria-label={player.name}
      data-player-seat={player.id}
      data-table-position={position}
      data-drop-target={discardDropEnabled ? 'discard' : undefined}
    >
      <div className={isHorizontal ? 'flex min-w-0 items-center justify-between gap-3' : 'flex min-w-0 flex-col items-center gap-2 text-center'}>
        <div>
          <div className="text-sm font-bold">{player.name}</div>
          <div className="mt-1 text-xs text-white/70">{active ? de.game.active : de.game.waiting}</div>
          <div className="text-xs text-white/70">
            {player.hand.length} {de.game.handTiles}
          </div>
        </div>
        {player.isBot ? <OpponentTileCount count={player.hand.length} compact={!isHorizontal} /> : null}
        <DiscardPile
          tiles={discardPile}
          compact={isHorizontal}
          interactive={discardInteractive}
          disabled={!discardInteractive}
          onTakeTop={onTakeDiscard}
          onPointerDownTop={onStartDiscardDrag}
        />
      </div>
    </section>
  );
}

function OpponentTileCount({ count, compact }: Readonly<{ count: number; compact: boolean }>) {
  const visibleBacks = Math.min(count, compact ? 5 : 10);

  return (
    <div className={compact ? 'flex flex-col -space-y-8' : 'flex -space-x-6'} aria-label={String(count) + ' verdeckte Steine'}>
      {Array.from({ length: visibleBacks }, (_, index) => (
        <TileBack key={index} />
      ))}
    </div>
  );
}
