import type { CSSProperties } from 'react';
import type { Player, Tile } from '@/types/game';
import { getOkeyLabel } from '@/lib/tile-format';
import { de } from '@/i18n/de';
import { getRelativeTablePositions } from '@/game-engine';
import type { GameTableProps } from './GameTable';
import { DrawPile } from './DrawPile';
import { TileView } from './TileView';
import { OnlineAvatarBadge } from '@/components/auth/OnlineAvatarBadge';

export function MobileGameTable({
  state,
  humanPlayer,
  sortedHumanTiles,
  selectedTileId,
  humanRack,
  botThinkingPlayerId = null,
  botThinkingDurationMs = 1000,
  botThinkingProcessing = false,
  humanTimerPlayerId = null,
  humanTimerDurationMs = 15000,
  humanTimerRemainingMs = 15000,
  canDraw,
  canTakeDiscard,
  canDropRackTile,
  previousPlayerId,
  onDraw,
  onTakeDiscard,
  onStartDrawDrag,
  onStartDiscardDrag,
  activeDropTarget = { type: 'none' },
  playerShopSelections = {},
}: GameTableProps) {
  const { left: leftPlayer, top: topPlayer, right: rightPlayer } = getRelativeTablePositions(state.players, humanPlayer.id);
  const selectedTile = selectedTileId ? sortedHumanTiles.find((tile) => tile.id === selectedTileId) : null;

  return (
    <section className="okey-mobile-game-table" aria-label="Mobiler Okey-Spieltisch" data-table-design={playerShopSelections[humanPlayer.id]?.activeTable}>
      <div className="okey-mobile-table-top-seat">
        <MobileSeatBadge
          player={topPlayer}
          discardPile={state.discardPiles[topPlayer.id] ?? []}
          active={state.activePlayerId === topPlayer.id}
          thinking={botThinkingPlayerId === topPlayer.id}
          thinkingDurationMs={botThinkingDurationMs}
          thinkingProcessing={botThinkingProcessing && botThinkingPlayerId === topPlayer.id}
          humanTimer={humanTimerPlayerId === topPlayer.id}
          humanTimerDurationMs={humanTimerDurationMs}
          humanTimerRemainingMs={humanTimerRemainingMs}
          position="top"
          discardInteractive={canTakeDiscard && topPlayer.id === previousPlayerId}
          onTakeDiscard={onTakeDiscard}
          onStartDiscardDrag={onStartDiscardDrag}
          publicShopSelection={playerShopSelections[topPlayer.id]}
        />
      </div>

      <div className="okey-mobile-table-left-seat">
        <MobileSeatBadge
          player={leftPlayer}
          discardPile={state.discardPiles[leftPlayer.id] ?? []}
          active={state.activePlayerId === leftPlayer.id}
          thinking={botThinkingPlayerId === leftPlayer.id}
          thinkingDurationMs={botThinkingDurationMs}
          thinkingProcessing={botThinkingProcessing && botThinkingPlayerId === leftPlayer.id}
          humanTimer={humanTimerPlayerId === leftPlayer.id}
          humanTimerDurationMs={humanTimerDurationMs}
          humanTimerRemainingMs={humanTimerRemainingMs}
          position="left"
          discardInteractive={canTakeDiscard && leftPlayer.id === previousPlayerId}
          onTakeDiscard={onTakeDiscard}
          onStartDiscardDrag={onStartDiscardDrag}
          publicShopSelection={playerShopSelections[leftPlayer.id]}
        />
      </div>

      <div className="okey-mobile-table-center">
        <div className="okey-mobile-felt">
          <div className="okey-mobile-center-layout">
            <div className="okey-mobile-draw-station">
              <DrawPile remaining={state.drawPile.length} enabled={canDraw} onDraw={onDraw} onPointerDown={onStartDrawDrag} />
            </div>
            <div className="okey-mobile-indicator-station">
              <span>{de.game.indicatorTile}</span>
              <TileView tile={state.indicatorTile} />
              <strong>{getOkeyLabel(state.okeyTile)}</strong>
            </div>
            <div
              className={['okey-mobile-win-drop', activeDropTarget.type === 'declareWin' ? 'okey-mobile-win-drop-active' : '', selectedTile ? 'okey-mobile-win-drop-ready' : ''].join(' ')}
              data-drop-target="declareWin"
            >
              <span>Gewinn</span>
              <div className="okey-mobile-win-slot" aria-hidden="true"><span /></div>
              <strong>{selectedTile ? 'bereit' : 'frei'}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="okey-mobile-table-right-seat">
        <MobileSeatBadge
          player={rightPlayer}
          discardPile={state.discardPiles[rightPlayer.id] ?? []}
          active={state.activePlayerId === rightPlayer.id}
          thinking={botThinkingPlayerId === rightPlayer.id}
          thinkingDurationMs={botThinkingDurationMs}
          thinkingProcessing={botThinkingProcessing && botThinkingPlayerId === rightPlayer.id}
          humanTimer={humanTimerPlayerId === rightPlayer.id}
          humanTimerDurationMs={humanTimerDurationMs}
          humanTimerRemainingMs={humanTimerRemainingMs}
          position="right"
          discardInteractive={canTakeDiscard && rightPlayer.id === previousPlayerId}
          onTakeDiscard={onTakeDiscard}
          onStartDiscardDrag={onStartDiscardDrag}
          publicShopSelection={playerShopSelections[rightPlayer.id]}
        />
      </div>

      <div className="okey-mobile-table-self-seat">
        <MobileSeatBadge
          player={humanPlayer}
          discardPile={state.discardPiles[humanPlayer.id] ?? []}
          active={state.activePlayerId === humanPlayer.id}
          humanTimer={humanTimerPlayerId === humanPlayer.id}
          humanTimerDurationMs={humanTimerDurationMs}
          humanTimerRemainingMs={humanTimerRemainingMs}
          position="bottom"
          self
          discardInteractive={canTakeDiscard && humanPlayer.id === previousPlayerId}
          discardDropEnabled={canDropRackTile}
          discardDropTarget={activeDropTarget.type === 'discard'}
          onTakeDiscard={onTakeDiscard}
          onStartDiscardDrag={onStartDiscardDrag}
          publicShopSelection={playerShopSelections[humanPlayer.id]}
        />
      </div>

      <div className="okey-mobile-table-rack">{humanRack}</div>
    </section>
  );
}

