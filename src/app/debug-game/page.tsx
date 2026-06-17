import Link from 'next/link';
import {
  createInitialGameState,
  findGroupAssignments,
  findRunAssignments,
  findWinningArrangement,
  getEffectiveTileIdentity,
} from '@/game-engine';
import { de } from '@/i18n/de';
import type { OkeyTile, Tile, TileColor, TileNumber } from '@/types/game';

const debugOkeyTile: OkeyTile = { color: 'red', number: 6 };

export default function DebugGamePage() {
  const state = createInitialGameState({ random: () => 0.37 });
  const examples = createDebugExamples();

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-8 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <Link className="text-sm font-semibold text-cyan-300 underline-offset-4 hover:underline" href="/">
          Zur Startseite
        </Link>
        <h1 className="mt-6 text-3xl font-bold">Debug Game</h1>
        <p className="mt-2 text-slate-300">Technische Ansicht des lokalen Startzustands und echte Engine-Beispiele.</p>

        <section className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4">
          <h2 className="text-lg font-bold">Startzustand</h2>
          <pre className="mt-3 overflow-auto rounded-lg bg-black p-4 text-xs leading-5 text-slate-200">
            {JSON.stringify(
              {
                phase: de.game.phases[state.phase],
                activePlayerId: state.activePlayerId,
                startingPlayerId: state.startingPlayerId,
                turnNumber: state.turnNumber,
                drawPile: state.drawPile.length,
                players: state.players.map((player) => ({
                  id: player.id,
                  name: player.name,
                  hand: player.hand.length,
                  isBot: player.isBot,
                })),
                indicatorTile: state.indicatorTile,
                okeyTile: state.okeyTile,
              },
              null,
              2,
            )}
          </pre>
        </section>

        <section className="mt-6 grid gap-3 md:grid-cols-2">
          {examples.map((example) => (
            <article key={example.title} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold">{example.title}</h2>
                <span className={example.valid ? 'text-emerald-300' : 'text-amber-300'}>{example.valid ? 'gültig' : 'ungültig'}</span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{example.detail}</p>
              <pre className="mt-3 overflow-auto rounded-lg bg-black p-3 text-xs text-slate-200">
                {JSON.stringify(example.payload, null, 2)}
              </pre>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

function createDebugExamples() {
  const standardWin = createStandardWinningHand();
  const sevenPairs = createSevenPairsHand();
  const invalidHand = [...standardWin.slice(0, 13), tile('yellow', 12, 1, 'debug-invalid-yellow-12')];

  return [
    groupExample('gültige Gruppe', [tile('red', 7), tile('blue', 7), tile('black', 7)]),
    groupExample('ungültige Gruppe', [tile('red', 7, 1), tile('red', 7, 2), tile('blue', 7)]),
    runExample('gültige Serie', [tile('red', 4), tile('red', 5), tile('red', 6, 2)]),
    runExample('gültige Serie 12-13-1', [tile('yellow', 12), tile('yellow', 13), tile('yellow', 1)]),
    runExample('ungültige Serie 13-1-2', [tile('yellow', 13), tile('yellow', 1), tile('yellow', 2)]),
    groupExample('Gruppe mit echtem Okey', [tile('red', 6, 1), tile('blue', 7), tile('black', 7)]),
    runExample('Serie mit echtem Okey', [tile('blue', 8), tile('red', 6, 1), tile('blue', 10)]),
    {
      title: 'falscher Joker mit festem Wert',
      valid: true,
      detail: 'Der falsche Joker wird als Rot 6 behandelt.',
      payload: getEffectiveTileIdentity(falseJoker(), debugOkeyTile),
    },
    winExample('gültige vollständige Gewinnhand', standardWin),
    winExample('gültige Sieben-Paare-Hand', sevenPairs),
    winExample('ungültige 14-Stein-Hand', invalidHand),
  ];
}

function groupExample(title: string, tiles: readonly Tile[]) {
  const result = findGroupAssignments(tiles, debugOkeyTile);
  return {
    title,
    valid: Boolean(result),
    detail: 'Gruppenprüfung mit Okey Rot 6.',
    payload: result,
  };
}

function runExample(title: string, tiles: readonly Tile[]) {
  const result = findRunAssignments(tiles, debugOkeyTile);
  return {
    title,
    valid: Boolean(result),
    detail: 'Serienprüfung mit Okey Rot 6.',
    payload: result,
  };
}

function winExample(title: string, tiles: readonly Tile[]) {
  const result = findWinningArrangement(tiles, debugOkeyTile);
  return {
    title,
    valid: Boolean(result),
    detail: 'Vollständige 14-Stein-Prüfung.',
    payload: result ? { type: result.type, melds: result.melds.length, pairs: result.pairs.length } : null,
  };
}

function createStandardWinningHand(): readonly Tile[] {
  return [
    tile('red', 1),
    tile('blue', 1),
    tile('black', 1),
    tile('red', 2),
    tile('red', 3),
    tile('red', 4),
    tile('blue', 5),
    tile('blue', 6),
    tile('blue', 7),
    tile('blue', 8),
    tile('red', 9),
    tile('blue', 9, 2),
    tile('black', 9),
    tile('yellow', 9),
  ];
}

function createSevenPairsHand(): readonly Tile[] {
  return [
    tile('red', 1, 1),
    tile('red', 1, 2),
    tile('blue', 2, 1),
    tile('blue', 2, 2),
    tile('black', 3, 1),
    tile('black', 3, 2),
    tile('yellow', 4, 1),
    tile('yellow', 4, 2),
    tile('red', 5, 1),
    tile('red', 5, 2),
    tile('blue', 8, 1),
    tile('blue', 8, 2),
    tile('black', 9, 1),
    tile('black', 9, 2),
  ];
}

function tile(color: TileColor, number: TileNumber, copy = 1, id = 'debug-' + color + '-' + number + '-' + copy): Tile {
  return { id, kind: 'number', color, number, copy: copy as 1 | 2 };
}

function falseJoker(copy = 1): Tile {
  return { id: 'debug-false-joker-' + copy, kind: 'false-joker', copy: copy as 1 | 2 };
}
