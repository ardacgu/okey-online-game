import type { GameState, Player, Tile } from '@/types/game';
import type { TableDropTarget } from '@/lib/table-interaction';
import { DrawPile } from './DrawPile';
import { PlayerSeat } from './PlayerSeat';
import { TileView } from './TileView';
import { getOkeyLabel } from '@/lib/tile-format';
import { de } from '@/i18n/de';
import { getRelativeTablePositions } from '@/game-engine';
import { MobileGameTable } from './MobileGameTable';
import type { PublicShopSelectionView } from '@/online/domain/types';

export type GameTableProps = Readonly<{
  state: GameState;
  humanPlayer: Player;
  sortedHumanTiles: readonly Tile[];
  selectedTileId: string | null;
  humanRack: React.ReactNode;
  botThinkingPlayerId?: string | null;
  botThinkingDurationMs?: number;
  botThinkingProcessing?: boolean;
  humanTimerPlayerId?: string | null;
  humanTimerDurationMs?: number;
  humanTimerRemainingMs?: number;
  canDraw: boolean;
  canTakeDiscard: boolean;
  canDropRackTile: boolean;
  stableDiscardSize?: boolean;
  previousPlayerId: string;
  onDraw: () => void;
  onTakeDiscard: () => void;
  onStartDrawDrag: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onStartDiscardDrag: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
  activeDropTarget: TableDropTarget;
  mobileLandscapeMode?: boolean;
  localLeftOpponentDiscardAlignment?: boolean;
  playerShopSelections?: Readonly<Record<string, PublicShopSelectionView | null>>;
}>;

export function GameTable({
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
  stableDiscardSize = false,
  previousPlayerId,
  onDraw,
  onTakeDiscard,
  onStartDrawDrag,
  onStartDiscardDrag,
  activeDropTarget = { type: 'none' },
  mobileLandscapeMode = false,
  localLeftOpponentDiscardAlignment = false,
  playerShopSelections = {},
}: GameTableProps) {
  if (mobileLandscapeMode) {
    return (
      <MobileGameTable
        state={state}
        humanPlayer={humanPlayer}
        sortedHumanTiles={sortedHumanTiles}
        selectedTileId={selectedTileId}
        humanRack={humanRack}
        botThinkingPlayerId={botThinkingPlayerId}
        botThinkingDurationMs={botThinkingDurationMs}
        botThinkingProcessing={botThinkingProcessing}
        humanTimerPlayerId={humanTimerPlayerId}
        humanTimerDurationMs={humanTimerDurationMs}
        humanTimerRemainingMs={humanTimerRemainingMs}
        canDraw={canDraw}
        canTakeDiscard={canTakeDiscard}
        canDropRackTile={canDropRackTile}
        stableDiscardSize={stableDiscardSize}
        previousPlayerId={previousPlayerId}
        onDraw={onDraw}
        onTakeDiscard={onTakeDiscard}
        onStartDrawDrag={onStartDrawDrag}
        onStartDiscardDrag={onStartDiscardDrag}
        activeDropTarget={activeDropTarget}
        playerShopSelections={playerShopSelections}
      />
    );
  }

  const { left: leftPlayer, top: topPlayer, right: rightPlayer } = getRelativeTablePositions(state.players, humanPlayer.id);

  return (
    <section
      className={[
        'okey-table-shell w-full min-w-0 max-w-full overflow-hidden p-3 sm:p-5',
        localLeftOpponentDiscardAlignment ? 'okey-local-left-opponent-discard-alignment' : '',
      ].join(' ')}
      data-table-design={playerShopSelections[humanPlayer.id]?.activeTable}
    >
      <div className="okey-table-grid">
        <div className="okey-table-area-top">
          <PlayerSeat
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
            opponentLayout
            stableDiscardSize={stableDiscardSize}
            discardInteractive={canTakeDiscard && topPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
            publicShopSelection={playerShopSelections[topPlayer.id]}
          />
        </div>

        <div className="okey-table-area-left">
          <PlayerSeat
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
            opponentLayout
            stableDiscardSize={stableDiscardSize}
            discardInteractive={canTakeDiscard && leftPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
            publicShopSelection={playerShopSelections[leftPlayer.id]}
          />
        </div>

        <div className="okey-table-area-center">
          <div className="okey-felt okey-center-felt relative overflow-hidden rounded-[2rem] p-4 sm:p-6">
            <div className="okey-felt-rail" aria-hidden="true" />
            <div className="okey-felt-inner" aria-hidden="true" />
            <div className="okey-center-layout">
              <div className="okey-draw-station">
                <DrawPile remaining={state.drawPile.length} enabled={canDraw} onDraw={onDraw} onPointerDown={onStartDrawDrag} />
              </div>
              <div className="okey-indicator-station">
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/62">{de.game.indicatorTile}</span>
                <TileView tile={state.indicatorTile} />
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/62">{de.game.okeyTile}</span>
                <strong className="rounded-full bg-[#fff8ea]/12 px-3 py-1 text-sm text-[#fff8ea]">{getOkeyLabel(state.okeyTile)}</strong>
              </div>
              <div
                className={[
                  'okey-win-drop',
                  activeDropTarget.type === 'declareWin' ? 'okey-win-drop-active' : '',
                  selectedTileId ? 'okey-win-drop-ready' : '',
                ].join(' ')}
                data-drop-target="declareWin"
              >
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/62">Gewinnstein</span>
                <div className="okey-win-slot" aria-hidden="true">
                  <span />
                </div>
                <strong className="max-w-36 truncate text-xs text-[#fff8ea]/72">
                  {selectedTileId ? sortedHumanTiles.find((tile) => tile.id === selectedTileId)?.id : 'frei'}
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="okey-table-area-right">
          <PlayerSeat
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
            opponentLayout
            stableDiscardSize={stableDiscardSize}
            discardInteractive={canTakeDiscard && rightPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
            publicShopSelection={playerShopSelections[rightPlayer.id]}
          />
        </div>

        <div className="okey-table-area-bottom">
          <PlayerSeat
            player={humanPlayer}
            discardPile={state.discardPiles[humanPlayer.id] ?? []}
            active={state.activePlayerId === humanPlayer.id}
            thinking={false}
            humanTimer={humanTimerPlayerId === humanPlayer.id}
            humanTimerDurationMs={humanTimerDurationMs}
            humanTimerRemainingMs={humanTimerRemainingMs}
            position="bottom"
            stableDiscardSize={stableDiscardSize}
            discardInteractive={canTakeDiscard && humanPlayer.id === previousPlayerId}
            discardDropEnabled={canDropRackTile}
            discardDropTarget={activeDropTarget.type === 'discard'}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
            publicShopSelection={playerShopSelections[humanPlayer.id]}
          />
        </div>

        <div className="okey-table-area-rack">
          {humanRack}
        </div>
      </div>
    </section>
  );
}
