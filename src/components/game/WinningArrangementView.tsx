import type { WinningArrangement } from '@/types/game';
import { de } from '@/i18n/de';
import { MeldView } from './MeldView';

type WinningArrangementViewProps = Readonly<{
  arrangement: WinningArrangement;
}>;

export function WinningArrangementView({ arrangement }: WinningArrangementViewProps) {
  if (arrangement.type === 'sevenPairs') {
    return (
      <div className="grid gap-3">
        <h3 className="text-base font-bold text-slate-950">{de.game.sevenPairsWin}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {arrangement.pairs.map((pair) => (
            <MeldView key={pair.tiles.map((tile) => tile.id).join('|')} pair={pair} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <h3 className="text-base font-bold text-slate-950">{de.game.standardWin}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {arrangement.melds.map((meld) => (
          <MeldView key={meld.tiles.map((tile) => tile.id).join('|')} meld={meld} />
        ))}
      </div>
    </div>
  );
}
