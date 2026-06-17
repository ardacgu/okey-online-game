import type { GameState } from '@/types/game';
import { de } from '@/i18n/de';
import { getOkeyLabel, getTileLabel } from '@/lib/tile-format';

type GameStatusProps = Readonly<{
  state: GameState;
  actionHint: string;
}>;

export function GameStatus({ state, actionHint }: GameStatusProps) {
  return (
    <aside className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-950 shadow-sm">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{de.game.localTitle}</p>
        <h1 className="mt-1 text-2xl font-bold">{de.common.appName}</h1>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <StatusItem label={de.game.turn} value={String(state.turnNumber)} />
        <StatusItem label={de.game.phase} value={de.game.phases[state.phase]} />
        <StatusItem label={de.game.indicatorTile} value={getTileLabel(state.indicatorTile)} />
        <StatusItem label={de.game.okeyTile} value={getOkeyLabel(state.okeyTile)} />
      </dl>
      <div className="rounded-lg bg-slate-950 p-3 text-sm text-white">
        <div className="text-xs font-semibold uppercase tracking-wide text-white/60">{de.game.lastMove}</div>
        <p className="mt-1">{state.lastAction.message}</p>
      </div>
      <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{de.game.actionHint}</div>
        <p className="mt-1">{actionHint}</p>
      </div>
    </aside>
  );
}

function StatusItem({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}
