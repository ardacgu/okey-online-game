import type { GameState } from '@/types/game';
import { de } from '@/i18n/de';
import { getOkeyLabel, getTileLabel } from '@/lib/tile-format';

type GameStatusProps = Readonly<{
  state: GameState;
  actionHint: string;
}>;

export function GameStatus({ state, actionHint }: GameStatusProps) {
  return (
    <aside className="okey-card okey-status-card grid gap-3 rounded-2xl p-4 lg:grid-cols-[180px_minmax(0,1fr)]">
      <div className="lg:row-span-2">
        <p className="okey-eyebrow">{de.game.localTitle}</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">{de.common.appName}</h1>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
        <StatusItem label={de.game.turn} value={String(state.turnNumber)} />
        <StatusItem label={de.game.phase} value={de.game.phases[state.phase]} />
        <StatusItem label={de.game.indicatorTile} value={getTileLabel(state.indicatorTile)} />
        <StatusItem label={de.game.okeyTile} value={getOkeyLabel(state.okeyTile)} />
      </dl>
      <div className="grid gap-2 md:grid-cols-2 lg:col-start-2">
        <div className="rounded-xl bg-[#2c1c12] p-3 text-sm text-[#fff8ea] shadow-inner">
          <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[#fff8ea]/58">{de.game.lastMove}</div>
          <p className="mt-1 leading-6">{state.lastAction.message}</p>
        </div>
        <div className="rounded-xl border border-[#20b9a7]/20 bg-[#e6fbf5] p-3 text-sm text-[#053c33]">
          <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[#0b6c5d]">{de.game.actionHint}</div>
          <p className="mt-1 leading-6">{actionHint}</p>
        </div>
      </div>
    </aside>
  );
}

function StatusItem({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="rounded-xl border border-[#7a4b25]/15 bg-[#fffaf0] px-3 py-2 shadow-inner">
      <dt className="text-[10px] font-black uppercase tracking-[0.12em] text-[#72573d]">{label}</dt>
      <dd className="mt-1 font-black text-[#23180f]">{value}</dd>
    </div>
  );
}
