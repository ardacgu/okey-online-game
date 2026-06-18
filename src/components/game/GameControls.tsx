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
  onDevelopmentTurn,
  onNewGame,
}: GameControlsProps) {
  const canDraw = isHumanTurn && phase === 'waitingForDraw';
  const canDiscard = isHumanTurn && phase === 'waitingForDiscard' && hasSelectedTile;

  return (
    <details className="okey-card okey-controls-card rounded-[1rem] p-2" aria-label="Spielsteuerung">
      <summary className="cursor-pointer select-none text-xs font-black uppercase tracking-[0.12em] text-[#72573d]">
        Fallback-Aktionen
      </summary>
      <div className="mt-2 grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="okey-eyebrow">Aktionen</p>
          <p className="text-xs font-semibold text-[#72573d]">Aktuelle Phase: {de.game.phases[phase]}</p>
        </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4 xl:grid-cols-8">
          <ControlButton testId="draw-tile" onClick={onDraw} disabled={!canDraw} active={canDraw}>
            {de.game.drawTile}
          </ControlButton>
          <ControlButton testId="take-discard" onClick={onTakeDiscard} disabled={!canDraw || !canTakeDiscard} active={canDraw && canTakeDiscard}>
            {de.game.takeDiscard}
          </ControlButton>
          <ControlButton testId="discard-selected" onClick={onDiscard} disabled={!canDiscard} active={canDiscard}>
            {de.game.discardSelected}
          </ControlButton>
          <ControlButton testId="declare-win" onClick={onDeclareWin} disabled={!canDiscard} active={canDiscard}>
            {de.game.declareWin}
          </ControlButton>
          <ControlButton testId="check-hand" onClick={onCheckHand}>
            {de.game.checkCurrentHand}
          </ControlButton>
          <ControlButton testId="new-game" onClick={onNewGame}>
            {de.common.newGame}
          </ControlButton>
          <ControlButton testId="sort-color" onClick={onSortByColor}>
            {de.game.sortByColor}
          </ControlButton>
          <ControlButton testId="sort-number" onClick={onSortByNumber}>
            {de.game.sortByNumber}
          </ControlButton>
        </div>
        <details className="rounded-xl border border-[#7a4b25]/12 bg-[#4a2a19]/5 px-2.5 py-2">
          <summary className="cursor-pointer text-[10px] font-black uppercase tracking-[0.12em] text-[#72573d]">Lokale Testwerkzeuge</summary>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <ControlButton testId="development-turn" onClick={onDevelopmentTurn} disabled={!isOpponentTurn || phase === 'finished'} muted>
              {de.game.developmentTurn}
            </ControlButton>
            <ControlButton testId="load-standard-win" onClick={onLoadStandardWinHand} muted>
              {de.game.loadStandardWinHand}
            </ControlButton>
          </div>
        </details>
      </div>
    </details>
  );
}

function ControlButton({
  children,
  disabled,
  active = false,
  muted = false,
  onClick,
  testId,
}: Readonly<{ children: React.ReactNode; disabled?: boolean; active?: boolean; muted?: boolean; onClick: () => void; testId: string }>) {
  return (
    <button
      type="button"
      data-testid={testId}
        className={[
        active ? 'okey-button' : muted ? 'okey-button-ghost' : 'okey-button-secondary',
        'min-h-9 px-2.5 py-1.5 text-center text-[11px] leading-tight sm:text-xs',
      ].join(' ')}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
