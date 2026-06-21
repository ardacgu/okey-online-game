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
      <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[#fff8ea]/68">{de.game.drawPile}</span>
      <div className="flex -space-x-6" aria-hidden="true">
        <TileBack />
        <TileBack />
        <TileBack />
      </div>
      <span className="rounded-full bg-[#fff8ea]/12 px-3 py-1 text-2xl font-black leading-none text-[#fff8ea]">{remaining}</span>
    </>
  );

  if (onDraw) {
    return (
      <button
        type="button"
        data-testid="table-draw-pile"
        className="okey-draw-pile okey-draggable-source flex touch-none flex-col items-center gap-2 rounded-[1rem] px-4 py-3 outline-none transition hover:brightness-110 focus-visible:ring-4 focus-visible:ring-[#20b9a7]/35 disabled:cursor-not-allowed disabled:opacity-55"
        disabled={!enabled}
        onClick={onDraw}
        onPointerDown={onPointerDown}
      >
        {content}
      </button>
    );
  }

  return (
    <div className="okey-draw-pile flex flex-col items-center gap-2 rounded-[1rem] px-4 py-3">
      {content}
    </div>
  );
}
