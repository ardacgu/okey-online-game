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
    <section className="grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-4 overflow-hidden rounded-2xl bg-[#123f32] p-3 shadow-2xl shadow-emerald-950/20 sm:p-5">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[150px_minmax(0,1fr)_150px]">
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
          <div className="relative min-h-[300px] overflow-hidden rounded-[24px] border border-white/15 bg-[#0f6a49] p-4 shadow-inner sm:min-h-[360px]">
            <div className="absolute inset-6 rounded-[36px] border-[18px] border-[#b98746]" aria-hidden="true" />
            <div className="relative z-10 grid min-h-[270px] place-items-center gap-4 sm:min-h-[330px] sm:grid-cols-[1fr_auto_1fr]">
              <div className="justify-self-center">
                <DrawPile remaining={state.drawPile.length} enabled={canDraw} onDraw={onDraw} onPointerDown={onStartDrawDrag} />
              </div>
              <div className="flex flex-col items-center gap-3 rounded-full border border-white/20 bg-black/15 px-8 py-7 text-center text-white">
                <span className="text-xs font-semibold uppercase tracking-wide text-white/60">{de.game.indicatorTile}</span>
                <TileView tile={state.indicatorTile} />
                <span className="text-xs font-semibold uppercase tracking-wide text-white/60">{de.game.okeyTile}</span>
                <strong>{getOkeyLabel(state.okeyTile)}</strong>
              </div>
              <div className="justify-self-center text-center text-sm text-white/70">
                <div className="font-semibold text-white">{de.game.selectedTile}</div>
                <div className="mt-2">{selectedTileId ? sortedHumanTiles.find((tile) => tile.id === selectedTileId)?.id : de.game.noSelectedTile}</div>
                <div className="mt-3 grid gap-2">
                  <button
                    type="button"
                    data-testid="table-discard-selected"
                    data-drop-target="discard"
                    className={[
                      'rounded-md bg-white px-3 py-2 text-xs font-bold text-emerald-950 outline-none transition hover:bg-emerald-50 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-50',
                      activeDropTarget.type === 'discard' ? 'ring-4 ring-amber-200' : '',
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
                      'rounded-md border border-white/30 px-3 py-2 text-xs font-bold text-white outline-none transition hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-50',
                      activeDropTarget.type === 'declareWin' ? 'ring-4 ring-cyan-200' : '',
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
