import type { Player, Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileBack } from './TileBack';
import { DiscardPile } from './DiscardPile';
import { OnlineAvatarBadge } from '@/components/auth/OnlineAvatarBadge';
import type { PublicShopSelectionView } from '@/online/domain/types';

type PlayerSeatProps = Readonly<{
  player: Player;
  discardPile: readonly Tile[];
  active: boolean;
  thinking?: boolean;
  thinkingDurationMs?: number;
  thinkingProcessing?: boolean;
  humanTimer?: boolean;
  humanTimerDurationMs?: number;
  humanTimerRemainingMs?: number;
  position: 'bottom' | 'left' | 'top' | 'right';
  opponentLayout?: boolean;
  discardInteractive?: boolean;
  discardDropEnabled?: boolean;
  discardDropTarget?: boolean;
  stableDiscardSize?: boolean;
  publicShopSelection?: PublicShopSelectionView | null;
  onTakeDiscard?: () => void;
  onStartDiscardDrag?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
}>;

export function PlayerSeat({
  player,
  discardPile,
  active,
  thinking = false,
  thinkingDurationMs = 1000,
  thinkingProcessing = false,
  humanTimer = false,
  humanTimerDurationMs = 15000,
  humanTimerRemainingMs = 15000,
  position,
  opponentLayout = false,
  discardInteractive = false,
  discardDropEnabled = false,
  discardDropTarget = false,
  stableDiscardSize = false,
  publicShopSelection = null,
  onTakeDiscard,
  onStartDiscardDrag,
}: PlayerSeatProps) {
  const isHorizontal = position === 'top' || position === 'bottom';
  const isSideSeat = position === 'left' || position === 'right';
  const isHumanSeat = !player.isBot;
  const usesOpponentLayout = player.isBot || opponentLayout;
  const shouldShowThinking = player.isBot && active && thinking;
  const shouldShowHumanTimer = !player.isBot && active && humanTimer;
  const humanTimerProgress = Math.max(0, Math.min(1, humanTimerRemainingMs / humanTimerDurationMs));
  const humanTimerSeconds = Math.max(0, Math.ceil(humanTimerRemainingMs / 1000));
  const info = (
    <div className={`okey-seat-info${isHumanSeat && publicShopSelection ? ' okey-seat-info-with-avatar' : ''}`}>
      {isHumanSeat && publicShopSelection ? (
        <OnlineAvatarBadge
          avatarId={publicShopSelection.activeAvatar}
          frameId={publicShopSelection.activeFrame}
        />
      ) : null}
      <div className="truncate text-sm font-black">{player.name}</div>
      <div className={['mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide', active ? 'bg-[#20b9a7] text-[#04382f]' : 'bg-[#fff8ea]/12 text-[#fff8ea]/72'].join(' ')}>
        {active ? de.game.active : de.game.waiting}
      </div>
      <div className="mt-1 text-xs font-semibold text-[#fff8ea]/70">
        {player.hand.length} {de.game.handTiles}
      </div>
      {shouldShowThinking ? (
        <div
          className={['okey-bot-thinking', thinkingProcessing ? 'okey-bot-thinking-processing' : ''].join(' ')}
          data-testid="bot-thinking-indicator"
          data-bot-processing={thinkingProcessing ? 'true' : undefined}
          style={{ '--okey-bot-thinking-duration': String(thinkingDurationMs) + 'ms' } as React.CSSProperties}
        >
          <span className="sr-only">{thinkingProcessing ? 'Bot-Zug wird verarbeitet' : de.game.botThinking}</span>
          <span aria-hidden="true" />
        </div>
      ) : null}
      {shouldShowHumanTimer ? (
        <div
          className="okey-human-turn-timer"
          data-testid="human-turn-timer"
          style={{ '--okey-human-turn-progress': String(humanTimerProgress) } as React.CSSProperties}
        >
          <span>{humanTimerSeconds}s</span>
          <span aria-hidden="true" />
        </div>
      ) : null}
    </div>
  );
  const discard = (
    <div
      className={['okey-seat-discard-zone', discardDropTarget ? 'okey-seat-discard-zone-active' : ''].join(' ')}
      data-discard-zone={discardDropEnabled ? 'discard' : undefined}
    >
      <DiscardPile
        tiles={discardPile}
        compact={isHorizontal}
        stableSize={stableDiscardSize}
        interactive={discardInteractive}
        disabled={!discardInteractive}
        onTakeTop={onTakeDiscard}
        onPointerDownTop={onStartDiscardDrag}
      />
    </div>
  );

  return (
    <section
      className={[
        'okey-seat min-w-0 px-3 py-3 text-[#fff8ea] transition',
        'okey-seat-' + position,
        discardDropTarget
          ? 'okey-seat-drop-target ring-2 ring-[#f6c66b]/85'
          : active
            ? 'okey-seat-active ring-2 ring-[#20b9a7]/70'
            : 'okey-seat-idle',
        isHumanSeat ? 'okey-seat-human' : 'okey-seat-opponent',
      ].join(' ')}
      aria-label={player.name}
      data-player-seat={player.id}
      data-table-position={position}
      data-bot-thinking={shouldShowThinking ? 'true' : undefined}
      data-drop-target={discardDropEnabled ? 'discard' : undefined}
    >
      {usesOpponentLayout ? (
        <div
          className={[
            'okey-bot-seat-layout',
            isSideSeat ? 'okey-bot-seat-side' : 'okey-bot-seat-horizontal',
            'okey-bot-seat-' + position,
          ].join(' ')}
        >
          <div className="okey-bot-discard">{discard}</div>
          <OpponentRack count={player.hand.length} compact={!isHorizontal} />
          <div className={`okey-bot-info${isHumanSeat && publicShopSelection ? ' okey-human-opponent-info' : ''}`}>{info}</div>
        </div>
      ) : (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">{info}</div>
          {discard}
        </div>
      )}
    </section>
  );
}

function OpponentRack({ count, compact }: Readonly<{ count: number; compact: boolean }>) {
  const visibleBacks = Math.min(count, compact ? 5 : 6);

  return (
    <div
      className={[
        'okey-opponent-rack okey-wood relative shrink-0 border border-[#3e2112]/35 p-2',
        compact ? 'min-h-36 w-16' : 'w-40 sm:w-52',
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
