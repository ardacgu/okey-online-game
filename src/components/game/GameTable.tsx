import type { GameState, Player, Tile } from '@/types/game';
import type { TableDropTarget } from '@/lib/table-interaction';
import { DrawPile } from './DrawPile';
import { PlayerSeat } from './PlayerSeat';
import { TileView } from './TileView';
import { getOkeyLabel } from '@/lib/tile-format';
import { de } from '@/i18n/de';
import { getRelativeTablePositions } from '@/game-engine';

type GameTableProps = Readonly<{
  state: GameState;
  humanPlayer: Player;
  sortedHumanTiles: readonly Tile[];
  selectedTileId: string | null;
  humanRack: React.ReactNode;
  canDraw: boolean;
  canTakeDiscard: boolean;
  canDiscard: boolean;
  canDropRackTile: boolean;
  previousPlayerId: string;
  onDraw: () => void;
  onTakeDiscard: () => void;
  onDiscardSelected: () => void;
  onDeclareWin: () => void;
  onStartDrawDrag: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onStartDiscardDrag: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile) => void;
  activeDropTarget: TableDropTarget;
}>;

export function GameTable({
  state,
  humanPlayer,
  sortedHumanTiles,
  selectedTileId,
  humanRack,
  canDraw,
  canTakeDiscard,
  canDiscard,
  canDropRackTile,
  previousPlayerId,
  onDraw,
  onTakeDiscard,
  onDiscardSelected,
  onDeclareWin,
  onStartDrawDrag,
  onStartDiscardDrag,
  activeDropTarget = { type: 'none' },
}: GameTableProps) {
  const { left: leftPlayer, top: topPlayer, right: rightPlayer } = getRelativeTablePositions(state.players, humanPlayer.id);

  return (
    <section className="okey-table-shell w-full min-w-0 max-w-full overflow-hidden p-3 sm:p-5">
      <div className="okey-table-grid">
        <div className="okey-table-area-top">
          <PlayerSeat
            player={topPlayer}
            discardPile={state.discardPiles[topPlayer.id] ?? []}
            active={state.activePlayerId === topPlayer.id}
            position="top"
            discardInteractive={canTakeDiscard && topPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
          />
        </div>

        <div className="okey-table-area-left">
          <PlayerSeat
            player={leftPlayer}
            discardPile={state.discardPiles[leftPlayer.id] ?? []}
            active={state.activePlayerId === leftPlayer.id}
            position="left"
            discardInteractive={canTakeDiscard && leftPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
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
              <div className="okey-table-bank" data-drop-target="declareWin">
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/62">{de.game.selectedTile}</span>
                <strong className="mt-1 min-h-5 max-w-40 truncate text-sm text-[#fff8ea]">
                  {selectedTileId ? sortedHumanTiles.find((tile) => tile.id === selectedTileId)?.id : de.game.noSelectedTile}
                </strong>
                <div className="mt-3 grid w-full gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-testid="table-discard-selected"
                    className="okey-button-secondary px-3 py-2 text-xs disabled:cursor-not-allowed"
                    disabled={!canDiscard}
                    onClick={onDiscardSelected}
                  >
                    {de.game.discardShort}
                  </button>
                  <button
                    type="button"
                    data-testid="table-declare-win"
                    className={[
                      'okey-button px-3 py-2 text-xs disabled:cursor-not-allowed',
                      activeDropTarget.type === 'declareWin' ? 'ring-4 ring-[#20b9a7]/70' : '',
                    ].join(' ')}
                    disabled={!canDiscard}
                    onClick={onDeclareWin}
                  >
                    {de.game.declareWinShort}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="okey-table-area-right">
          <PlayerSeat
            player={rightPlayer}
            discardPile={state.discardPiles[rightPlayer.id] ?? []}
            active={state.activePlayerId === rightPlayer.id}
            position="right"
            discardInteractive={canTakeDiscard && rightPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
          />
        </div>

        <div className="okey-table-area-bottom">
          <PlayerSeat
            player={humanPlayer}
            discardPile={state.discardPiles[humanPlayer.id] ?? []}
            active={state.activePlayerId === humanPlayer.id}
            position="bottom"
            discardInteractive={canTakeDiscard && humanPlayer.id === previousPlayerId}
            discardDropEnabled={canDropRackTile}
            discardDropTarget={activeDropTarget.type === 'discard'}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
          />
        </div>

        <div className="okey-table-area-rack">
          {humanRack}
        </div>
      </div>
    </section>
  );
}
