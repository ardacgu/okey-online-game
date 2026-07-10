'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import type { FinishReason, GameResult, Player } from '@/types/game';
import { de } from '@/i18n/de';
import { getTileLabel } from '@/lib/tile-format';
import { TileView } from './TileView';
import { WinningArrangementView } from './WinningArrangementView';

type WinDialogProps = Readonly<{
  result: GameResult | null;
  players: readonly Player[];
  finishReason?: FinishReason;
  rewardCoins?: number | null;
  onClose: () => void;
  onNewGame: () => void;
  newGameLabel?: string;
  closeLabel?: string;
  closeHref?: string;
}>;

export function WinDialog({
  result,
  players,
  finishReason = result ? 'declaredWin' : null,
  rewardCoins = null,
  onClose,
  onNewGame,
  newGameLabel = de.common.newGame,
  closeLabel = de.game.close,
  closeHref,
}: WinDialogProps) {
  const winnerName = result ? players.find((player) => player.id === result.winnerId)?.name ?? result.winnerId : null;
  const isDraw = !result && finishReason === 'drawPileEmpty';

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
            <p className="okey-eyebrow">{isDraw ? de.game.drawDialogTitle : de.game.winDialogTitle}</p>
            <h2 id="win-dialog-title" className="mt-1 text-4xl font-black tracking-tight">
              {isDraw ? de.game.drawDialogTitle : winnerName}
            </h2>
            {result && winnerName ? (
              <>
                <p className="mt-2 text-sm font-semibold text-[#72573d]">
                  {de.game.winner}: {winnerName} · {de.game.standardWin}
                </p>
                {typeof rewardCoins === 'number' && rewardCoins > 0 ? (
                  <p className="mt-3 inline-flex rounded-full bg-[#f7c948]/25 px-3 py-1 text-sm font-black text-[#7a4b12]">
                    {de.shop.winReward(rewardCoins)}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-2 text-sm font-semibold text-[#72573d]">{de.game.drawDialogText}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {closeHref ? (
              <Link className="okey-button-secondary inline-flex items-center justify-center px-4 py-2 text-sm" href={closeHref}>
                {closeLabel}
              </Link>
            ) : (
              <button
                type="button"
                className="okey-button-secondary px-4 py-2 text-sm"
                onClick={onClose}
              >
                {closeLabel}
              </button>
            )}
            <button
              type="button"
              className="okey-button px-4 py-2 text-sm"
              onClick={onNewGame}
            >
              {newGameLabel}
            </button>
          </div>
        </div>

        {result ? (
          <>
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
          </>
        ) : (
          <div className="mt-5 rounded-[1.25rem] border border-[#7a4b25]/12 bg-[#fffaf0] p-4 text-sm font-semibold text-[#3b2415] shadow-inner">
            {de.game.drawPileEmpty}
          </div>
        )}
      </section>
    </div>
  );
}
