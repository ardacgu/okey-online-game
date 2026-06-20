'use client';

import { useEffect } from 'react';
import type { GameResult, Player } from '@/types/game';
import { de } from '@/i18n/de';
import { getTileLabel } from '@/lib/tile-format';
import { TileView } from './TileView';
import { WinningArrangementView } from './WinningArrangementView';

type WinDialogProps = Readonly<{
  result: GameResult;
  players: readonly Player[];
  onClose: () => void;
  onNewGame: () => void;
  newGameLabel?: string;
}>;

export function WinDialog({ result, players, onClose, onNewGame, newGameLabel = de.common.newGame }: WinDialogProps) {
  const winnerName = players.find((player) => player.id === result.winnerId)?.name ?? result.winnerId;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#1d120c]/78 p-4">
      <section
        className="okey-card max-h-[92vh] w-full max-w-5xl overflow-auto rounded-[1.5rem] p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="win-dialog-title"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="okey-eyebrow">{de.game.winDialogTitle}</p>
            <h2 id="win-dialog-title" className="mt-1 text-4xl font-black tracking-tight">
              {winnerName}
            </h2>
            <p className="mt-2 text-sm font-semibold text-[#72573d]">
              {de.game.winner}: {winnerName} · {de.game.standardWin}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="okey-button-secondary px-4 py-2 text-sm"
              onClick={onClose}
            >
              {de.game.close}
            </button>
            <button
              type="button"
              className="okey-button px-4 py-2 text-sm"
              onClick={onNewGame}
            >
              {newGameLabel}
            </button>
          </div>
        </div>

        <div className="mt-5 rounded-[1.25rem] border border-[#7a4b25]/12 bg-[#fffaf0] p-4 shadow-inner">
          <div className="text-sm font-black text-[#3b2415]">{de.game.finalDiscard}: {getTileLabel(result.finalDiscardTile)}</div>
          <div className="mt-3 flex items-center gap-3">
            <TileView tile={result.finalDiscardTile} />
            {result.finalDiscardWasOkey ? <p className="text-sm font-semibold text-violet-700">{de.game.okeyDiscardNormalWinHint}</p> : null}
          </div>
        </div>

        <div className="mt-5">
          <WinningArrangementView arrangement={result.arrangement} />
        </div>
      </section>
    </div>
  );
}
