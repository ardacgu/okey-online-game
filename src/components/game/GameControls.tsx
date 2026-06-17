import { de } from '@/i18n/de';
import type { GamePhase } from '@/types/game';

type GameControlsProps = Readonly<{
  phase: GamePhase;
  isHumanTurn: boolean;
  isOpponentTurn: boolean;
  hasSelectedTile: boolean;
  canTakeDiscard: boolean;
  onDraw: () => void;
  onTakeDiscard: () => void;
  onDiscard: () => void;
  onDeclareWin: () => void;
  onCheckHand: () => void;
  onSortByColor: () => void;
  onSortByNumber: () => void;
  onLoadStandardWinHand: () => void;
  onLoadSevenPairsHand: () => void;
  onDevelopmentTurn: () => void;
  onNewGame: () => void;
}>;

export function GameControls({
  phase,
  isHumanTurn,
  isOpponentTurn,
  hasSelectedTile,
  canTakeDiscard,
  onDraw,
  onTakeDiscard,
  onDiscard,
  onDeclareWin,
  onCheckHand,
  onSortByColor,
  onSortByNumber,
  onLoadStandardWinHand,
  onLoadSevenPairsHand,
  onDevelopmentTurn,
  onNewGame,
}: GameControlsProps) {
  const canDraw = isHumanTurn && phase === 'waitingForDraw';
  const canDiscard = isHumanTurn && phase === 'waitingForDiscard' && hasSelectedTile;

  return (
    <section className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm" aria-label="Spielsteuerung">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        <ControlButton testId="draw-tile" onClick={onDraw} disabled={!canDraw}>
          {de.game.drawTile}
        </ControlButton>
        <ControlButton testId="take-discard" onClick={onTakeDiscard} disabled={!canDraw || !canTakeDiscard}>
          {de.game.takeDiscard}
        </ControlButton>
        <ControlButton testId="discard-selected" onClick={onDiscard} disabled={!canDiscard}>
          {de.game.discardSelected}
        </ControlButton>
        <ControlButton testId="declare-win" onClick={onDeclareWin} disabled={!canDiscard}>
          {de.game.declareWin}
        </ControlButton>
        <ControlButton testId="development-turn" onClick={onDevelopmentTurn} disabled={!isOpponentTurn || phase === 'finished'}>
          {de.game.developmentTurn}
        </ControlButton>
        <ControlButton testId="check-hand" onClick={onCheckHand}>
          {de.game.checkCurrentHand}
        </ControlButton>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <ControlButton testId="sort-color" onClick={onSortByColor}>
          {de.game.sortByColor}
        </ControlButton>
        <ControlButton testId="sort-number" onClick={onSortByNumber}>
          {de.game.sortByNumber}
        </ControlButton>
        <ControlButton testId="new-game" onClick={onNewGame}>
          {de.common.newGame}
        </ControlButton>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ControlButton testId="load-standard-win" onClick={onLoadStandardWinHand}>
          {de.game.loadStandardWinHand}
        </ControlButton>
        <ControlButton testId="load-seven-pairs" onClick={onLoadSevenPairsHand}>
          {de.game.loadSevenPairsHand}
        </ControlButton>
      </div>
    </section>
  );
}

function ControlButton({
  children,
  disabled,
  onClick,
  testId,
}: Readonly<{ children: React.ReactNode; disabled?: boolean; onClick: () => void; testId: string }>) {
  return (
    <button
      type="button"
      data-testid={testId}
      className="min-h-11 rounded-md border border-slate-300 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none transition hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
