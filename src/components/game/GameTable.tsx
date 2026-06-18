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
    <section className="okey-table-shell grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-4 overflow-hidden p-3 sm:p-5">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[190px_minmax(0,1fr)_190px]">
        <div className="order-2 min-w-0 lg:order-1">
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

        <div className="order-1 grid min-w-0 gap-3 lg:order-2">
          <PlayerSeat
            player={topPlayer}
            discardPile={state.discardPiles[topPlayer.id] ?? []}
            active={state.activePlayerId === topPlayer.id}
            position="top"
            discardInteractive={canTakeDiscard && topPlayer.id === previousPlayerId}
            onTakeDiscard={onTakeDiscard}
            onStartDiscardDrag={onStartDiscardDrag}
          />
          <div className="okey-felt relative min-h-[320px] overflow-hidden rounded-[1.5rem] p-4 sm:min-h-[390px] sm:p-5">
            <div className="pointer-events-none absolute inset-4 rounded-[2rem] border-[14px] border-[#b8753c]/85 shadow-[inset_0_0_0_2px_rgba(74,42,25,0.35),0_12px_30px_rgba(0,0,0,0.2)] sm:inset-5 sm:border-[18px]" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-12 rounded-[2rem] border border-[#fff8ea]/12" aria-hidden="true" />
            <div className="relative z-10 grid min-h-[290px] place-items-center gap-4 sm:min-h-[345px] sm:grid-cols-[minmax(0,0.9fr)_auto_minmax(0,0.9fr)]">
              <div className="justify-self-center">
                <DrawPile remaining={state.drawPile.length} enabled={canDraw} onDraw={onDraw} onPointerDown={onStartDrawDrag} />
              </div>
              <div className="okey-panel flex min-w-40 flex-col items-center gap-3 rounded-[1.35rem] px-6 py-5 text-center">
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/60">{de.game.indicatorTile}</span>
                <TileView tile={state.indicatorTile} />
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/60">{de.game.okeyTile}</span>
                <strong className="rounded-full bg-[#fff8ea]/12 px-3 py-1 text-sm text-[#fff8ea]">{getOkeyLabel(state.okeyTile)}</strong>
              </div>
              <div className="okey-panel w-full max-w-52 justify-self-center rounded-[1.25rem] p-3 text-center text-sm">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#fff8ea]/60">{de.game.selectedTile}</div>
                <div className="mt-1 min-h-5 truncate font-bold text-[#fff8ea]">{selectedTileId ? sortedHumanTiles.find((tile) => tile.id === selectedTileId)?.id : de.game.noSelectedTile}</div>
                <div className="mt-3 grid gap-2">
                  <button
                    type="button"
                    data-testid="table-discard-selected"
                    data-drop-target="discard"
                    className={[
                      'okey-button px-3 py-2 text-xs disabled:cursor-not-allowed',
                      activeDropTarget.type === 'discard' ? 'ring-4 ring-[#f6c66b]' : '',
                    ].join(' ')}
                    disabled={!canDiscard}
                    onClick={onDiscardSelected}
                  >
                    {de.game.discardShort}
                  </button>
                  <button
                    type="button"
                    data-testid="table-declare-win"
                    data-drop-target="declareWin"
                    className={[
                      'okey-button-secondary px-3 py-2 text-xs disabled:cursor-not-allowed',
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

        <div className="order-3 min-w-0">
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
      </div>

      <div className="min-w-0">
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
        <div className="mt-3">{humanRack}</div>
      </div>
    </section>
  );
}
