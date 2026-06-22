import { de } from '@/i18n/de';
import { formatBotDebugTile, type BotDebugLogEntry } from '@/lib/bot-debug';
import type { Player, Tile } from '@/types/game';

type BotDebugOverlayProps = Readonly<{
  players: readonly Player[];
  entries: readonly BotDebugLogEntry[];
}>;

const tileColorClasses = {
  red: 'border-red-300 bg-red-50 text-red-800',
  blue: 'border-blue-300 bg-blue-50 text-blue-800',
  black: 'border-slate-500 bg-slate-100 text-slate-900',
  yellow: 'border-yellow-300 bg-yellow-50 text-yellow-900',
} as const;

export function BotDebugOverlay({ players, entries }: BotDebugOverlayProps) {
  return (
    <aside
      aria-label={de.game.botDebug.title}
      className="fixed bottom-3 right-3 z-50 max-h-[70vh] w-[min(30rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-amber-300 bg-[#fffdf6]/95 p-3 font-mono text-xs text-slate-900 shadow-2xl backdrop-blur"
      data-testid="bot-debug-overlay"
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-black text-slate-950">{de.game.botDebug.title}</h2>
        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-black uppercase text-amber-950">
          {de.game.botDebug.developmentOnly}
        </span>
      </div>

      <section>
        <h3 className="mb-1 font-black">{de.game.botDebug.hands}</h3>
        <div className="space-y-2">
          {players.map((player) => (
            <div key={player.id}>
              <div className="mb-1 flex gap-2 text-[11px] font-bold">
                <span>{player.name}</span>
                <span className="text-slate-500">{player.isBot ? player.botDifficulty : de.game.botDebug.human}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {player.hand.map((tile) => <DebugTile key={tile.id} tile={tile} />)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 border-t border-amber-200 pt-3">
        <h3 className="mb-1 font-black">{de.game.botDebug.turnLog}</h3>
        {entries.length === 0 ? <p className="text-slate-500">{de.game.botDebug.noTurns}</p> : null}
        <ol className="space-y-2">
          {[...entries].reverse().map((entry) => <BotDebugLogItem key={entry.key} entry={entry} />)}
        </ol>
      </section>
    </aside>
  );
}

function DebugTile({ tile }: Readonly<{ tile: Tile }>) {
  const colorClass = tile.kind === 'number' ? tileColorClasses[tile.color] : 'border-violet-300 bg-violet-50 text-violet-900';

  return (
    <span className={'rounded border px-1 py-0.5 font-black ' + colorClass} title={tile.id}>
      {formatBotDebugTile(tile)}
    </span>
  );
}

function BotDebugLogItem({ entry }: Readonly<{ entry: BotDebugLogEntry }>) {
  return (
    <li className="rounded border border-slate-200 bg-white p-2 leading-5">
      <div className="font-black">
        {entry.playerName} · {entry.difficulty}
      </div>
      <div>{de.game.botDebug.visibleDiscard}: {formatBotDebugTile(entry.visibleDiscard)}</div>
      <div>{de.game.botDebug.draw}: {formatDrawSource(entry.drawSource)} · {entry.drawReason ?? '—'}</div>
      <div>{de.game.botDebug.improvement}: {entry.improvementAfterDiscard ?? '—'}</div>
      <div>{de.game.botDebug.bestDiscard}: {entry.bestDiscardTileId ?? '—'}</div>
      <div>{de.game.botDebug.directReturn}: {formatBoolean(entry.wouldDiscardTakenTile)}</div>
      <div>{de.game.botDebug.discarded}: {entry.discardedTileId ?? '—'}</div>
      <div>{de.game.botDebug.winCheck}: {entry.winCheckPerformed ? de.game.botDebug.checked : de.game.botDebug.notChecked}</div>
      <div>{de.game.botDebug.winDeclared}: {formatBoolean(entry.declaresWin)}</div>
    </li>
  );
}

function formatDrawSource(source: BotDebugLogEntry['drawSource']): string {
  if (source === 'drawPile') {
    return de.game.botDebug.drawPile;
  }

  if (source === 'previousDiscard') {
    return de.game.botDebug.previousDiscard;
  }

  return '—';
}

function formatBoolean(value: boolean | null): string {
  if (value === null) {
    return '—';
  }

  return value ? de.game.botDebug.yes : de.game.botDebug.no;
}
