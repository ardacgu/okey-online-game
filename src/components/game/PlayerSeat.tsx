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
  const isSideSeat = position === 'left' || position === 'right';
  const isHumanSeat = !player.isBot;

  return (
    <section
      className={[
        'min-w-0 rounded-[1rem] px-3 py-3 text-[#fff8ea] transition',
        discardDropTarget
          ? 'border border-[#f6c66b] bg-[#d9a04d]/25 ring-2 ring-[#f6c66b]/85'
          : active
            ? 'border border-[#48d9c9] bg-[#063e34]/70 ring-2 ring-[#20b9a7]/70'
            : 'border border-[#fff8ea]/14 bg-black/[0.18]',
        isHumanSeat ? 'shadow-[inset_0_1px_rgba(255,255,255,0.16),0_10px_22px_rgba(0,0,0,0.18)]' : 'shadow-[inset_0_1px_rgba(255,255,255,0.12)]',
      ].join(' ')}
      aria-label={player.name}
      data-player-seat={player.id}
      data-table-position={position}
      data-drop-target={discardDropEnabled ? 'discard' : undefined}
    >
      <div className={isSideSeat ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2' : 'flex min-w-0 items-center justify-between gap-3'}>
        <div className={isSideSeat ? 'grid min-w-0 justify-items-center gap-2 text-center' : 'flex min-w-0 items-center gap-3'}>
          <div className="min-w-16">
            <div className="truncate text-sm font-black">{player.name}</div>
            <div className={['mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide', active ? 'bg-[#20b9a7] text-[#04382f]' : 'bg-[#fff8ea]/12 text-[#fff8ea]/72'].join(' ')}>
              {active ? de.game.active : de.game.waiting}
            </div>
            <div className="mt-1 text-xs font-semibold text-[#fff8ea]/70">
              {player.hand.length} {de.game.handTiles}
            </div>
          </div>
          {player.isBot ? <OpponentRack count={player.hand.length} compact={!isHorizontal} /> : null}
        </div>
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

function OpponentRack({ count, compact }: Readonly<{ count: number; compact: boolean }>) {
  const visibleBacks = Math.min(count, compact ? 5 : 6);

  return (
    <div
      className={[
        'okey-wood relative shrink-0 rounded-[1rem] border border-[#3e2112]/35 p-2',
        compact ? 'min-h-36 w-16' : 'w-36 sm:w-48',
      ].join(' ')}
      aria-label={String(count) + ' verdeckte Steine'}
    >
      <div className={compact ? 'mx-auto flex flex-col items-center -space-y-9' : 'flex justify-center -space-x-6'}>
        {Array.from({ length: visibleBacks }, (_, index) => (
          <TileBack key={index} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-1 h-1 rounded-full bg-[#3a1d0f]/30" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-2 top-1 h-1 rounded-full bg-[#ffe2a0]/18" aria-hidden="true" />
    </div>
  );
}
