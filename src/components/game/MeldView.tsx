import type { Meld, PairMeld } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';

type MeldViewProps = Readonly<{
  meld?: Meld;
  pair?: PairMeld;
}>;

export function MeldView({ meld, pair }: MeldViewProps) {
  const title = pair ? de.game.pair : meld?.type === 'group' ? de.game.meldGroup : de.game.meldRun;
  const resolvedTiles = pair?.resolvedTiles ?? meld?.resolvedTiles ?? [];
  const assignments = pair?.jokerAssignments ?? meld?.jokerAssignments ?? [];

  return (
    <section className="rounded-2xl border border-[#7a4b25]/12 bg-[#fffaf0] p-3 shadow-sm">
      <h3 className="text-sm font-black text-[#3b2415]">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {resolvedTiles.map((resolved) => (
          <div key={resolved.tile.id} className="grid gap-1">
            <TileView tile={resolved.tile} />
            {resolved.isOkeyAssignment ? (
              <span className="text-[11px] font-semibold text-violet-700">
                {de.game.jokerRepresents}: {resolved.color} {resolved.number}
              </span>
            ) : null}
          </div>
        ))}
      </div>
      {assignments.length > 0 ? (
        <ul className="mt-2 grid gap-1 text-xs font-semibold text-[#72573d]">
          {assignments.map((assignment) => (
            <li key={assignment.tileId}>
              {assignment.tileId}: {assignment.represents.color} {assignment.represents.number}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