type MobileSeatBadgeProps = Readonly<{
  player: Player;
  discardPile: readonly Tile[];
  active: boolean;
  thinking?: boolean;
  thinkingDurationMs?: number;
  thinkingProcessing?: boolean;
  humanTimer?: boolean;
  humanTimerDurationMs?: number;
  humanTimerRemainingMs?: number;
  position: 'top' | 'left' | 'right' | 'bottom';
  self?: boolean;
  discardInteractive?: boolean;
  discardDropEnabled?: boolean;
  discardDropTarget?: boolean;
  onTakeDiscard: () => void;
  onStartDiscardDrag: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
  publicShopSelection?: import('@/online/domain/types').PublicShopSelectionView | null;
}>;

function MobileSeatBadge({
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
  self = false,
  discardInteractive = false,
  discardDropEnabled = false,
  discardDropTarget = false,
  onTakeDiscard,
  onStartDiscardDrag,
  publicShopSelection = null,
}: MobileSeatBadgeProps) {
  const humanTimerProgress = Math.max(0, Math.min(1, humanTimerRemainingMs / humanTimerDurationMs));

  return (
    <section
      className={[
        'okey-mobile-seat-badge',
        'okey-mobile-seat-' + position,
        position === 'top' || position === 'right' ? 'okey-mobile-seat-details-swapped' : '',
        active ? 'okey-mobile-seat-active' : '',
        self ? 'okey-mobile-seat-self' : '',
        discardDropTarget ? 'okey-mobile-seat-drop-target' : '',
      ].join(' ')}
      aria-label={player.name}
      data-player-seat={player.id}
      data-table-position={position}
      data-bot-thinking={thinking ? 'true' : undefined}
      data-drop-target={discardDropEnabled ? 'discard' : undefined}
    >
      <div className="okey-mobile-seat-label">
        {!player.isBot && publicShopSelection ? (
          <span className="okey-mobile-seat-avatar">
            <OnlineAvatarBadge
              avatarId={publicShopSelection.activeAvatar}
              frameId={publicShopSelection.activeFrame}
            />
          </span>
        ) : null}
        <strong>{self ? 'Du' : player.name}</strong>
        <span>{player.hand.length}</span>
        {active ? <em>{de.game.active}</em> : null}
      </div>
      <MobileDiscard
        tiles={discardPile}
        interactive={discardInteractive}
        dropEnabled={discardDropEnabled}
        onTakeDiscard={onTakeDiscard}
        onStartDiscardDrag={onStartDiscardDrag}
      />
      {thinking ? (
        <span
          className={['okey-mobile-seat-thinking', thinkingProcessing ? 'okey-mobile-seat-thinking-processing' : ''].join(' ')}
          data-testid="bot-thinking-indicator"
          data-bot-processing={thinkingProcessing ? 'true' : undefined}
          style={{ '--okey-bot-thinking-duration': String(thinkingDurationMs) + 'ms' } as CSSProperties}
        />
      ) : null}
      {humanTimer ? (
        <span
          className="okey-mobile-seat-timer"
          data-testid="human-turn-timer"
          style={{ '--okey-mobile-timer-progress': String(humanTimerProgress) } as CSSProperties}
        />
      ) : null}
    </section>
  );
}

function MobileDiscard({
  tiles,
  interactive,
  dropEnabled,
  onTakeDiscard,
  onStartDiscardDrag,
}: Readonly<{
  tiles: readonly Tile[];
  interactive: boolean;
  dropEnabled: boolean;
  onTakeDiscard: () => void;
  onStartDiscardDrag: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
}>) {
  const tile = tiles.at(-1);

  return (
    <div className="okey-mobile-discard" data-discard-zone={dropEnabled ? 'discard' : undefined}>
      <span>{de.game.discardPile}</span>
      {tile ? interactive ? (
        <button
          type="button"
          data-testid="table-take-discard"
          data-drag-source="previousDiscard"
          data-tile-id={tile.id}
          className="okey-draggable-source touch-none outline-none"
          onClick={onTakeDiscard}
          onPointerDown={(event) => onStartDiscardDrag(event, tile)}
        >
          <TileView tile={tile} />
        </button>
      ) : <TileView tile={tile} /> : <i>--</i>}
    </div>
  );
}
