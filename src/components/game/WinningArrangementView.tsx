import type { WinningArrangement } from '@/types/game';
import { de } from '@/i18n/de';
import { MeldView } from './MeldView';

type WinningArrangementViewProps = Readonly<{
  arrangement: WinningArrangement;
}>;

export function WinningArrangementView({ arrangement }: WinningArrangementViewProps) {
  return (
    <div className="grid gap-3">
      <h3 className="text-base font-black text-[#23180f]">{de.game.standardWin}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {arrangement.melds.map((meld) => (
          <MeldView key={meld.tiles.map((tile) => tile.id).join('|')} meld={meld} />
        ))}
      </div>
    </div>
  );
}
