import { de } from '@/i18n/de';
import { TileBack } from './TileBack';

type DrawPileProps = Readonly<{
  remaining: number;
}>;

export function DrawPile({ remaining }: DrawPileProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-white/15 bg-black/15 px-4 py-3 text-white shadow-inner">
      <span className="text-xs font-semibold uppercase tracking-wide text-white/65">{de.game.drawPile}</span>
      <div className="flex -space-x-6" aria-hidden="true">
        <TileBack />
        <TileBack />
        <TileBack />
      </div>
      <span className="text-2xl font-bold">{remaining}</span>
    </div>
  );
}
