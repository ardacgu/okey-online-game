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
}>;

export function WinDialog({ result, players, onClose, onNewGame }: WinDialogProps) {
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4">
      <section
        className="max-h-[92vh] w-full max-w-5xl overflow-auto rounded-2xl bg-[#f7fbf9] p-5 text-slate-950 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="win-dialog-title"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{de.game.winDialogTitle}</p>
            <h2 id="win-dialog-title" className="mt-1 text-3xl font-black">
              {winnerName}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {de.game.winner}: {winnerName} · {result.winType === 'sevenPairs' ? de.game.sevenPairsWin : de.game.standardWin}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold outline-none focus-visible:ring-4 focus-visible:ring-cyan-300"
              onClick={onClose}
            >
              {de.game.close}
            </button>
            <button
              type="button"
              className="rounded-md bg-slate-950 px-4 py-2 text-sm font-bold text-white outline-none focus-visible:ring-4 focus-visible:ring-cyan-300"
              onClick={onNewGame}
            >
              {de.common.newGame}
            </button>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-sm font-bold">{de.game.finalDiscard}: {getTileLabel(result.finalDiscardTile)}</div>
          <div className="mt-3 flex items-center gap-3">
            <TileView tile={result.finalDiscardTile} />
            {result.finalDiscardWasOkey ? <p className="text-sm font-semibold text-violet-700">{de.game.okeyDiscardBonusHint}</p> : null}
          </div>
        </div>

        <div className="mt-5">
          <WinningArrangementView arrangement={result.arrangement} />
        </div>
      </section>
    </div>
  );
}
