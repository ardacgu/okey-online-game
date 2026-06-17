import { de } from '@/i18n/de';
import { TileBack } from './TileBack';

type DrawPileProps = Readonly<{
  remaining: number;
  enabled?: boolean;
  onDraw?: () => void;
  onPointerDown?: (event: React.PointerEvent<HTMLButtonElement>) => void;
}>;

export function DrawPile({ remaining, enabled = false, onDraw, onPointerDown }: DrawPileProps) {
  const content = (
    <>
      <span className="text-xs font-semibold uppercase tracking-wide text-white/65">{de.game.drawPile}</span>
      <div className="flex -space-x-6" aria-hidden="true">
        <TileBack />
        <TileBack />
        <TileBack />
      </div>
      <span className="text-2xl font-bold">{remaining}</span>
    </>
  );

  if (onDraw) {
    return (
      <button
        type="button"
        data-testid="table-draw-pile"
        className="flex touch-none flex-col items-center gap-2 rounded-lg border border-white/15 bg-black/15 px-4 py-3 text-white shadow-inner outline-none transition hover:bg-black/25 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-55"
        disabled={!enabled}
        onClick={onDraw}
        onPointerDown={onPointerDown}
      >
        {content}
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-white/15 bg-black/15 px-4 py-3 text-white shadow-inner">
      {content}
    </div>
  );
}
